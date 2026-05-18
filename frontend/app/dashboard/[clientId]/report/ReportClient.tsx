'use client';

import { useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, Globe, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import TodoCard from '@/components/todos/TodoCard';
import type { AgentReport, AgentReportTask, UserTodo } from '@/lib/types';

// ── Static maps ───────────────────────────────────────────────────────────────

const TASK_TYPE_LABEL: Record<string, string> = {
  content_generation: 'Generate content',
  schema_update:      'Update schema markup',
  social_post_draft:  'Draft social post',
};

const TASK_STATUS_COLOR: Record<string, string> = {
  pending:  'bg-amber-50 text-amber-700',
  running:  'bg-blue-50 text-blue-700',
  done:     'bg-emerald-50 text-emerald-700',
  failed:   'bg-red-50 text-red-700',
};

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {count !== undefined && (
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">{count}</span>
      )}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 py-6 text-slate-400 text-sm">
      <CheckCircle2 size={16} className="text-slate-300" />
      {message}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  report: AgentReport;
}

export default function ReportClient({ report }: Props) {
  const [tasks, setTasks]         = useState<AgentReportTask[]>(report.agent_tasks);
  const [todos, setTodos]         = useState<UserTodo[]>(report.user_todos);
  const [approving, setApproving] = useState<string | null>(null);

  async function handleApprove(taskId: string) {
    setApproving(taskId);
    try {
      const r = await fetch(`/api/agent-implementor/tasks/${taskId}/approve`, { method: 'POST' });
      if (!r.ok) {
        window.alert('Failed to approve task. Please try again.');
      } else {
        setTasks(prev =>
          prev.map(t => t.id === taskId ? { ...t, status: 'running' } : t)
        );
      }
    } finally {
      setApproving(null);
    }
  }

  function handleTodoDone(id: string) {
    setTodos(prev => prev.filter(t => t.id !== id));
  }

  const { iteration, summary, sources, why_competitors_rank } = report;
  const runDate = new Date(iteration.started_at).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  return (
    <div className="space-y-8">

      {/* ── Section 1: Summary ── */}
      <section>
        <SectionHeader title="Overall Summary" />
        <p className="text-xs text-slate-400 mb-4">
          Run #{iteration.iteration_number} · {runDate} · {summary.total_prompts} prompts
        </p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {/* Your citations */}
          <div className="border border-slate-200 rounded-lg p-3 bg-white">
            <p className="text-xs text-slate-500">Your citations</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{summary.your_citations}</p>
          </div>
          {/* Competitor stat cards */}
          {summary.competitors.map(c => (
            <div key={c.name} className="border border-slate-200 rounded-lg p-3 bg-white">
              <p className="text-xs text-slate-500 truncate">{c.name}</p>
              <p className="text-2xl font-bold text-slate-700 mt-1">{c.count}</p>
            </div>
          ))}
        </div>
        {/* Engine pills */}
        <div className="flex flex-wrap gap-2 mt-3">
          {summary.engines.map(e => (
            <span key={e} className="text-xs px-2 py-1 rounded-full bg-slate-100 text-slate-600">
              {e}
            </span>
          ))}
        </div>
      </section>

      {/* ── Section 2: Sources ── */}
      <section>
        <SectionHeader title="Sources the Agent Looked At" count={sources.length} />
        {sources.length === 0 ? (
          <EmptyState message="No sources found for this run" />
        ) : (
          <div className="space-y-2">
            {sources.map(s => (
              <div key={s.url} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 bg-white">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe size={13} className="text-slate-400 shrink-0" />
                  <span className="text-sm text-slate-700 truncate">{s.domain}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-3">
                  {s.domain_authority_score !== null && (
                    <span className="text-xs text-slate-400">DA {s.domain_authority_score}</span>
                  )}
                  <span className={cn(
                    'text-xs px-2 py-0.5 rounded-full',
                    s.has_faq_schema ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                  )}>
                    {s.has_faq_schema ? 'FAQ ✓' : 'No FAQ'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Section 3: Why competitors rank ── */}
      <section>
        <SectionHeader title="Why Competitors Are on Top" count={why_competitors_rank.length} />
        {why_competitors_rank.length === 0 ? (
          <EmptyState message="No analysis available yet" />
        ) : (
          <ul className="space-y-2">
            {why_competitors_rank.map((reason, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                {reason}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Section 4: Auto tasks ── */}
      <section>
        <SectionHeader title="What the System Will Do Automatically" count={tasks.length} />
        {tasks.length === 0 ? (
          <EmptyState message="No automatic tasks for this run" />
        ) : (
          <div className="space-y-2">
            {tasks.map(task => (
              <div key={task.id} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2.5 bg-white">
                <div className="flex items-center gap-2">
                  <ClipboardList size={13} className="text-slate-400" />
                  <span className="text-sm text-slate-700">
                    {TASK_TYPE_LABEL[task.type] ?? task.type}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn('text-xs px-2 py-0.5 rounded-full', TASK_STATUS_COLOR[task.status] ?? 'bg-slate-100 text-slate-500')}>
                    {task.status}
                  </span>
                  {task.status === 'pending' && (
                    <button
                      disabled={approving === task.id}
                      onClick={() => handleApprove(task.id)}
                      className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                    >
                      {approving === task.id
                        ? <><Loader2 size={11} className="animate-spin" /> Approving…</>
                        : 'Approve'
                      }
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Section 5: Manual todos ── */}
      <section>
        <SectionHeader title="What YOU Need to Do" count={todos.length} />
        {todos.length === 0 ? (
          <EmptyState message="No manual actions for this run" />
        ) : (
          <div className="space-y-3">
            {todos.map(todo => (
              <TodoCard key={todo.id} todo={todo} onDone={handleTodoDone} />
            ))}
          </div>
        )}
      </section>

    </div>
  );
}
