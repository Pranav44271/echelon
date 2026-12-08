import { useMemo, useRef, useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import {
  DEFAULT_TRANSIT,
  INITIAL_ROWS,
  InventoryRow,
  TransitMatrix,
} from './data/initialDataset';
import {
  applyScenario,
  ScenarioMode,
  validateRow,
} from './engine/inventoryRules';
import {
  applyTransfer,
  SuggestedTransfer,
  suggestTransfersAllSkus,
} from './engine/transferPlanner';
import { sanitizeCsvCell } from './engine/csvUtils';
import { NetworkTopology } from './components/NetworkTopology';
import { SolverLedger } from './components/SolverLedger';
import { InventoryMatrix } from './components/InventoryMatrix';
import {
  ActivityCategory,
  ActivityLog,
  ActivityLogEntry,
} from './components/ActivityLog';
import { ImportModal } from './components/ImportModal';

const CORE_NODES = ['Hub', 'North', 'South', 'East', 'West'];
const SCENARIOS: { mode: ScenarioMode; description: string }[] = [
  { mode: 'Normal', description: 'Baseline demand and Hub stock' },
  { mode: 'Demand Surge', description: 'Spoke demand +75%' },
  { mode: 'Hub Shortage', description: 'Hub stock at 25%' },
];

interface HistorySnapshot {
  rows: InventoryRow[];
  description: string;
  sku: string;
}

function formatNowTime() {
  return new Date().toLocaleTimeString('en-GB', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [rows, setRows] = useState<InventoryRow[]>(INITIAL_ROWS);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [transitMatrix, setTransitMatrix] = useState<TransitMatrix>(DEFAULT_TRANSIT);
  const [scenario, setScenario] = useState<ScenarioMode>('Normal');
  const [selectedSku, setSelectedSku] = useState<string>('Bearings');
  const [viewMode, setViewMode] = useState<'current' | 'projected'>('projected');
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const transitFocusRef = useRef<Record<string, number>>({});

  const appendLog = (
    category: ActivityCategory,
    sku: string,
    details: string,
    units?: number,
    emergency?: boolean
  ) => {
    setActivityLog((prev) => [
      {
        id: `${category}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: formatNowTime(),
        category,
        sku,
        details,
        units,
        emergency,
      },
      ...prev,
    ]);
  };

  const workingRows = useMemo(
    () => applyScenario(rows, scenario),
    [rows, scenario]
  );

  const skuList = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of workingRows) {
      if (!seen.has(r.sku)) {
        seen.add(r.sku);
        list.push(r.sku);
      }
    }
    return list;
  }, [workingRows]);

  const effectiveSku = skuList.includes(selectedSku)
    ? selectedSku
    : (skuList[0] ?? 'Bearings');

  const analysisResults = useMemo(
    () => suggestTransfersAllSkus(workingRows, transitMatrix),
    [workingRows, transitMatrix]
  );

  const activeResult = analysisResults[effectiveSku];

  const networkTotals = useMemo(() => {
    const all = Object.values(analysisResults);
    return {
      totalUnits: all.reduce((s, r) => s + r.totalStock, 0),
      criticalNodes: all.reduce((s, r) => s + r.criticalCount, 0),
      unitsToMove: all.reduce((s, r) => s + r.totalTransferUnits, 0),
      unitsToOrder: all.reduce((s, r) => s + r.totalAlertUnits, 0),
    };
  }, [analysisResults]);

  const rowValidationIssues = useMemo(() => {
    const issues: Array<{ id: string; sku: string; node: string; errors: string[] }> = [];
    for (const row of workingRows) {
      const errors = validateRow(row);
      if (errors.length > 0) {
        issues.push({ id: row.id, sku: row.sku, node: row.node, errors });
      }
    }
    return issues;
  }, [workingRows]);

  const handleSelectSku = (sku: string) => {
    setSelectedSku(sku);
    setSelectedNode(null);
    setActionError(null);
  };

  const handleScenarioChange = (nextMode: ScenarioMode) => {
    if (nextMode === scenario) return;
    setScenario(nextMode);
    setActionError(null);
    appendLog('Scenario', effectiveSku, `Switched stress scenario to ${nextMode}`);
  };

  const handleUpdateRow = (id: string, field: keyof InventoryRow, value: number | string) => {
    setActionError(null);
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const handleCommitEdit = (
    row: InventoryRow,
    field: keyof InventoryRow,
    previousValue: number
  ) => {
    const nextValue = row[field];
    setHistory((prev) => [
      ...prev.slice(-19),
      {
        rows: rows.map((r) =>
          r.id === row.id ? { ...r, [field]: previousValue } : r
        ),
        description: `${row.node} ${String(field)} ${previousValue} to ${nextValue}`,
        sku: row.sku,
      },
    ]);
    appendLog(
      'Manual Edit',
      row.sku,
      `${row.node} ${String(field)} changed from ${previousValue} to ${nextValue}`
    );
  };

  const handleUpdateTransit = (fromNode: string, toNode: string, days: number) => {
    setTransitMatrix((prev) => ({
      ...prev,
      [fromNode]: {
        ...(prev[fromNode] ?? {}),
        [toNode]: Math.max(0, days),
      },
    }));
  };

  const handleCommitTransit = (fromNode: string, toNode: string, currentDays: number) => {
    const key = `${fromNode}->${toNode}`;
    const prev = transitFocusRef.current[key];
    if (prev !== undefined && prev !== currentDays) {
      appendLog(
        'Manual Edit',
        effectiveSku,
        `Transit ${fromNode} -> ${toNode} changed from ${prev}d to ${currentDays}d`
      );
    }
  };

  const handleApplyTransfer = (transfer: SuggestedTransfer) => {
    if (rowValidationIssues.length > 0) {
      setActionError('Resolve row validation errors before executing transfers.');
      return;
    }
    try {
      applyTransfer(workingRows, transfer);
      const nextRows = applyTransfer(rows, transfer);
      setHistory((prev) => [
        ...prev.slice(-19),
        {
          rows,
          description: `Transfer ${transfer.from_node} -> ${transfer.to_node} (${transfer.units}u)`,
          sku: transfer.sku,
        },
      ]);
      setRows(nextRows);
      appendLog(
        'Transfer',
        transfer.sku,
        `${transfer.from_node} -> ${transfer.to_node}`,
        transfer.units,
        transfer.emergency
      );
      setActionError(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to execute transfer.');
    }
  };

  const handleApplyAllForSku = (sku: string) => {
    if (rowValidationIssues.length > 0) {
      setActionError('Resolve row validation errors before executing transfers.');
      return;
    }
    const res = analysisResults[sku];
    if (!res || res.transfers.length === 0) return;
    try {
      let workingCheck = workingRows;
      let nextRows = rows;
      for (const tr of res.transfers) {
        workingCheck = applyTransfer(workingCheck, tr);
        nextRows = applyTransfer(nextRows, tr);
      }
      setHistory((prev) => [
        ...prev.slice(-19),
        {
          rows,
          description: `Batch execution (${res.transfers.length} transfers)`,
          sku,
        },
      ]);
      setRows(nextRows);
      const time = formatNowTime();
      const newEntries: ActivityLogEntry[] = res.transfers.map((tr, idx) => ({
        id: `${tr.id}-${Date.now()}-${idx}`,
        time,
        category: 'Transfer',
        sku: tr.sku,
        details: `${tr.from_node} -> ${tr.to_node}`,
        units: tr.units,
        emergency: tr.emergency,
      }));
      setActivityLog((prev) => [...newEntries.reverse(), ...prev]);
      setActionError(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to execute transfers.');
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setRows(previous.rows);
    setActionError(null);
    appendLog('Undo', previous.sku, `Reverted: ${previous.description}`);
  };

  const handleAddRow = (sku: string) => {
    const existingCount = rows.filter((r) => r.sku === sku).length;
    const nodeName = `Node-${existingCount + 1}`;
    const newRow: InventoryRow = {
      id: `${sku}-${nodeName}-${Date.now()}`,
      node: nodeName,
      sku,
      stock: 20,
      demand: 5,
      crit: 10,
      min: 20,
      max: 40,
      batch: 10,
    };
    setHistory((prev) => [
      ...prev.slice(-19),
      { rows, description: `Added node ${nodeName}`, sku },
    ]);
    setRows((prev) => [...prev, newRow]);
    appendLog('Manual Edit', sku, `Added node ${nodeName} (stock 20)`);
  };

  const handleDeleteRow = (id: string) => {
    const target = rows.find((r) => r.id === id);
    if (!target) return;
    setHistory((prev) => [
      ...prev.slice(-19),
      { rows, description: `Removed node ${target.node}`, sku: target.sku },
    ]);
    setRows((prev) => prev.filter((r) => r.id !== id));
    appendLog('Manual Edit', target.sku, `Removed node ${target.node}`);
  };

  const handleReset = () => {
    setRows(INITIAL_ROWS);
    setHistory([]);
    setActivityLog([]);
    setTransitMatrix(DEFAULT_TRANSIT);
    setScenario('Normal');
    setSelectedSku('Bearings');
    setViewMode('projected');
    setSelectedNode(null);
    setImportWarnings([]);
    setActionError(null);
  };

  const handleImportRows = (imported: InventoryRow[], skippedErrors: string[]) => {
    setHistory((prev) => [
      ...prev.slice(-19),
      { rows, description: `CSV import (${imported.length} rows)`, sku: imported[0]?.sku ?? effectiveSku },
    ]);
    setRows(imported);
    if (imported.length > 0) {
      setSelectedSku(imported[0].sku);
    }
    setSelectedNode(null);
    setImportWarnings(skippedErrors);
    setActionError(null);
    appendLog(
      'CSV Import',
      imported[0]?.sku ?? effectiveSku,
      `Loaded ${imported.length} valid CSV rows` +
        (skippedErrors.length > 0 ? ` (${skippedErrors.length} invalid skipped)` : '')
    );
  };

  const handleExportCsv = () => {
    const header = [
      'Type',
      'Scenario',
      'Product',
      'FromNode',
      'ToNode',
      'Units',
      'Urgency',
      'TransitDays',
      'DaysLeft',
      'Emergency',
      'Reason',
    ].map(sanitizeCsvCell);
    const csvLines = [header.join(',')];

    for (const sku of skuList) {
      const res = analysisResults[sku];
      if (!res) continue;
      for (const tr of res.transfers) {
        csvLines.push(
          [
            'TRANSFER',
            scenario,
            tr.sku,
            tr.from_node,
            tr.to_node,
            tr.units,
            tr.urgency,
            tr.transit_days,
            tr.days_left,
            tr.emergency ? 'True' : 'False',
            tr.reason,
          ]
            .map(sanitizeCsvCell)
            .join(',')
        );
      }
      for (const alert of res.alerts) {
        csvLines.push(
          [
            'ALERT',
            scenario,
            alert.sku,
            '',
            alert.node,
            alert.units,
            '',
            '',
            '',
            '',
            `Unmet shortage of ${alert.units} units at ${alert.node}`,
          ]
            .map(sanitizeCsvCell)
            .join(',')
        );
      }
    }

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `echelon-plan-${scenario.toLowerCase().replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#overview"
          aria-label="Echelon Inventory home"
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Echelon Inventory
        </a>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-700"
        >
          <a
            href="#overview"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Overview
          </a>
          <a
            href="#topology-section"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Topology
          </a>
          <a
            href="#inventory-matrix"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Inventory
          </a>
          <a
            href="#activity-log"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Activity Log
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            aria-label="Export transfer and alert plan as CSV"
            onClick={handleExportCsv}
            className="px-3.5 sm:px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Export Plan CSV
          </button>
        </div>
      </header>

      {/* Sticky Top Scenario Selector Strip */}
      <div className="sticky top-14 z-20 bg-slate-100/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-2">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-700 flex items-center gap-2">
            <span className="font-semibold text-slate-900">Industries</span>
            <span aria-hidden="true">·</span>
            <span>Hub and spoke stock balancing</span>
          </div>

          <div
            role="group"
            aria-label="Stress scenario selector"
            className="flex items-center gap-1 bg-white p-0.5 border border-slate-200 rounded-md overflow-x-auto max-w-full"
          >
            {SCENARIOS.map((item) => {
              const isActive = scenario === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  aria-label={`Select ${item.mode} scenario: ${item.description}`}
                  aria-pressed={isActive}
                  onClick={() => handleScenarioChange(item.mode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {item.mode}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-[280px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-5 flex flex-col gap-6">
          {/* Product Selector */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-semibold text-slate-700">
                Products
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {skuList.length} total
              </span>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
              {skuList.map((sku) => {
                const summary = analysisResults[sku];
                const isActive = sku === effectiveSku;
                const critCount = summary?.criticalCount ?? 0;
                const lowCount = summary?.lowCount ?? 0;
                const transferUnits = summary?.totalTransferUnits ?? 0;
                const alertUnits = summary?.totalAlertUnits ?? 0;

                return (
                  <button
                    key={sku}
                    type="button"
                    aria-label={`Select product ${sku}`}
                    onClick={() => handleSelectSku(sku)}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-50/80 text-slate-900'
                        : 'bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          isActive ? 'text-blue-800' : 'text-slate-900'
                        }`}
                      >
                        {sku}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-600">
                        {transferUnits}u to move
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600 flex items-center gap-1.5 truncate">
                      <span
                        className={
                          critCount > 0
                            ? 'text-red-700 font-medium'
                            : lowCount > 0
                              ? 'text-amber-800 font-medium'
                              : 'text-emerald-800 font-medium'
                        }
                      >
                        {critCount > 0
                          ? `${critCount} CRITICAL`
                          : lowCount > 0
                            ? `${lowCount} LOW`
                            : 'Balanced'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {alertUnits > 0 ? `${alertUnits}u to order` : 'No alerts'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Transit Matrix (Days) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold text-slate-700">
                Transit Matrix (Days)
              </h2>
              <span className="text-[11px] text-slate-600">From → To</span>
            </div>
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <th className="py-1.5 px-2 text-left font-medium">From</th>
                    {CORE_NODES.map((col) => (
                      <th key={col} className="py-1.5 px-1 text-center font-medium">
                        {col.slice(0, 1)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {CORE_NODES.map((fromNode) => (
                    <tr key={fromNode}>
                      <td className="py-1 px-2 font-medium text-slate-800">
                        {fromNode}
                      </td>
                      {CORE_NODES.map((toNode) => {
                        const isSelf = fromNode === toNode;
                        const val = transitMatrix[fromNode]?.[toNode] ?? 99;
                        return (
                          <td key={toNode} className="p-0.5 text-center">
                            {isSelf ? (
                              <span className="text-slate-600 font-mono">—</span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                value={val}
                                aria-label={`Transit days from ${fromNode} to ${toNode}`}
                                onFocus={() => {
                                  transitFocusRef.current[`${fromNode}->${toNode}`] = val;
                                }}
                                onBlur={() => handleCommitTransit(fromNode, toNode, val)}
                                onChange={(e) =>
                                  handleUpdateTransit(
                                    fromNode,
                                    toNode,
                                    Number(e.target.value) || 0
                                  )
                                }
                                className="w-8 py-0.5 text-center font-mono tabular-nums text-[11px] bg-slate-50 border border-slate-300 rounded-xs text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600">
              Donors are sorted by shortest transit time; unknown lanes default to 99d.
            </p>
          </div>

          {/* Actions: Undo & Reset */}
          <div className="pt-4 border-t border-slate-200 flex items-center gap-2">
            <button
              type="button"
              aria-label={`Undo last change (${history.length} available)`}
              onClick={handleUndo}
              disabled={history.length === 0}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Undo ({history.length})
            </button>
            <button
              type="button"
              aria-label="Reset demo inventory and transit data"
              onClick={handleReset}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Demo
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-6">
          {actionError && (
            <div
              role="alert"
              className="px-4 py-3 bg-red-50 border border-red-200 rounded-md text-xs font-medium text-red-800"
            >
              {actionError}
            </div>
          )}

          {importWarnings.length > 0 && (
            <div
              role="status"
              className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  Skipped {importWarnings.length} invalid CSV row(s)
                </span>
                <button
                  type="button"
                  aria-label="Dismiss skipped CSV row warnings"
                  onClick={() => setImportWarnings([])}
                  className="text-xs font-medium text-amber-900 underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
                {importWarnings.map((warn, idx) => (
                  <li key={idx}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          {rowValidationIssues.length > 0 && (
            <div
              role="alert"
              className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900"
            >
              <div className="font-semibold">
                Row validation issues detected ({rowValidationIssues.length})
              </div>
              <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
                {rowValidationIssues.map((issue) => (
                  <li key={issue.id}>
                    {issue.sku} · {issue.node}: {issue.errors.join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Overview Header + 4-Column KPI Strip */}
          <section id="overview" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {effectiveSku} Stock Balancing — {scenario}
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Network totals:{' '}
                  <span className="font-mono tabular-nums">{networkTotals.totalUnits}u</span> on hand ·{' '}
                  <span className="font-mono tabular-nums">{networkTotals.criticalNodes}</span> critical ·{' '}
                  <span className="font-mono tabular-nums">{networkTotals.unitsToMove}u</span> to move ·{' '}
                  <span className="font-mono tabular-nums">{networkTotals.unitsToOrder}u</span> to order
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto max-w-full">
                {skuList.map((sku) => (
                  <button
                    key={sku}
                    type="button"
                    aria-label={`Switch active product to ${sku}`}
                    onClick={() => handleSelectSku(sku)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      sku === effectiveSku
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {sku}
                  </button>
                ))}
              </div>
            </div>

            {activeResult && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                <div className="px-5 py-4">
                  <div className="text-xs font-medium text-slate-600">
                    Total Units ({effectiveSku})
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {activeResult.totalStock}
                    </span>
                    <span className="text-xs text-slate-600 font-mono tabular-nums">
                      across {activeResult.nodes.length} nodes
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                    Min {activeResult.totalMin}u · Max {activeResult.totalMax}u
                  </div>
                </div>

                <div className="px-5 py-4">
                  <div className="text-xs font-medium text-slate-600">
                    Critical Nodes
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-bold font-mono tabular-nums ${
                        activeResult.criticalCount > 0
                          ? 'text-red-700'
                          : activeResult.lowCount > 0
                            ? 'text-amber-800'
                            : 'text-emerald-800'
                      }`}
                    >
                      {activeResult.criticalCount}
                    </span>
                    <span className="text-xs text-slate-700">
                      CRITICAL ·{' '}
                      <span className="font-mono tabular-nums">
                        {activeResult.lowCount}
                      </span>{' '}
                      LOW
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    After transfers: {activeResult.projectedCriticalCount} CRITICAL,{' '}
                    {activeResult.projectedLowCount} LOW
                  </div>
                </div>

                <div className="px-5 py-4">
                  <div className="text-xs font-medium text-slate-600">
                    Units To Move
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-blue-700">
                      {activeResult.totalTransferUnits}
                    </span>
                    <span className="text-xs text-slate-600">
                      across{' '}
                      <span className="font-mono tabular-nums">
                        {activeResult.transfers.length}
                      </span>{' '}
                      transfer{activeResult.transfers.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    {activeResult.transfers.some((t) => t.emergency)
                      ? 'Includes emergency sub-batch transfer'
                      : 'Batch-compliant transfers only'}
                  </div>
                </div>

                <div className="px-5 py-4">
                  <div className="text-xs font-medium text-slate-600">
                    Units To Order
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-bold font-mono tabular-nums ${
                        activeResult.totalAlertUnits > 0
                          ? 'text-red-700'
                          : 'text-emerald-800'
                      }`}
                    >
                      {activeResult.totalAlertUnits}
                    </span>
                    <span className="text-xs text-slate-600 font-mono tabular-nums">
                      external restock needed
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    {activeResult.alerts.length > 0
                      ? `${activeResult.alerts.length} node(s) require external restock`
                      : 'No external orders required'}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Focal Split: Topology + Solver Ledger */}
          {activeResult && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
              <div id="topology-section" className="xl:col-span-7">
                <NetworkTopology
                  result={activeResult}
                  viewMode={viewMode}
                  onChangeViewMode={setViewMode}
                  selectedNode={selectedNode}
                  onSelectNode={setSelectedNode}
                />
              </div>
              <div id="ledger-section" className="xl:col-span-5">
                <SolverLedger
                  result={activeResult}
                  selectedNode={selectedNode}
                  onSelectNode={setSelectedNode}
                  onApplyTransfer={handleApplyTransfer}
                  onApplyAllForSku={handleApplyAllForSku}
                />
              </div>
            </div>
          )}

          {/* Full-width Editable Inventory Matrix */}
          <InventoryMatrix
            analysisResults={analysisResults}
            selectedSku={effectiveSku}
            selectedNode={selectedNode}
            onSelectNode={setSelectedNode}
            onUpdateRow={handleUpdateRow}
            onCommitEdit={handleCommitEdit}
            onAddRow={handleAddRow}
            onDeleteRow={handleDeleteRow}
            onOpenImport={() => setIsImportOpen(true)}
          />

          {/* Execution & Audit Activity Log */}
          <ActivityLog entries={activityLog} />
        </main>
      </div>

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportRows}
      />
    </div>
  );
}
