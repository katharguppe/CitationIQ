'use client';

import { useState } from 'react';
import { ClipboardList, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgentReportTask } from '@/lib/types';

interface Props {
  tasks:     AgentReportTask[];
  clientId:  string;
}

const TASK_TYPE_LABEL: Record<string, string> = {
  content_generation: 'Generate FAQ page',
  schema_update:      'Add schema markup',
  social_post_draft:  'Draft social post',
};

const IMPACT_COLOR: Record<string, string> = {
  High:   'bg-red-50 text-red-700',
  Medium: 'bg-amber-50 text-amber-700',
  Low:    'bg-emerald-50 text-emerald-700',
};

const STATUS_COLOR: Record<string, string> = {
  pending:   'bg-amber-50 text-amber-700',
  running:   'bg-blue-50 text-blue-700',
  done:      'bg-emerald-50 text-emerald-700',
  failed:    'bg-red-50 text-red-700',
  dismissed: 'bg-slate-100 text-slate-400',
};

export default function ActionsTab({ tasks: initialTasks }: Props) {
  const [tasks, setTasks]         = useState<AgentReportTask[]>(initialTasks);
  const [approving, setApproving] = useState<string | null>(null);
  const [dismissing, setDismissing] = useState<string | null>(null);

  async function handleApprove(taskId: string) {
    setApproving(taskId);
    try {
      const r = await fetch(`/api/agent-implementor/tasks/${taskId}/approve`, { method: 'POST' });
      if (r.ok) setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: 'running' } : t));
      else window.alert('Failed to approve task.');
    } finally { setApproving(null); }
  }

  async function handleDismiss(taskId: string) {
    setDismissing(taskId);
    try {
      const r = await fetch(`/api/agent-implementor/tasks/${taskId}/dismiss`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' } });
      if (r.ok) setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: 'dismissed' } : t));
      else window.alert('Failed to dismiss task.');
    } finally { setDismissing(null); }
  }

  if (tasks.length === 0) {
    return <p className="text-sm text-slate-400 py-6">No automatic actions for this run</p>;
  }

  return (
    <div className="space-y-3">
      {tasks.map(task => {
        const payload = task.payload as Record<string, unknown>;
        const impact  = payload.expected_impact as string | undefined;
        const effort  = payload.effort          as string | undefined;
        const desc    = payload.description     as string | undefined;

        return (
          <div key={task.id} className={cn('border rounded-lg p-4 bg-white', task.status === 'dismissed' && 'opacity-50')}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <ClipboardList size={14} className="text-slate-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800">{TASK_TYPE_LABEL[task.type] ?? task.type}</p>
                  {desc && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{desc}</p>}
                </div>
              </div>
              <span className={cn('text-xs px-2 py-0.5 rounded-full shrink-0', STATUS_COLOR[task.status] ?? 'bg-slate-100 text-slate-500')}>
                {task.status}
              </span>
            </div>

            <div className="flex items-center gap-2 mt-3 flex-wrap">
              {impact && (
                <span className={cn('text-xs px-2 py-0.5 rounded-full', IMPACT_COLOR[impact] ?? 'bg-slate-100 text-slate-500')}>
                  Impact: {impact}
                </span>
              )}
              {effort && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  Effort: {effort}
                </span>
              )}
            </div>

            {task.status === 'pending' && (
              <div className="flex items-center gap-2 mt-3">
                <button
                  disabled={approving === task.id}
                  onClick={() => handleApprove(task.id)}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {approving === task.id
                    ? <><Loader2 size={11} className="animate-spin" /> Approving…</>
                    : 'Approve & Run'
                  }
                </button>
                <button
                  disabled={dismissing === task.id}
                  onClick={() => handleDismiss(task.id)}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  {dismissing === task.id
                    ? <><Loader2 size={11} className="animate-spin" /> Dismissing…</>
                    : <><X size={11} /> Dismiss</>
                  }
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
