import { DEFAULT_TRANSIT, InventoryRow, TransitMatrix } from '../data/initialDataset';
import {
  canGive,
  daysLeft,
  need,
  NodeStatus,
  status,
  urgency,
  validateRow,
} from './inventoryRules';

export interface SuggestedTransfer {
  id: string;
  sku: string;
  from_node: string;
  to_node: string;
  units: number;
  urgency: number;
  transit_days: number;
  days_left: number;
  emergency: boolean;
  reason: string;
}

export interface ShortageAlert {
  id: string;
  sku: string;
  node: string;
  units: number;
}

export interface EvaluatedNode extends InventoryRow {
  daysLeft: number;
  status: NodeStatus;
  urgencyScore: number;
  neededUnits: number;
  canGiveUnits: number;
  projectedStock: number;
  projectedStatus: NodeStatus;
  projectedDaysLeft: number;
  netTransferDelta: number;
  unmetAlertUnits: number;
  validationErrors: string[];
}

export interface SkuAnalysisResult {
  sku: string;
  nodes: EvaluatedNode[];
  transfers: SuggestedTransfer[];
  alerts: ShortageAlert[];
  totalStock: number;
  totalMin: number;
  totalMax: number;
  totalTransferUnits: number;
  totalAlertUnits: number;
  criticalCount: number;
  lowCount: number;
  projectedCriticalCount: number;
  projectedLowCount: number;
  validationErrorCount: number;
}

export function getTransitDays(
  transitMatrix: TransitMatrix,
  fromNode: string,
  toNode: string
): number {
  const row = transitMatrix[fromNode];
  if (row && typeof row[toNode] === 'number') {
    return row[toNode];
  }
  return 99;
}

export function suggestTransfersForSku(
  sku: string,
  skuRows: InventoryRow[],
  transitMatrix: TransitMatrix = DEFAULT_TRANSIT
): SkuAnalysisResult {
  const donors: Record<string, number> = {};
  const receivers: Array<{
    row: InventoryRow;
    need: number;
    urgency: number;
  }> = [];

  for (const row of skuRows) {
    const available = canGive(row);
    if (available > 0) {
      donors[row.node] = available;
    }

    const needed = need(row);
    if (needed > 0) {
      receivers.push({
        row,
        need: needed,
        urgency: urgency(row),
      });
    }
  }

  receivers.sort((a, b) => b.urgency - a.urgency);

  const transfers: SuggestedTransfer[] = [];
  const alerts: ShortageAlert[] = [];

  for (const receiverEntry of receivers) {
    const receiver = receiverEntry.row;
    let remainingNeed = receiverEntry.need;

    const donorList: Array<{ donorNode: string; transitDays: number }> = [];
    for (const donorNode of Object.keys(donors)) {
      if (donorNode === receiver.node) continue;
      const transit = getTransitDays(transitMatrix, donorNode, receiver.node);
      donorList.push({ donorNode, transitDays: transit });
    }

    donorList.sort((a, b) => a.transitDays - b.transitDays);

    for (const { donorNode, transitDays } of donorList) {
      const available = donors[donorNode];
      if (available <= 0) continue;
      if (remainingNeed <= 0) break;

      const units = Math.min(available, remainingNeed);
      const isCritical = status(receiver) === 'CRITICAL';
      const emergency = units < receiver.batch && isCritical;

      if (units < receiver.batch && !isCritical) {
        continue;
      }

      donors[donorNode] -= units;
      remainingNeed -= units;

      const coverageDays = Number(daysLeft(receiver.stock, receiver.demand).toFixed(2));
      const dayUnit = transitDays === 1 ? 'day' : 'days';
      const reason = `${receiver.node} is urgency ${receiverEntry.urgency}. Inventory covers ${coverageDays} days. ${donorNode} can arrive in ${transitDays} ${dayUnit}. Donor keeps its minimum reserve stock after allocation.`;

      transfers.push({
        id: `${sku}-${donorNode}-${receiver.node}-${transfers.length}`,
        sku,
        from_node: donorNode,
        to_node: receiver.node,
        units,
        urgency: receiverEntry.urgency,
        transit_days: transitDays,
        days_left: coverageDays,
        emergency,
        reason,
      });
    }

    if (remainingNeed > 0) {
      alerts.push({
        id: `${sku}-alert-${receiver.node}`,
        sku,
        node: receiver.node,
        units: remainingNeed,
      });
    }
  }

  const deltaByNode: Record<string, number> = {};
  for (const t of transfers) {
    deltaByNode[t.from_node] = (deltaByNode[t.from_node] ?? 0) - t.units;
    deltaByNode[t.to_node] = (deltaByNode[t.to_node] ?? 0) + t.units;
  }

  const alertByNode: Record<string, number> = {};
  for (const a of alerts) {
    alertByNode[a.node] = a.units;
  }

  const nodes: EvaluatedNode[] = skuRows.map((row) => {
    const netDelta = deltaByNode[row.node] ?? 0;
    const projectedStock = row.stock + netDelta;
    const projectedRow: InventoryRow = { ...row, stock: projectedStock };
    const cov = daysLeft(row.stock, row.demand);
    const projCov = daysLeft(projectedStock, row.demand);

    return {
      ...row,
      daysLeft: Number(cov.toFixed(2)),
      status: status(row),
      urgencyScore: urgency(row),
      neededUnits: need(row),
      canGiveUnits: canGive(row),
      projectedStock,
      projectedStatus: status(projectedRow),
      projectedDaysLeft: Number(projCov.toFixed(2)),
      netTransferDelta: netDelta,
      unmetAlertUnits: alertByNode[row.node] ?? 0,
      validationErrors: validateRow(row),
    };
  });

  return {
    sku,
    nodes,
    transfers,
    alerts,
    totalStock: nodes.reduce((s, n) => s + n.stock, 0),
    totalMin: nodes.reduce((s, n) => s + n.min, 0),
    totalMax: nodes.reduce((s, n) => s + n.max, 0),
    totalTransferUnits: transfers.reduce((s, t) => s + t.units, 0),
    totalAlertUnits: alerts.reduce((s, a) => s + a.units, 0),
    criticalCount: nodes.filter((n) => n.status === 'CRITICAL').length,
    lowCount: nodes.filter((n) => n.status === 'LOW').length,
    projectedCriticalCount: nodes.filter((n) => n.projectedStatus === 'CRITICAL').length,
    projectedLowCount: nodes.filter((n) => n.projectedStatus === 'LOW').length,
    validationErrorCount: nodes.reduce((s, n) => s + n.validationErrors.length, 0),
  };
}

export function suggestTransfers(
  rows: InventoryRow[],
  transitMatrix: TransitMatrix = DEFAULT_TRANSIT
): { transfers: SuggestedTransfer[]; alerts: ShortageAlert[] } {
  const bySku = suggestTransfersAllSkus(rows, transitMatrix);
  const transfers: SuggestedTransfer[] = [];
  const alerts: ShortageAlert[] = [];

  for (const sku of Object.keys(bySku).sort()) {
    transfers.push(...bySku[sku].transfers);
    alerts.push(...bySku[sku].alerts);
  }

  return { transfers, alerts };
}

export function suggestTransfersAllSkus(
  rows: InventoryRow[],
  transitMatrix: TransitMatrix = DEFAULT_TRANSIT
): Record<string, SkuAnalysisResult> {
  const grouped: Record<string, InventoryRow[]> = {};
  for (const row of rows) {
    if (!grouped[row.sku]) grouped[row.sku] = [];
    grouped[row.sku].push(row);
  }

  const results: Record<string, SkuAnalysisResult> = {};
  for (const sku of Object.keys(grouped).sort()) {
    results[sku] = suggestTransfersForSku(sku, grouped[sku], transitMatrix);
  }
  return results;
}

export function applyTransfer(
  rows: InventoryRow[],
  transfer: Pick<SuggestedTransfer, 'sku' | 'from_node' | 'to_node' | 'units'>
): InventoryRow[] {
  const sourceRow = rows.find(
    (r) => r.sku === transfer.sku && r.node === transfer.from_node
  );
  const targetRow = rows.find(
    (r) => r.sku === transfer.sku && r.node === transfer.to_node
  );

  if (!sourceRow || !targetRow) {
    throw new Error('Source or target node not found for transfer.');
  }

  if (sourceRow.stock < transfer.units) {
    throw new Error('Source does not have enough stock.');
  }

  return rows.map((r) => {
    if (r.id === sourceRow.id) {
      return { ...r, stock: r.stock - transfer.units };
    }
    if (r.id === targetRow.id) {
      return { ...r, stock: r.stock + transfer.units };
    }
    return r;
  });
}
