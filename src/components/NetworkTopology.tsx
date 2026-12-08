import React from 'react';
import { AlertTriangle, ArrowDown, CheckCircle2, Layers, BellRing } from 'lucide-react';
import {
  EvaluatedNode,
  SkuAnalysisResult,
} from '../engine/transferPlanner';
import { NodeStatus } from '../engine/inventoryRules';

interface NetworkTopologyProps {
  result: SkuAnalysisResult;
  viewMode: 'current' | 'projected';
  onChangeViewMode: (mode: 'current' | 'projected') => void;
  selectedNode: string | null;
  onSelectNode: (nodeName: string | null) => void;
}

interface Point {
  x: number;
  y: number;
}

const DEFAULT_COORDS: Record<string, Point> = {
  hub: { x: 400, y: 245 },
  north: { x: 400, y: 78 },
  south: { x: 400, y: 412 },
  west: { x: 145, y: 245 },
  east: { x: 655, y: 245 },
};

function getNodeCoord(nodeName: string, index: number, total: number): Point {
  const key = nodeName.trim().toLowerCase();
  if (DEFAULT_COORDS[key]) {
    return DEFAULT_COORDS[key];
  }
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
  return {
    x: Math.round(400 + Math.cos(angle) * 235),
    y: Math.round(245 + Math.sin(angle) * 160),
  };
}

function getStatusMeta(nodeStatus: NodeStatus) {
  switch (nodeStatus) {
    case 'CRITICAL':
      return {
        label: 'Critical',
        textClass: 'text-red-700',
        barClass: 'bg-red-600',
        borderClass: 'border-red-300',
        Icon: AlertTriangle,
      };
    case 'LOW':
      return {
        label: 'Low',
        textClass: 'text-amber-800',
        barClass: 'bg-amber-600',
        borderClass: 'border-amber-300',
        Icon: ArrowDown,
      };
    case 'SURPLUS':
      return {
        label: 'Surplus',
        textClass: 'text-blue-700',
        barClass: 'bg-blue-600',
        borderClass: 'border-blue-300',
        Icon: Layers,
      };
    case 'OK':
    default:
      return {
        label: 'OK',
        textClass: 'text-emerald-800',
        barClass: 'bg-emerald-600',
        borderClass: 'border-emerald-200',
        Icon: CheckCircle2,
      };
  }
}

export const NetworkTopology: React.FC<NetworkTopologyProps> = ({
  result,
  viewMode,
  onChangeViewMode,
  selectedNode,
  onSelectNode,
}) => {
  const nodes = result.nodes;
  const coordsByNode: Record<string, Point> = {};
  nodes.forEach((n, idx) => {
    coordsByNode[n.node] = getNodeCoord(n.node, idx, nodes.length);
  });

  const buildArcPath = (from: Point, to: Point, curveOffset = 26) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const trimStart = 72;
    const trimEnd = 76;
    const sx = from.x + (dx / len) * Math.min(trimStart, len * 0.35);
    const sy = from.y + (dy / len) * Math.min(trimStart, len * 0.35);
    const ex = to.x - (dx / len) * Math.min(trimEnd, len * 0.35);
    const ey = to.y - (dy / len) * Math.min(trimEnd, len * 0.35);

    const nx = -dy / len;
    const ny = dx / len;
    const mx = (sx + ex) / 2 + nx * curveOffset;
    const my = (sy + ey) / 2 + ny * curveOffset;

    return {
      d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      labelX: (sx + 2 * mx + ex) / 4,
      labelY: (sy + 2 * my + ey) / 4,
    };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Network Flow Topology — {result.sku}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {viewMode === 'projected'
              ? 'Projected stock & coverage after suggested transfers'
              : 'Current on-hand stock before transfers'}
            {selectedNode ? ` · Focused on ${selectedNode}` : ' · Click any node to inspect'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="flex items-center gap-3 text-xs text-slate-700">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-4 h-0.5 bg-blue-600 inline-block" aria-hidden="true" />
              Standard
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-red-600 inline-block" aria-hidden="true" />
              Emergency
            </span>
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              aria-label="Show current on-hand stock in topology"
              onClick={() => onChangeViewMode('current')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'current'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              On-Hand
            </button>
            <button
              type="button"
              aria-label="Show projected post-transfer stock in topology"
              onClick={() => onChangeViewMode('projected')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'projected'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Projected
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex-1 min-h-[470px] bg-slate-50/60 overflow-x-auto">
        <div className="relative min-w-[680px] h-[470px] w-full">
          <svg
            viewBox="0 0 800 490"
            className="w-full h-full select-none"
            role="img"
            aria-label={`Network topology diagram for ${result.sku}`}
            onClick={() => onSelectNode(null)}
          >
            <defs>
              <pattern id="topo-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="0.6"
                  strokeOpacity="0.7"
                />
              </pattern>
              <marker
                id="arrow-blue"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#1D4ED8" />
              </marker>
              <marker
                id="arrow-red"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#DC2626" />
              </marker>
            </defs>

            <rect width="800" height="490" fill="url(#topo-grid)" />

            {coordsByNode['Hub'] &&
              nodes
                .filter((n) => n.node !== 'Hub')
                .map((n) => {
                  const hubPt = coordsByNode['Hub'];
                  const spokePt = coordsByNode[n.node];
                  return (
                    <line
                      key={`guide-${n.node}`}
                      x1={hubPt.x}
                      y1={hubPt.y}
                      x2={spokePt.x}
                      y2={spokePt.y}
                      stroke="#CBD5E1"
                      strokeWidth="1"
                      strokeDasharray="3 5"
                    />
                  );
                })}

            {result.transfers.map((tr, idx) => {
              const fromPt = coordsByNode[tr.from_node];
              const toPt = coordsByNode[tr.to_node];
              if (!fromPt || !toPt) return null;

              const isFocused =
                !selectedNode || selectedNode === tr.from_node || selectedNode === tr.to_node;
              const curveSign = idx % 2 === 0 ? 28 : -28;
              const { d, labelX, labelY } = buildArcPath(fromPt, toPt, curveSign);
              const strokeColor = tr.emergency ? '#DC2626' : '#1D4ED8';
              const markerId = tr.emergency ? 'url(#arrow-red)' : 'url(#arrow-blue)';

              return (
                <g
                  key={tr.id}
                  style={{ opacity: isFocused ? 1 : 0.25, transition: 'opacity 150ms ease' }}
                >
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={tr.emergency ? 2.25 : 2.5}
                    strokeDasharray={tr.emergency ? '6 4' : undefined}
                    markerEnd={markerId}
                  />
                  <rect
                    x={labelX - 46}
                    y={labelY - 11}
                    width={92}
                    height={22}
                    rx={4}
                    fill="#FFFFFF"
                    stroke={strokeColor}
                    strokeWidth={1}
                  />
                  <text
                    x={labelX}
                    y={labelY + 3.5}
                    textAnchor="middle"
                    className="font-mono text-[11px] font-semibold"
                    fill={strokeColor}
                  >
                    {tr.units}u · {tr.transit_days}d {tr.emergency ? 'EMRG' : ''}
                  </text>
                </g>
              );
            })}
          </svg>

          {nodes.map((node: EvaluatedNode) => {
            const pt = coordsByNode[node.node];
            const displayStock = viewMode === 'projected' ? node.projectedStock : node.stock;
            const displayStatus = viewMode === 'projected' ? node.projectedStatus : node.status;
            const displayDays = viewMode === 'projected' ? node.projectedDaysLeft : node.daysLeft;
            const meta = getStatusMeta(displayStatus);
            const StatusIcon = meta.Icon;
            const scaleMax = Math.max(node.max * 1.15, displayStock * 1.08, 1);
            const stockPct = Math.min(100, (displayStock / scaleMax) * 100);
            const critPct = Math.min(100, (node.crit / scaleMax) * 100);
            const minPct = Math.min(100, (node.min / scaleMax) * 100);
            const maxPct = Math.min(100, (node.max / scaleMax) * 100);
            const isSelected = selectedNode === node.node;

            return (
              <button
                key={node.id}
                type="button"
                aria-label={`Inspect ${node.node} node for ${node.sku}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectNode(isSelected ? null : node.node);
                }}
                style={{
                  left: `${(pt.x / 800) * 100}%`,
                  top: `${(pt.y / 490) * 100}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute w-[184px] text-left bg-white rounded-md px-3 py-2.5 border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? 'border-blue-600 ring-2 ring-blue-100 z-20'
                    : `${meta.borderClass} hover:border-slate-400 z-10`
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {node.node}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${meta.textClass}`}
                  >
                    <StatusIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {meta.label}
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <div className="font-mono tabular-nums text-xs text-slate-900">
                    <span className="text-sm font-semibold">{displayStock}</span>
                    <span className="text-slate-600"> / {node.max}u</span>
                  </div>
                  {node.netTransferDelta !== 0 ? (
                    <span
                      className={`font-mono tabular-nums text-[11px] font-medium ${
                        node.netTransferDelta > 0 ? 'text-emerald-800' : 'text-blue-700'
                      }`}
                    >
                      {node.netTransferDelta > 0
                        ? `+${node.netTransferDelta}u`
                        : `${node.netTransferDelta}u`}
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-[11px] text-slate-600">
                      {displayDays >= 999 ? '∞' : `${displayDays}d`}
                    </span>
                  )}
                </div>

                <div className="relative h-2 bg-slate-100 rounded-xs mt-2 overflow-visible">
                  <div
                    className={`h-full rounded-xs transition-all duration-150 ${meta.barClass}`}
                    style={{ width: `${stockPct}%` }}
                  />
                  <div
                    title={`Crit: ${node.crit}`}
                    className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-red-600"
                    style={{ left: `${critPct}%` }}
                  />
                  <div
                    title={`Min: ${node.min}`}
                    className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-amber-600"
                    style={{ left: `${minPct}%` }}
                  />
                  <div
                    title={`Max: ${node.max}`}
                    className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-slate-600"
                    style={{ left: `${maxPct}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-600">
                  <span>{displayDays >= 999 ? '999d' : `${displayDays}d`} cov</span>
                  {node.unmetAlertUnits > 0 ? (
                    <span className="inline-flex items-center gap-0.5 text-red-700 font-semibold">
                      <BellRing className="w-2.5 h-2.5" aria-hidden="true" />
                      -{node.unmetAlertUnits}u
                    </span>
                  ) : (
                    <span>
                      {node.neededUnits > 0
                        ? `Need ${node.neededUnits}`
                        : node.canGiveUnits > 0
                          ? `Give ${node.canGiveUnits}`
                          : `Min ${node.min}`}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
