import { InventoryRow } from '../data/initialDataset';

export type NodeStatus = 'CRITICAL' | 'LOW' | 'SURPLUS' | 'OK';

export type ScenarioMode = 'Normal' | 'Demand Surge' | 'Hub Shortage';

export function daysLeft(stock: number, demand: number): number {
  if (demand === 0) return 999;
  return stock / demand;
}

export function status(row: InventoryRow): NodeStatus {
  const coverage = daysLeft(row.stock, row.demand);

  if (row.stock <= row.crit || coverage <= 1.5) {
    return 'CRITICAL';
  }

  if (row.stock < row.min) {
    return 'LOW';
  }

  if (row.node === 'Hub') {
    if (row.stock > row.min) {
      return 'SURPLUS';
    }
  } else {
    if (row.stock > row.max) {
      return 'SURPLUS';
    }
  }

  return 'OK';
}

export const getStatus = status;

export function urgency(row: InventoryRow): number {
  const coverage = daysLeft(row.stock, row.demand);
  return Math.min(100, Math.round(100 / (coverage + 1)));
}

export function need(row: InventoryRow): number {
  const currentStatus = status(row);
  if (currentStatus !== 'CRITICAL' && currentStatus !== 'LOW') {
    return 0;
  }

  const target = Math.min(row.max, row.min + Math.round(2 * row.demand));
  return Math.max(0, target - row.stock);
}

export function canGive(row: InventoryRow): number {
  if (row.node === 'Hub') {
    return Math.max(0, row.stock - row.min);
  }
  return Math.max(0, row.stock - row.max);
}

export function validateRow(row: InventoryRow): string[] {
  const errors: string[] = [];

  if (!row.node || row.node.trim().length === 0) {
    errors.push('node is required');
  }
  if (!row.sku || row.sku.trim().length === 0) {
    errors.push('sku is required');
  }
  if (!Number.isFinite(row.stock) || !Number.isInteger(row.stock)) {
    errors.push('stock must be a whole number');
  }
  if (!Number.isFinite(row.stock) || row.stock < 0) {
    errors.push('stock must be >= 0');
  }
  if (!Number.isFinite(row.demand) || row.demand < 0) {
    errors.push('demand must be >= 0');
  }
  if (
    !Number.isFinite(row.crit) ||
    !Number.isFinite(row.min) ||
    !Number.isFinite(row.max) ||
    !(0 <= row.crit && row.crit < row.min && row.min < row.max)
  ) {
    errors.push('must satisfy 0 <= crit < min < max');
  }
  if (!Number.isFinite(row.batch) || row.batch < 1) {
    errors.push('batch must be >= 1');
  }

  return errors;
}

export function applyScenario(
  rows: InventoryRow[],
  scenario: ScenarioMode
): InventoryRow[] {
  if (scenario === 'Normal') {
    return rows;
  }

  if (scenario === 'Demand Surge') {
    return rows.map((row) =>
      row.node !== 'Hub'
        ? { ...row, demand: Math.round(row.demand * 1.75) }
        : row
    );
  }

  if (scenario === 'Hub Shortage') {
    return rows.map((row) =>
      row.node === 'Hub'
        ? { ...row, stock: Math.round(row.stock * 0.25) }
        : row
    );
  }

  return rows;
}
