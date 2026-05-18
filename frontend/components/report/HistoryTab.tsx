'use client';

import { cn } from '@/lib/utils';
import type { IterationHistoryRow } from '@/lib/types';

interface Props {
  history:           IterationHistoryRow[];
  activeIterationId: string;
  onSelect:          (iterationId: string) => void;
}

const STATUS_COLOR: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-700',
  running:   'bg-blue-50 text-blue-700',
  failed:    'bg-red-50 text-red-700',
  pending:   'bg-slate-100 text-slate-500',
};

export default function HistoryTab({ history, activeIterationId, onSelect }: Props) {
  if (history.length === 0) {
    return <p className="text-sm text-slate-400 py-6">No history yet</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="text-left pb-2 text-xs text-slate-500 font-medium pr-4">Run #</th>
            <th className="text-left pb-2 text-xs text-slate-500 font-medium pr-4">Date</th>
            <th className="text-left pb-2 text-xs text-slate-500 font-medium pr-4">Status</th>
            <th className="text-right pb-2 text-xs text-slate-500 font-medium pr-4">Prompts</th>
            <th className="text-left pb-2 text-xs text-slate-500 font-medium pr-4">Top Competitor</th>
            <th className="text-right pb-2 text-xs text-slate-500 font-medium">Your Citations</th>
          </tr>
        </thead>
        <tbody>
          {history.map(row => {
            const date    = new Date(row.started_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            const isActive = row.id === activeIterationId;
            return (
              <tr
                key={row.id}
                onClick={() => onSelect(row.id)}
                className={cn(
                  'border-b border-slate-100 cursor-pointer hover:bg-slate-50 transition-colors',
                  isActive && 'bg-blue-50',
                )}
              >
                <td className="py-2.5 pr-4 font-medium text-slate-800">#{row.iteration_number}</td>
                <td className="py-2.5 pr-4 text-slate-600 whitespace-nowrap">{date}</td>
                <td className="py-2.5 pr-4">
                  <span className={cn('text-xs px-2 py-0.5 rounded-full', STATUS_COLOR[row.status] ?? 'bg-slate-100 text-slate-500')}>
                    {row.status}
                  </span>
                </td>
                <td className="py-2.5 pr-4 text-right text-slate-600">{row.prompt_run_count}</td>
                <td className="py-2.5 pr-4 text-slate-600">{row.top_competitor ?? '—'}</td>
                <td className="py-2.5 text-right font-medium text-blue-600">{row.your_citations}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
