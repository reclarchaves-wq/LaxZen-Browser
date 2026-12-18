import React, { useState } from 'react';
import { Code2, FileText, Network, Scale, X } from 'lucide-react';
import { BrowserTab } from '../types/browser';

interface DevToolsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tab: BrowserTab;
}

export const DevToolsDrawer: React.FC<DevToolsDrawerProps> = ({ isOpen, onClose, tab }) => {
  const [activeSection, setActiveSection] = useState<'network' | 'dom' | 'fairness'>('network');

  if (!isOpen) return null;

  const page = tab.pageData;

  return (
    <div
      className="h-64 border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col shrink-0"
      aria-label="Developer Tools"
    >
      <div className="flex items-center justify-between px-4 py-1.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveSection('network')}
            className={`px-2.5 py-1 text-xs font-medium rounded flex items-center gap-1.5 ${
              activeSection === 'network'
                ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span>Network & Headers</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('dom')}
            className={`px-2.5 py-1 text-xs font-medium rounded flex items-center gap-1.5 ${
              activeSection === 'dom'
                ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Markup Snapshot</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('fairness')}
            className={`px-2.5 py-1 text-xs font-medium rounded flex items-center gap-1.5 ${
              activeSection === 'fairness'
                ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Odds & DOM Audit</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Developer Tools"
          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4 text-xs font-mono">
        {activeSection === 'network' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-3 border-b border-slate-200 dark:border-zinc-800">
              <div>
                <span className="text-slate-400">Request URL: </span>
                <span className="text-slate-900 dark:text-slate-100 break-all">{tab.url}</span>
              </div>
              <div>
                <span className="text-slate-400">Status: </span>
                <span className="text-slate-900 dark:text-slate-100 tabular-nums">
                  {page ? `${page.statusCode} OK (${page.responseTimeMs} ms)` : 'Internal Route'}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Content-Type: </span>
                <span className="text-slate-900 dark:text-slate-100">
                  {page ? page.contentType : 'application/x-laxzen-view'}
                </span>
              </div>
            </div>

            {page && page.headers.length > 0 ? (
              <table className="w-full text-left">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-200 dark:border-zinc-800">
                    <th className="py-1.5 pr-4 font-medium">Header</th>
                    <th className="py-1.5 font-medium">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-900">
                  {page.headers.map((h) => (
                    <tr key={h.name}>
                      <td className="py-1.5 pr-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {h.name}
                      </td>
                      <td className="py-1.5 text-slate-800 dark:text-slate-200 break-all">
                        {h.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="flex items-center gap-2 text-slate-500">
                <FileText className="w-4 h-4" />
                <span>Navigate to an external URL to inspect live HTTP response headers.</span>
              </div>
            )}
          </div>
        )}

        {activeSection === 'dom' && (
          <div>
            {page?.html ? (
              <pre className="whitespace-pre-wrap break-words text-slate-700 dark:text-slate-300 leading-relaxed">
                {page.html.slice(0, 8000)}
              </pre>
            ) : (
              <div className="text-slate-500">
                Built-in view rendered natively. Open any external webpage to inspect sanitized HTML markup.
              </div>
            )}
          </div>
        )}

        {activeSection === 'fairness' && (
          <pre className="whitespace-pre-wrap break-words text-slate-700 dark:text-slate-300 leading-relaxed">
            {JSON.stringify(tab.fairnessReport ?? page?.fairness ?? { status: 'neutral' }, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
};
