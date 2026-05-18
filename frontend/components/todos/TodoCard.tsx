'use client';

import { useState } from 'react';
import { CheckCircle, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  const [expanded, setExpanded]   = useState(false);
  const [copied, setCopied]       = useState(false);
  const [loading, setLoading]     = useState(false);

  async function handleDone() {
    setLoading(true);
    try {
      await fetch(`/api/agent-actor/todos/${todo.id}/complete`, { method: 'PATCH' });
    } finally {
      setLoading(false);
    }
    onDone(todo.id);
  }

  async function handleCopy() {
    if (!todo.sample_content) return;
    await navigator.clipboard.writeText(todo.sample_content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="border border-slate-200 shadow-none">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <Badge className={cn('shrink-0 text-xs font-medium', PRIORITY_COLOR[todo.priority])}>
              {PRIORITY_LABEL[todo.priority]}
            </Badge>
            {todo.platform && (
              <Badge className="shrink-0 text-xs bg-blue-50 text-blue-700">
                {todo.platform}
              </Badge>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 leading-snug">{todo.title}</p>
              <p className="text-xs text-slate-500 mt-0.5">{todo.action_text}</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={handleDone}
            className="shrink-0 text-xs"
          >
            <CheckCircle size={13} className="mr-1" />
            {loading ? 'Saving…' : 'Mark done'}
          </Button>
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
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopy}
                  className="absolute top-2 right-2 text-xs h-6 px-2"
                >
                  {copied ? <Check size={12} className="mr-1 text-green-600" /> : <Copy size={12} className="mr-1" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
