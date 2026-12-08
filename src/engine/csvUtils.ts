import Papa from 'papaparse';
import { InventoryRow } from '../data/initialDataset';
import { validateRow } from './inventoryRules';

export interface CsvImportResult {
  rows: InventoryRow[];
  skippedErrors: string[];
  error: string | null;
}

export function parseCsvText(text: string): string[][] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return trimmed
    .split(/\r?\n/)
    .map((row) => row.split(',').map((cell) => cell.trim()))
    .filter((cells) => cells.some((cell) => cell.length > 0));
}

export function sanitizeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const trimmedLeading = str.replace(/^[\t\r\n ]+/, '');
  const safe = /^[=+\-@]/.test(trimmedLeading) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function parseDatasetInput(rawText: string): CsvImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      rows: [],
      skippedErrors: [],
      error: 'Input is empty. Paste plain text CSV rows with a header row.',
    };
  }

  const parsed = Papa.parse<string[]>(trimmed, {
    skipEmptyLines: true,
  });

  const matrix = parsed.data.map((row) =>
    row.map((cell) => String(cell ?? '').trim())
  );

  if (matrix.length < 2) {
    return {
      rows: [],
      skippedErrors: [],
      error: 'CSV must include a header row and at least one data row.',
    };
  }

  const headers = matrix[0].map((h) => h.toLowerCase());
  const required = ['node', 'sku', 'stock'];
  for (const req of required) {
    if (!headers.includes(req)) {
      return {
        rows: [],
        skippedErrors: [],
        error: `CSV missing required column "${req}". Found headers: ${headers.join(', ')}`,
      };
    }
  }

  const validRows: InventoryRow[] = [];
  const skippedErrors: string[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const rowNumber = i + 1;
    const cols = matrix[i];

    if (cols.length < headers.length) {
      skippedErrors.push(
        `Row ${rowNumber}: expected ${headers.length} columns, found ${cols.length}`
      );
      continue;
    }

    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? '';
    });

    const parseNumeric = (raw: string | undefined, fallback: number): number => {
      if (raw === undefined || raw === '') return fallback;
      const num = Number(raw);
      return Number.isFinite(num) ? num : NaN;
    };

    const candidate: InventoryRow = {
      id: `${record.sku || 'SKU'}-${record.node || 'Node'}-${rowNumber}`,
      node: (record.node ?? '').trim(),
      sku: (record.sku ?? '').trim(),
      stock: parseNumeric(record.stock, NaN),
      demand: parseNumeric(record.demand, 0),
      crit: parseNumeric(record.crit, 0),
      min: parseNumeric(record.min, 0),
      max: parseNumeric(record.max, 0),
      batch: parseNumeric(record.batch, 1),
    };

    const rowErrors = validateRow(candidate);
    if (rowErrors.length > 0) {
      skippedErrors.push(`Row ${rowNumber}: ${rowErrors.join('; ')}`);
      continue;
    }

    validRows.push(candidate);
  }

  if (validRows.length === 0) {
    return {
      rows: [],
      skippedErrors,
      error:
        skippedErrors.length > 0
          ? skippedErrors.join(' | ')
          : 'No valid data rows found in CSV.',
    };
  }

  return {
    rows: validRows,
    skippedErrors,
    error: null,
  };
}
