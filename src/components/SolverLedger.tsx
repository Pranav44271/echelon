import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
} from 'lucide-react';
import { SkuAnalysisResult, SuggestedTransfer } from '../engine/transferPlanner';
import { SKU_SCENARIO_NOTES } from '../data/initialDataset';

interface SolverLedgerProps {
  result: SkuAnalysisResult;
  selectedNode: string | null;
  onSelectNode: (nodeName: string | null) => void;
  onApplyTransfer: (transfer: SuggestedTransfer) => void;
  onApplyAllForSku: (sku: string) => void;
}

export const SolverLedger: React.FC<SolverLedgerProps> = ({
  result,
  selectedNode,
  onSelectNode,
  onApplyTransfer,
  onApplyAllForSku,
}) => {
  const scenarioNote = SKU_SCENARIO_NOTES[result.sku];

  const filteredTransfers = selectedNode
    ? result.transfers.filter(
        (t) => t.from_node === selectedNode || t.to_node === selectedNode
      )
    : result.transfers;

  const filteredAlerts = selectedNode
    ? result.alerts.filter((a) => a.node === selectedNode)
    : result.alerts;

  const hasActions = filteredTransfers.length > 0 || filteredAlerts.length > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Suggested Transfers &amp; Alerts
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {selectedNode ? `Filtered to ${selectedNode} · ` : ''}
            {result.transfers.length} transfer
            {result.transfers.length === 1 ? '' : 's'} · {result.alerts.length} restock alert
            {result.alerts.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedNode && (
            <button
              type="button"
              aria-label="Clear selected node filter"
              onClick={() => onSelectNode(null)}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap cursor-pointer"
            >
              Clear filter
            </button>
          )}
          {result.transfers.length > 0 && (
            <button
              type="button"
              aria-label={`Execute all transfers for ${result.sku}`}
              onClick={() => onApplyAllForSku(result.sku)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Execute All
            </button>
          )}
        </div>
      </div>

      {scenarioNote && (
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Scenario Context: </span>
          {scenarioNote}
        </div>
      )}

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {!hasActions ? (
          <div className="px-5 py-12 text-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-900">
              No transfers or alerts
              {selectedNode ? ` for ${selectedNode}` : ` for ${result.sku}`}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              No nodes are currently LOW or CRITICAL with eligible batch or emergency transfers.
            </p>
          </div>
        ) : (
          <>
            {filteredTransfers.map((tr) => (
              <div
                key={tr.id}
                className="px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <button
                      type="button"
                      aria-label={`Filter by source node ${tr.from_node}`}
                      onClick={() => onSelectNode(tr.from_node)}
                      className="hover:text-blue-700 cursor-pointer"
                    >
                      {tr.from_node}
                    </button>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                    <button
                      type="button"
                      aria-label={`Filter by destination node ${tr.to_node}`}
                      onClick={() => onSelectNode(tr.to_node)}
                      className="hover:text-blue-700 cursor-pointer"
                    >
                      {tr.to_node}
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                        tr.emergency ? 'text-red-700' : 'text-blue-700'
                      }`}
                    >
                      {tr.units} units
                    </span>
                    <button
                      type="button"
                      aria-label={`Execute transfer of ${tr.units} units from ${tr.from_node} to ${tr.to_node}`}
                      onClick={() => onApplyTransfer(tr)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-sm hover:border-blue-600 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Execute
                    </button>
                  </div>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  {tr.emergency ? (
                    <span className="inline-flex items-center gap-1 font-medium text-red-700">
                      <AlertTriangle className="w-3 h-3 text-red-600" aria-hidden="true" />
                      Emergency Sub-Batch
                    </span>
                  ) : (
                    <span className="font-medium text-slate-800">Standard Transfer</span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Transit {tr.transit_days}d
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Urgency {tr.urgency}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {tr.days_left}d left
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
                  {tr.reason}
                </p>
              </div>
            ))}

            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                className="px-5 py-3.5 bg-red-50/40 hover:bg-red-50/70 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
                    <BellRing className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                    <button
                      type="button"
                      aria-label={`Filter alerts for ${alert.node}`}
                      onClick={() => onSelectNode(alert.node)}
                      className="hover:underline cursor-pointer"
                    >
                      {alert.node}
                    </button>
                    <span className="text-xs font-normal text-red-800">
                      External Restock Alert
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-red-800 whitespace-nowrap shrink-0">
                    {alert.units} units unmet
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-red-900 leading-relaxed">
                  After exhausting eligible donor supply for {alert.sku}, {alert.node} still requires {alert.units} units to reach its safe target level.
                </p>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
