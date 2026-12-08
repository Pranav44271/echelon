import { describe, expect, it } from 'vitest';
import { DEFAULT_TRANSIT, INITIAL_ROWS, InventoryRow } from '../data/initialDataset';
import {
  applyScenario,
  canGive,
  daysLeft,
  need,
  status,
  urgency,
  validateRow,
} from './inventoryRules';
import {
  applyTransfer,
  suggestTransfers,
  suggestTransfersAllSkus,
} from './transferPlanner';
import {
  parseCsvText,
  parseDatasetInput,
  sanitizeCsvCell,
} from './csvUtils';

describe('inventoryRules & status boundaries', () => {
  it('classifies CRITICAL at stock <= crit or coverage <= 1.5 days', () => {
    const atCrit: InventoryRow = {
      id: 't1',
      node: 'North',
      sku: 'Bearings',
      stock: 10,
      demand: 2,
      crit: 10,
      min: 20,
      max: 40,
      batch: 10,
    };
    expect(status(atCrit)).toBe('CRITICAL');

    const lowCoverage: InventoryRow = {
      id: 't2',
      node: 'North',
      sku: 'Bearings',
      stock: 15,
      demand: 10,
      crit: 10,
      min: 20,
      max: 40,
      batch: 10,
    };
    expect(daysLeft(lowCoverage.stock, lowCoverage.demand)).toBe(1.5);
    expect(status(lowCoverage)).toBe('CRITICAL');
  });

  it('classifies LOW, OK, and SURPLUS boundaries accurately for Hub and Spokes', () => {
    const lowSpoke: InventoryRow = {
      id: 't3',
      node: 'South',
      sku: 'Bearings',
      stock: 19,
      demand: 5,
      crit: 10,
      min: 20,
      max: 40,
      batch: 10,
    };
    expect(status(lowSpoke)).toBe('LOW');

    const okSpoke: InventoryRow = { ...lowSpoke, stock: 40 };
    expect(status(okSpoke)).toBe('OK');

    const surplusSpoke: InventoryRow = { ...lowSpoke, stock: 41 };
    expect(status(surplusSpoke)).toBe('SURPLUS');

    const okHub: InventoryRow = { ...lowSpoke, node: 'Hub', stock: 20, max: 60 };
    expect(status(okHub)).toBe('OK');

    const surplusHub: InventoryRow = { ...okHub, stock: 21 };
    expect(status(surplusHub)).toBe('SURPLUS');
  });

  it('computes urgency, need, and canGive accurately', () => {
    const northBearings = INITIAL_ROWS.find(
      (r) => r.sku === 'Bearings' && r.node === 'North'
    )!;
    expect(urgency(northBearings)).toBe(50);
    expect(need(northBearings)).toBe(28);

    const hubBearings = INITIAL_ROWS.find(
      (r) => r.sku === 'Bearings' && r.node === 'Hub'
    )!;
    expect(canGive(hubBearings)).toBe(5);
  });
});

describe('transferPlanner invariants', () => {
  it('donor never goes below its reserve limit and never double allocates', () => {
    const { transfers } = suggestTransfers(INITIAL_ROWS, DEFAULT_TRANSIT);
    const usage = new Map<string, number>();

    for (const t of transfers) {
      const key = `${t.sku}::${t.from_node}`;
      usage.set(key, (usage.get(key) ?? 0) + t.units);
    }

    for (const row of INITIAL_ROWS) {
      const key = `${row.sku}::${row.node}`;
      const used = usage.get(key) ?? 0;
      expect(used).toBeLessThanOrEqual(canGive(row));
    }
  });

  it('supports no double allocation across multiple receivers in the same SKU', () => {
    const bySku = suggestTransfersAllSkus(INITIAL_ROWS, DEFAULT_TRANSIT);
    const filterPacks = bySku['Filter Packs'];
    expect(filterPacks.transfers.length).toBe(3);

    const hubUsed = filterPacks.transfers
      .filter((t) => t.from_node === 'Hub')
      .reduce((sum, t) => sum + t.units, 0);
    const hubRow = INITIAL_ROWS.find(
      (r) => r.sku === 'Filter Packs' && r.node === 'Hub'
    )!;
    expect(hubUsed).toBeLessThanOrEqual(canGive(hubRow));
    expect(hubUsed).toBe(55);
  });

  it('creates emergency sub-batch transfers for CRITICAL nodes when units < batch', () => {
    const { transfers } = suggestTransfers(INITIAL_ROWS, DEFAULT_TRANSIT);
    const emergencyTransfers = transfers.filter((t) => t.emergency);
    expect(emergencyTransfers.length).toBeGreaterThanOrEqual(1);
    expect(emergencyTransfers[0].reason).toContain('Donor keeps its minimum reserve stock');
    expect(emergencyTransfers[0].reason).toContain('urgency');
  });

  it('generates external alerts when donor surplus cannot cover full need', () => {
    const { transfers, alerts } = suggestTransfers(INITIAL_ROWS, DEFAULT_TRANSIT);
    expect(transfers.length).toBeGreaterThanOrEqual(4);
    expect(alerts.length).toBeGreaterThanOrEqual(1);
  });

  it('applyTransfer updates source and target stock and throws on insufficient stock', () => {
    const { transfers } = suggestTransfers(INITIAL_ROWS, DEFAULT_TRANSIT);
    const transfer = transfers[0];
    const nextRows = applyTransfer(INITIAL_ROWS, transfer);

    const sourceBefore = INITIAL_ROWS.find(
      (r) => r.sku === transfer.sku && r.node === transfer.from_node
    )!.stock;
    const sourceAfter = nextRows.find(
      (r) => r.sku === transfer.sku && r.node === transfer.from_node
    )!.stock;
    const targetBefore = INITIAL_ROWS.find(
      (r) => r.sku === transfer.sku && r.node === transfer.to_node
    )!.stock;
    const targetAfter = nextRows.find(
      (r) => r.sku === transfer.sku && r.node === transfer.to_node
    )!.stock;

    expect(sourceAfter).toBe(sourceBefore - transfer.units);
    expect(targetAfter).toBe(targetBefore + transfer.units);

    expect(() =>
      applyTransfer(INITIAL_ROWS, { ...transfer, units: 9999 })
    ).toThrow('Source does not have enough stock.');
  });

  it('applyScenario adjusts spoke demand and Hub stock', () => {
    const surgeRows = applyScenario(INITIAL_ROWS, 'Demand Surge');
    const hubNormal = INITIAL_ROWS.find((r) => r.sku === 'Bearings' && r.node === 'Hub')!;
    const hubSurge = surgeRows.find((r) => r.sku === 'Bearings' && r.node === 'Hub')!;
    const northNormal = INITIAL_ROWS.find((r) => r.sku === 'Bearings' && r.node === 'North')!;
    const northSurge = surgeRows.find((r) => r.sku === 'Bearings' && r.node === 'North')!;

    expect(hubSurge.demand).toBe(hubNormal.demand);
    expect(northSurge.demand).toBe(Math.round(northNormal.demand * 1.75));

    const shortageRows = applyScenario(INITIAL_ROWS, 'Hub Shortage');
    const hubShortage = shortageRows.find((r) => r.sku === 'Bearings' && r.node === 'Hub')!;
    expect(hubShortage.stock).toBe(Math.round(hubNormal.stock * 0.25));
  });
});

describe('validateRow & CSV security/import', () => {
  it('rejects invalid rows with explicit Row N: reason messages during CSV import', () => {
    const csv = `node,sku,stock,demand,crit,min,max,batch
Hub,Bearings,25,10,10,20,60,10
North,Bearings,-5,8,10,20,40,10
South,Bearings,30,5,25,20,40,10
East,Bearings,12.5,6,10,20,40,0`;

    const result = parseDatasetInput(csv);
    expect(result.error).toBeNull();
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].node).toBe('Hub');
    expect(result.skippedErrors).toHaveLength(3);
    expect(result.skippedErrors[0]).toMatch(/^Row 3:.*stock must be >= 0/);
    expect(result.skippedErrors[1]).toMatch(/^Row 4:.*must satisfy 0 <= crit < min < max/);
    expect(result.skippedErrors[2]).toMatch(/^Row 5:.*stock must be a whole number/);
    expect(result.skippedErrors[2]).toMatch(/batch must be >= 1/);
  });

  it('rejects CSV when all rows are invalid', () => {
    const badCsv = `node,sku,stock,demand,crit,min,max,batch
North,Bearings,-1,8,10,20,40,10`;
    const result = parseDatasetInput(badCsv);
    expect(result.rows).toHaveLength(0);
    expect(result.error).toContain('Row 2:');
  });

  it('parseCsvText parses plain text rows safely', () => {
    const csv = `node,sku,stock\nHub,Bearings,25\nNorth,Bearings,8`;
    expect(parseCsvText(csv)).toEqual([
      ['node', 'sku', 'stock'],
      ['Hub', 'Bearings', '25'],
      ['North', 'Bearings', '8'],
    ]);
  });

  it('protects exported CSV cells against formula injection (=, +, -, @)', () => {
    expect(sanitizeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCsvCell('@HYPERLINK("http://x")')).toBe('"\'@HYPERLINK(""http://x"")"');
    expect(sanitizeCsvCell('Bearings')).toBe('Bearings');
    expect(sanitizeCsvCell(42)).toBe('42');
  });

  it('validates all initial rows cleanly', () => {
    for (const row of INITIAL_ROWS) {
      expect(validateRow(row)).toEqual([]);
    }
  });
});
