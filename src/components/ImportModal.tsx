import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { InventoryRow } from '../data/initialDataset';
import { parseDatasetInput } from '../engine/csvUtils';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (rows: InventoryRow[], skippedErrors: string[]) => void;
}

const SAMPLE_CSV = `node,sku,stock,demand,crit,min,max,batch
Hub,Bearings,25,10,10,20,60,10
North,Bearings,8,8,10,20,40,10
South,Bearings,30,5,10,20,40,10`;

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [rawText, setRawText] = useState(SAMPLE_CSV);
  const [errorList, setErrorList] = useState<string[]>([]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
        setErrorList([]);
      }
    };
    reader.readAsText(file);
  };

  const handleApply = () => {
    const result = parseDatasetInput(rawText);
    if (result.error) {
      setErrorList(
        result.skippedErrors.length > 0 ? result.skippedErrors : [result.error]
      );
      return;
    }
    setErrorList([]);
    onImport(result.rows, result.skippedErrors);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold text-slate-900">
              Paste CSV Inventory Rows
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Plain text CSV with columns: node, sku, stock, demand, crit, min, max, batch. Invalid rows are skipped.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Paste CSV modal"
            className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="csv-file-upload"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload CSV File
              <input
                id="csv-file-upload"
                type="file"
                accept=".csv,text/csv"
                aria-label="Upload CSV file"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
            <span className="text-xs text-slate-600">
              Header row required: node, sku, stock
            </span>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (errorList.length > 0) setErrorList([]);
            }}
            rows={10}
            spellCheck={false}
            aria-label="Paste CSV text input"
            className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
          />

          {errorList.length > 0 && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 space-y-1 max-h-32 overflow-y-auto"
            >
              {errorList.map((err, idx) => (
                <div key={idx} className="font-mono">
                  {err}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel CSV import"
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            aria-label="Load validated CSV rows"
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load CSV
          </button>
        </div>
      </div>
    </div>
  );
};
