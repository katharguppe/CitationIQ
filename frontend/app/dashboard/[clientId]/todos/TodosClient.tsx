'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import TodoCard from '@/components/todos/TodoCard';
import type { UserTodo, TodoCategory, TodoPriority } from '@/lib/types';

// ── Static maps ───────────────────────────────────────────────────────────────

const CATEGORY_TABS: { label: string; value: TodoCategory | 'all' }[] = [
  { label: 'All',         value: 'all'         },
  { label: 'Social',      value: 'social_media' },
  { label: 'PR',          value: 'pr'           },
  { label: 'Content',     value: 'content'      },
  { label: 'Aggregator',  value: 'aggregator'   },
  { label: 'Other',       value: 'other'        },
];

const PRIORITY_CHIPS: { label: string; value: TodoPriority | 0 }[] = [
  { label: 'All Priorities', value: 0 },
  { label: 'High',           value: 1 },
  { label: 'Medium',         value: 2 },
  { label: 'Low',            value: 3 },
];

// ── Fetcher ───────────────────────────────────────────────────────────────────

async function fetchTodos(clientId: string): Promise<UserTodo[]> {
  const res = await fetch(`/api/agent-actor/todos?clientId=${encodeURIComponent(clientId)}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to load todos');
  return res.json();
}

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  clientId: string;
  initial:  UserTodo[];
}

export default function TodosClient({ clientId, initial }: Props) {
  const { data = [], mutate } = useSWR<UserTodo[]>(
    ['todos', clientId],
    () => fetchTodos(clientId),
    { fallbackData: initial, refreshInterval: 60_000 },
  );

  const [activeCategory, setActiveCategory] = useState<TodoCategory | 'all'>('all');
  const [activePriority,  setActivePriority]  = useState<TodoPriority | 0>(0);

  const filtered = data.filter(t => {
    const catMatch = activeCategory === 'all' || t.category === activeCategory;
    const priMatch = activePriority  === 0    || t.priority  === activePriority;
    return catMatch && priMatch;
  });

  function handleDone(id: string) {
    mutate(data.filter(t => t.id !== id), false);
  }

  return (
    <div className="space-y-4">
      {/* Category tabs */}
      <div className="flex gap-1 border-b border-slate-200 pb-0">
        {CATEGORY_TABS.map(tab => (
          <button
            key={tab.value}
            onClick={() => { setActiveCategory(tab.value); setActivePriority(0); }}
            className={cn(
              'px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
              activeCategory === tab.value
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-900',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Priority chips */}
      <div className="flex flex-wrap gap-2">
        {PRIORITY_CHIPS.map(chip => (
          <button
            key={chip.value}
            onClick={() => setActivePriority(chip.value)}
            className={cn(
              'text-xs px-3 py-1.5 rounded-full border transition-colors',
              activePriority === chip.value
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Card list */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-2">
          <CheckCircle2 size={32} className="text-slate-300" />
          <p className="text-sm">No pending to-dos for this category</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(todo => (
            <TodoCard key={todo.id} todo={todo} onDone={handleDone} />
          ))}
        </div>
      )}
    </div>
  );
}
