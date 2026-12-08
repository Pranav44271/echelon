import React from 'react';
import { ArrowRight } from 'lucide-react';

export type ActivityCategory = 'Transfer' | 'Manual Edit' | 'Undo' | 'CSV Import' | 'Scenario';

export interface ActivityLogEntry {
  id: string;
  time: string;
  category: ActivityCategory;
  sku: string;
  details: string;
  units?: number;
  emergency?: boolean;
}

interface ActivityLogProps {
  entries: ActivityLogEntry[];
}

export const ActivityLog: React.FC<ActivityLogProps> = ({ entries }) => {
  return (
    <section
      id="activity-log"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Execution &amp; Audit Activity Log
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Tracks executed transfers, manual inventory edits, CSV imports, and undo actions with timestamps.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
          {entries.length} entries
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-slate-600">
          No activity recorded yet. Execute a transfer or edit inventory values to log changes.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
                <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Event</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Product</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Details</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Units</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {entries.map((entry) => (
                <tr key={entry.id} className="h-[40px] hover:bg-slate-50/80">
                  <td className="py-1.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {entry.time}
                  </td>
                  <td className="py-1.5 px-4 whitespace-nowrap">
                    <span
                      className={`font-medium ${
                        entry.emergency
                          ? 'text-red-700'
                          : entry.category === 'Undo'
                            ? 'text-amber-800'
                            : entry.category === 'Manual Edit'
                              ? 'text-blue-700'
                              : 'text-slate-800'
                      }`}
                    >
                      {entry.emergency ? 'Emergency Transfer' : entry.category}
                    </span>
                  </td>
                  <td className="py-1.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {entry.sku}
                  </td>
                  <td className="py-1.5 px-4 text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      {entry.details.includes('->') ? (
                        <>
                          <span>{entry.details.split('->')[0].trim()}</span>
                          <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" aria-hidden="true" />
                          <span>{entry.details.split('->')[1].trim()}</span>
                        </>
                      ) : (
                        <span>{entry.details}</span>
                      )}
                    </span>
                  </td>
                  <td className="py-1.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {typeof entry.units === 'number' ? entry.units : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
