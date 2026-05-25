'use client';

import { useState } from 'react';
import { CheckCircle, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserTodo } from '@/lib/types';

const PRIORITY_LABEL: Record<number, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };
const PRIORITY_COLOR: Record<number, string> = {
  1: 'bg-red-50 text-red-700',
  2: 'bg-amber-50 text-amber-700',
  3: 'bg-slate-100 text-slate-600',
};

interface Props {
  todo: UserTodo;
  onDone: (id: string) => void;
}

export default function TodoCard({ todo, onDone }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied]     = useState(false);
  const [loading, setLoading]   = useState(false);

  async function handleDone() {
    setLoading(true);
    try {
      const r = await fetch(`/api/agent-actor/todos/${todo.id}/complete`, { method: 'PATCH' });
      if (r.ok) onDone(todo.id);
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!todo.sample_content) return;
    await navigator.clipboard.writeText(todo.sample_content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          {(() => {
            const p = [1, 2, 3].includes(todo.priority) ? todo.priority : 3;
            return (
              <span className={cn('shrink-0 text-xs font-medium px-2 py-0.5 rounded-full', PRIORITY_COLOR[p])}>
                {PRIORITY_LABEL[p]}
              </span>
            );
          })()}
          {todo.platform && (
            <span className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
              {todo.platform}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 leading-snug">{todo.title}</p>
            {todo.action_text && todo.action_text !== todo.title && (
              <p className="text-xs text-slate-500 mt-0.5">{todo.action_text}</p>
            )}
          </div>
        </div>
        <button
          disabled={loading}
          onClick={handleDone}
          className="shrink-0 flex items-center gap-1 text-xs px-3 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
        >
          <CheckCircle size={13} />
          {loading ? 'Saving…' : 'Mark done'}
        </button>
      </div>

      {todo.sample_content && (
        <div className="mt-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800"
          >
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {expanded ? 'Hide sample content' : 'Show sample content'}
          </button>

          {expanded && (
            <div className="mt-2 relative">
              <pre className="text-xs bg-slate-50 border border-slate-200 rounded p-3 whitespace-pre-wrap text-slate-700 font-mono">
                {todo.sample_content}
              </pre>
              <button
                onClick={handleCopy}
                className="absolute top-2 right-2 flex items-center gap-1 text-xs px-2 py-1 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                {copied ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
