import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { InventoryRow } from '../data/initialDataset';
import { NodeStatus } from '../engine/inventoryRules';
import { EvaluatedNode, SkuAnalysisResult } from '../engine/transferPlanner';

interface InventoryMatrixProps {
  analysisResults: Record<string, SkuAnalysisResult>;
  selectedSku: string;
  selectedNode: string | null;
  onSelectNode: (nodeName: string | null) => void;
  onUpdateRow: (id: string, field: keyof InventoryRow, value: number | string) => void;
  onCommitEdit?: (row: InventoryRow, field: keyof InventoryRow, previousValue: number) => void;
  onAddRow: (sku: string) => void;
  onDeleteRow: (id: string) => void;
  onOpenImport: () => void;
}

function StatusText({ status }: { status: NodeStatus }) {
  switch (status) {
    case 'CRITICAL':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
          CRITICAL
        </span>
      );
    case 'LOW':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 whitespace-nowrap">
          <ArrowDown className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
          LOW
        </span>
      );
    case 'SURPLUS':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 whitespace-nowrap">
          <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
          SURPLUS
        </span>
      );
    case 'OK':
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
          OK
        </span>
      );
  }
}

export const InventoryMatrix: React.FC<InventoryMatrixProps> = ({
  analysisResults,
  selectedSku,
  selectedNode,
  onSelectNode,
  onUpdateRow,
  onCommitEdit,
  onAddRow,
  onDeleteRow,
  onOpenImport,
}) => {
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | NodeStatus>('all');
  const focusValueRef = useRef<Record<string, number>>({});

  const allNodes: EvaluatedNode[] = useMemo(() => {
    if (scope === 'active') {
      return analysisResults[selectedSku]?.nodes ?? [];
    }
    return Object.keys(analysisResults).flatMap((sku) => analysisResults[sku].nodes);
  }, [analysisResults, selectedSku, scope]);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allNodes.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        n.node.toLowerCase().includes(q) ||
        n.sku.toLowerCase().includes(q) ||
        n.status.toLowerCase().includes(q)
      );
    });
  }, [allNodes, searchQuery, statusFilter]);

  const numericCellClass =
    'w-16 min-h-[34px] px-2 py-1 text-right font-mono tabular-nums text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-sm focus:bg-white focus:border-blue-600 focus:outline-none transition-colors';

  const handleFieldFocus = (id: string, field: keyof InventoryRow, value: number) => {
    focusValueRef.current[`${id}:${field}`] = value;
  };

  const handleFieldBlur = (row: InventoryRow, field: keyof InventoryRow, currentValue: number) => {
    const key = `${row.id}:${field}`;
    const prev = focusValueRef.current[key];
    if (prev !== undefined && prev !== currentValue && onCommitEdit) {
      onCommitEdit(row, field, prev);
    }
  };

  return (
    <section
      id="inventory-matrix"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Inventory, Coverage &amp; Validation Matrix
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Inline values enforce <span className="font-mono">0 &le; crit &lt; min &lt; max</span>, integer stock, and <span className="font-mono">batch &ge; 1</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              aria-label={`Show ${selectedSku} rows only`}
              onClick={() => setScope('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'active'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {selectedSku} Only
            </button>
            <button
              type="button"
              aria-label="Show all products in matrix"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              All Products
            </button>
          </div>

          <div className="relative flex-1 sm:flex-none">
            <Search className="w-3.5 h-3.5 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter node or product..."
              aria-label="Filter matrix by node or product"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-600 focus:border-blue-600 focus:outline-none w-full sm:w-44"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | NodeStatus)}
            aria-label="Filter matrix by stock status"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:border-blue-600 focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="LOW">LOW</option>
            <option value="SURPLUS">SURPLUS</option>
            <option value="OK">OK</option>
          </select>

          <button
            type="button"
            aria-label={`Add node row to ${selectedSku}`}
            onClick={() => onAddRow(selectedSku)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Node
          </button>

          <button
            type="button"
            aria-label="Paste CSV inventory rows"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Paste CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto w-full">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
              <th className="py-2.5 px-4 whitespace-nowrap">Product</th>
              <th className="py-2.5 px-4 whitespace-nowrap">Node</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Stock</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Demand</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Days Left</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Crit</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Min</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Max</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Batch</th>
              <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Urgency</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Need / Give</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Projected</th>
              <th className="py-2.5 px-4 whitespace-nowrap">Validation</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filteredNodes.length === 0 ? (
              <tr>
                <td colSpan={15} className="py-10 px-4 text-center text-slate-600">
                  No inventory nodes match your current filter.{' '}
                  <button
                    type="button"
                    aria-label="Clear matrix search and status filters"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    className="text-blue-700 font-medium hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredNodes.map((row) => {
                const isSelected = selectedNode === row.node && row.sku === selectedSku;
                const hasErrors = row.validationErrors.length > 0;

                return (
                  <tr
                    key={row.id}
                    onClick={() =>
                      row.sku === selectedSku
                        ? onSelectNode(isSelected ? null : row.node)
                        : undefined
                    }
                    className={`h-[44px] transition-colors ${
                      hasErrors
                        ? 'bg-red-50/40'
                        : isSelected
                          ? 'bg-blue-50/70'
                          : 'hover:bg-slate-50/90'
                    }`}
                  >
                    <td className="py-1.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                      {row.sku}
                    </td>
                    <td className="py-1.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {row.node}
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        step={1}
                        value={row.stock}
                        aria-label={`${row.sku} ${row.node} stock`}
                        onFocus={() => handleFieldFocus(row.id, 'stock', row.stock)}
                        onBlur={() => handleFieldBlur(row, 'stock', row.stock)}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'stock', Number(e.target.value))
                        }
                        className={numericCellClass}
                      />
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        step={1}
                        value={row.demand}
                        aria-label={`${row.sku} ${row.node} demand`}
                        onFocus={() => handleFieldFocus(row.id, 'demand', row.demand)}
                        onBlur={() => handleFieldBlur(row, 'demand', row.demand)}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'demand', Number(e.target.value))
                        }
                        className={numericCellClass}
                      />
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {row.daysLeft >= 999 ? '999d' : `${row.daysLeft}d`}
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        value={row.crit}
                        aria-label={`${row.sku} ${row.node} crit`}
                        onFocus={() => handleFieldFocus(row.id, 'crit', row.crit)}
                        onBlur={() => handleFieldBlur(row, 'crit', row.crit)}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'crit', Number(e.target.value))
                        }
                        className={numericCellClass}
                      />
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        value={row.min}
                        aria-label={`${row.sku} ${row.node} min`}
                        onFocus={() => handleFieldFocus(row.id, 'min', row.min)}
                        onBlur={() => handleFieldBlur(row, 'min', row.min)}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'min', Number(e.target.value))
                        }
                        className={numericCellClass}
                      />
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        value={row.max}
                        aria-label={`${row.sku} ${row.node} max`}
                        onFocus={() => handleFieldFocus(row.id, 'max', row.max)}
                        onBlur={() => handleFieldBlur(row, 'max', row.max)}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'max', Number(e.target.value))
                        }
                        className={numericCellClass}
                      />
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="number"
                        value={row.batch}
                        aria-label={`${row.sku} ${row.node} batch`}
                        onFocus={() => handleFieldFocus(row.id, 'batch', row.batch)}
                        onBlur={() => handleFieldBlur(row, 'batch', row.batch)}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'batch', Number(e.target.value))
                        }
                        className={numericCellClass}
                      />
                    </td>
                    <td className="py-1.5 px-4 whitespace-nowrap">
                      <StatusText status={row.status} />
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {row.neededUnits > 0 ? row.urgencyScore : '—'}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.neededUnits > 0 ? (
                        <span className="text-red-700 font-medium">
                          Need {row.neededUnits}
                        </span>
                      ) : row.canGiveUnits > 0 ? (
                        <span className="text-blue-700 font-medium">
                          Give {row.canGiveUnits}
                        </span>
                      ) : (
                        <span className="text-slate-600">0</span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {row.projectedStock}
                      {row.netTransferDelta !== 0 && (
                        <span
                          className={`ml-1 text-[11px] font-normal ${
                            row.netTransferDelta > 0 ? 'text-emerald-800' : 'text-blue-700'
                          }`}
                        >
                          ({row.netTransferDelta > 0
                            ? `+${row.netTransferDelta}`
                            : row.netTransferDelta})
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-4 whitespace-nowrap">
                      {hasErrors ? (
                        <span className="text-[11px] font-medium text-red-700">
                          {row.validationErrors.join('; ')}
                        </span>
                      ) : (
                        <span className="text-[11px] text-emerald-800 font-medium">Valid</span>
                      )}
                    </td>
                    <td
                      className="py-1.5 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onDeleteRow(row.id)}
                        title={`Remove ${row.node} from ${row.sku}`}
                        aria-label={`Remove ${row.node} from ${row.sku}`}
                        className="p-2 text-slate-600 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
