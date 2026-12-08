export interface InventoryRow {
  id: string;
  node: string;
  sku: string;
  stock: number;
  demand: number;
  crit: number;
  min: number;
  max: number;
  batch: number;
}

export type TransitMatrix = Record<string, Record<string, number>>;

export const DEFAULT_TRANSIT: TransitMatrix = {
  Hub: { Hub: 0, North: 1, South: 1, East: 1, West: 1 },
  North: { Hub: 1, North: 0, South: 3, East: 2, West: 2 },
  South: { Hub: 1, North: 3, South: 0, East: 2, West: 2 },
  East: { Hub: 1, North: 2, South: 2, East: 0, West: 3 },
  West: { Hub: 1, North: 2, South: 2, East: 3, West: 0 },
};

export const SKU_SCENARIO_NOTES: Record<string, string> = {
  Bearings:
    'North is CRITICAL (stock 8 <= crit 10, 1.0d coverage). Hub has 5 units above min while batch size is 10, triggering an emergency sub-batch transfer and an external restock alert.',
  'Valve Kits':
    'East is CRITICAL (stock 5, 0.42d coverage, need 45). Donors supply available surplus by shortest transit time; Hub preserves its minimum reserve stock.',
  'Filter Packs':
    'Hub (above min) and North (above max) hold surplus stock. East is CRITICAL (stock 10 <= crit 10), while South and West are LOW, generating multiple batch transfers and a restock alert.',
};

export const INITIAL_ROWS: InventoryRow[] = [
  // Bearings (formerly SKU-A)
  { id: 'Bearings-Hub', node: 'Hub', sku: 'Bearings', stock: 25, demand: 10, crit: 10, min: 20, max: 60, batch: 10 },
  { id: 'Bearings-North', node: 'North', sku: 'Bearings', stock: 8, demand: 8, crit: 10, min: 20, max: 40, batch: 10 },
  { id: 'Bearings-South', node: 'South', sku: 'Bearings', stock: 30, demand: 5, crit: 10, min: 20, max: 40, batch: 10 },
  { id: 'Bearings-East', node: 'East', sku: 'Bearings', stock: 35, demand: 6, crit: 10, min: 20, max: 40, batch: 10 },
  { id: 'Bearings-West', node: 'West', sku: 'Bearings', stock: 28, demand: 5, crit: 10, min: 20, max: 40, batch: 10 },

  // Valve Kits (formerly SKU-B)
  { id: 'Valve Kits-Hub', node: 'Hub', sku: 'Valve Kits', stock: 70, demand: 8, crit: 15, min: 30, max: 60, batch: 15 },
  { id: 'Valve Kits-North', node: 'North', sku: 'Valve Kits', stock: 55, demand: 5, crit: 15, min: 30, max: 50, batch: 15 },
  { id: 'Valve Kits-South', node: 'South', sku: 'Valve Kits', stock: 52, demand: 5, crit: 15, min: 30, max: 50, batch: 15 },
  { id: 'Valve Kits-East', node: 'East', sku: 'Valve Kits', stock: 5, demand: 12, crit: 15, min: 30, max: 50, batch: 15 },
  { id: 'Valve Kits-West', node: 'West', sku: 'Valve Kits', stock: 30, demand: 4, crit: 15, min: 30, max: 50, batch: 15 },

  // Filter Packs (formerly SKU-C)
  { id: 'Filter Packs-Hub', node: 'Hub', sku: 'Filter Packs', stock: 80, demand: 5, crit: 10, min: 25, max: 70, batch: 10 },
  { id: 'Filter Packs-North', node: 'North', sku: 'Filter Packs', stock: 50, demand: 5, crit: 10, min: 25, max: 40, batch: 10 },
  { id: 'Filter Packs-South', node: 'South', sku: 'Filter Packs', stock: 20, demand: 5, crit: 10, min: 25, max: 40, batch: 10 },
  { id: 'Filter Packs-East', node: 'East', sku: 'Filter Packs', stock: 10, demand: 5, crit: 10, min: 25, max: 40, batch: 10 },
  { id: 'Filter Packs-West', node: 'West', sku: 'Filter Packs', stock: 15, demand: 4, crit: 10, min: 25, max: 40, batch: 10 },
];
