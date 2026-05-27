'use client';

import { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { Download } from 'lucide-react';
import InsightsTab from '@/components/report/InsightsTab';
import ActionsTab  from '@/components/report/ActionsTab';
import HistoryTab  from '@/components/report/HistoryTab';
import TodoCard    from '@/components/todos/TodoCard';
import type { AgentReport, UserTodo } from '@/lib/types';

type Tab = 'insights' | 'actions' | 'todos' | 'history';

const TABS: { id: Tab; label: string }[] = [
  { id: 'insights', label: 'Insights' },
  { id: 'actions',  label: 'Actions' },
  { id: 'todos',    label: 'To-Dos' },
  { id: 'history',  label: 'History' },
];

const TODO_CATEGORIES = ['All', 'Social', 'PR', 'Content', 'Aggregator', 'Other'] as const;
type CategoryFilter = typeof TODO_CATEGORIES[number];

const PRIORITY_MAP: Record<number, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };
const PRIORITY_FILTERS = ['All', 'High', 'Medium', 'Low'] as const;
type PriorityFilter = typeof PRIORITY_FILTERS[number];

interface Props {
  report:   AgentReport;
  clientId: string;
}

export default function ReportClient({ report: initialReport, clientId }: Props) {
  const [report, setReport]             = useState<AgentReport>(initialReport);
  const [activeTab, setActiveTab]       = useState<Tab>('insights');
  const [todos, setTodos]               = useState<UserTodo[]>(initialReport.user_todos);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('All');
  const [loadingIteration, setLoadingIteration] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  function handleDownloadPDF() {
    setIsPrinting(true);
    // Wait for React to re-render with all tabs visible before printing
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
        setIsPrinting(false);
      });
    });
  }

  const handleSelectIteration = useCallback(async (iterationId: string) => {
    if (iterationId === report.iteration.id) return;
    setLoadingIteration(true);
    try {
      const res = await fetch(`/api/agent-report/${clientId}?iterationId=${iterationId}`);
      if (res.ok) {
        const data: AgentReport = await res.json();
        setReport(data);
        setTodos(data.user_todos);
        setActiveTab('insights');
      }
    } finally {
      setLoadingIteration(false);
    }
  }, [report.iteration.id, clientId]);

  function handleTodoDone(id: string) {
    setTodos(prev => prev.filter(t => t.id !== id));
  }

  const filteredTodos = todos.filter(t => {
    if (categoryFilter !== 'All' && t.category.toLowerCase() !== categoryFilter.toLowerCase()) return false;
    if (priorityFilter !== 'All' && PRIORITY_MAP[t.priority] !== priorityFilter) return false;
    return true;
  });

  const { iteration, summary } = report;
  const runDate = new Date(iteration.started_at).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  return (
    <div id={isPrinting ? 'report-print-root' : undefined} className="space-y-5">

      {/* Header summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600">
        <span>
          <span className="font-medium text-slate-800">Run #{iteration.iteration_number}</span>
          {' · '}{runDate}
          {' · '}{summary.total_prompts} prompts
        </span>
        <div className="flex flex-wrap gap-2">
          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-medium">
            Your citations: {summary.your_citations}
          </span>
          {summary.competitors.slice(0, 3).map(c => (
            <span key={c.name} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs">
              {c.name}: {c.count}
            </span>
          ))}
        </div>
        <button
          data-no-print
          onClick={handleDownloadPDF}
          disabled={isPrinting}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 transition-colors shrink-0 disabled:opacity-50"
        >
          <Download size={14} />
          {isPrinting ? 'Preparing…' : 'Download PDF'}
        </button>
      </div>

      {/* Tab nav — hidden when printing */}
      <div className={cn('flex gap-0 border-b border-slate-200', isPrinting && 'hidden')}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'px-4 py-2.5 text-sm font-medium border-b-2 transition-colors',
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700',
            )}
          >
            {tab.label}
            {tab.id === 'actions' && report.agent_tasks.filter(t => t.status === 'pending').length > 0 && (
              <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                {report.agent_tasks.filter(t => t.status === 'pending').length}
              </span>
            )}
            {tab.id === 'todos' && todos.length > 0 && (
              <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {todos.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {loadingIteration ? (
        <div className="flex items-center justify-center py-16 text-slate-400 text-sm">Loading iteration…</div>
      ) : (
        <>
          {(activeTab === 'insights' || isPrinting) && (
            <div className={isPrinting ? 'print-section' : ''}>
              {isPrinting && <h2 className="text-base font-semibold text-slate-800 mb-3 mt-6">Insights</h2>}
              <InsightsTab report={report} />
            </div>
          )}

          {(activeTab === 'actions' || isPrinting) && (
            <div className={isPrinting ? 'print-section' : ''}>
              {isPrinting && <h2 className="text-base font-semibold text-slate-800 mb-3 mt-6">Actions</h2>}
              <ActionsTab tasks={report.agent_tasks} clientId={clientId} />
            </div>
          )}

          {(activeTab === 'todos' || isPrinting) && (
            <div className={cn('space-y-4', isPrinting && 'print-section')}>
              {isPrinting && <h2 className="text-base font-semibold text-slate-800 mb-3 mt-6">To-Dos</h2>}
              {!isPrinting && (
                <div className="flex flex-wrap gap-3">
                  <div className="flex gap-1">
                    {TODO_CATEGORIES.map(c => (
                      <button
                        key={c}
                        onClick={() => setCategoryFilter(c)}
                        className={cn(
                          'text-xs px-3 py-1 rounded-full border transition-colors',
                          categoryFilter === c
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {PRIORITY_FILTERS.map(p => (
                      <button
                        key={p}
                        onClick={() => setPriorityFilter(p)}
                        className={cn(
                          'text-xs px-3 py-1 rounded-full border transition-colors',
                          priorityFilter === p
                            ? 'bg-slate-700 text-white border-slate-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {todos.length === 0 ? (
                <p className="text-sm text-slate-400 py-6">No to-dos</p>
              ) : (
                <div className="space-y-3">
                  {(isPrinting ? todos : filteredTodos).map(todo => (
                    <TodoCard key={todo.id} todo={todo} onDone={handleTodoDone} />
                  ))}
                </div>
              )}
            </div>
          )}

          {(activeTab === 'history' || isPrinting) && (
            <div className={isPrinting ? 'print-section' : ''}>
              {isPrinting && <h2 className="text-base font-semibold text-slate-800 mb-3 mt-6">History</h2>}
              <HistoryTab
                history={report.iteration_history}
                activeIterationId={report.iteration.id}
                onSelect={handleSelectIteration}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
