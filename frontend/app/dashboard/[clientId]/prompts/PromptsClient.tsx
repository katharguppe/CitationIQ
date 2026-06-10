'use client';

import { useState, useRef, Fragment } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { proxyFetch } from '@/lib/api';
import { fmt } from '@/lib/utils';
import type { PromptAnalysis } from '@/lib/types';
import { ChevronUp, ChevronDown, Play, Loader2, Search, X, LayoutGrid, List } from 'lucide-react';
import GeneratePromptsButton from './GeneratePromptsButton';

interface SearchResult {
  id: string;
  text: string;
  intent_type: string;
  score: number;
}

interface ClusterGroup {
  label: string;
  intent_type: string;
  prompts: { id: string; text: string; intent_type: string }[];
}

interface Props {
  clientId: string;
  initial: PromptAnalysis[] | null;
  brand?: string;
  city?: string;
  model?: string;
}

interface PromptRun {
  id: string;
  engine: string;
  raw_response: string | null;
  ran_at: string;
}

type SortKey = 'citation_rate' | 'run_count';

const INTENT_BADGE: Record<string, string> = {
  informational: 'bg-blue-100 text-blue-700',
  navigational: 'bg-purple-100 text-purple-700',
  transactional: 'bg-emerald-100 text-emerald-700',
  commercial: 'bg-amber-100 text-amber-700',
};

const ENGINE_LABEL: Record<string, string> = {
  chatgpt: 'ChatGPT',
  perplexity: 'Perplexity',
  gemini: 'Gemini',
  claude: 'Claude',
  cerebras: 'Cerebras',
};

function fillTokens(text: string, brand: string, city: string, model: string): string {
  return text
    .replace(/\{brand\}/g, brand || '{brand}')
    .replace(/\{city\}/g, city || '{city}')
    .replace(/\{model\}/g, model || '{model}')
    .replace(/\{[^}]+\}/g, m => m);
}

export default function PromptsClient({ clientId, initial, brand = '', city = '', model = '' }: Props) {
  const { data, isLoading } = useSWR<PromptAnalysis[]>(
    ['prompts', clientId],
    () => proxyFetch<PromptAnalysis[]>(clientId, 'prompts'),
    { fallbackData: initial ?? undefined, refreshInterval: 300_000 },
  );

  const [sortKey, setSortKey] = useState<SortKey>('citation_rate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [running, setRunning] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [runs, setRuns] = useState<PromptRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [activeEngine, setActiveEngine] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [clustered, setClustered] = useState(false);
  const [clusters, setClusters] = useState<ClusterGroup[]>([]);
  const [clustersLoading, setClustersLoading] = useState(false);

  async function handleRunPrompts() {
    setRunning(true);
    try {
      const res = await fetch(`/api/prompt-engine/${clientId}/run-agent`, { method: 'POST' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? `${res.status}`);
      }
      const { enqueued } = await res.json() as { enqueued: number };
      toast.success(`${enqueued} prompt runs queued — check Recommendations when done`);
    } catch {
      toast.error('Failed to queue prompt runs — try again');
    } finally {
      setRunning(false);
    }
  }

  async function handleRowClick(promptId: string) {
    if (expandedId === promptId) {
      setExpandedId(null);
      setRuns([]);
      setActiveEngine(null);
      return;
    }
    setExpandedId(promptId);
    setRuns([]);
    setActiveEngine(null);
    setRunsLoading(true);
    try {
      const res = await fetch(`/api/analytics/${clientId}/prompts/${promptId}/runs`);
      if (!res.ok) throw new Error('Failed to load answers');
      const data = await res.json() as PromptRun[];
      setRuns(data);
      if (data.length > 0) setActiveEngine(data[0].engine);
    } catch {
      toast.error('Could not load answers for this prompt');
    } finally {
      setRunsLoading(false);
    }
  }

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!value.trim()) {
      setSearchResults([]);
      return;
    }
    searchTimeout.current = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/prompts/search?q=${encodeURIComponent(value)}`);
        if (res.ok) {
          const data = await res.json() as SearchResult[];
          setSearchResults(data.filter(r => r.score >= 0.30));
        }
      } finally {
        setSearchLoading(false);
      }
    }, 300);
  }

  async function toggleClustered() {
    if (clustered) {
      setClustered(false);
      return;
    }
    setClustered(true);
    if (clusters.length > 0) return;
    setClustersLoading(true);
    try {
      const res = await fetch(`/api/prompts/clusters?clientId=${encodeURIComponent(clientId)}`);
      if (res.ok) setClusters(await res.json() as ClusterGroup[]);
    } finally {
      setClustersLoading(false);
    }
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const sorted = data ? [...data].sort((a, b) => {
    const mul = sortDir === 'desc' ? -1 : 1;
    return (a[sortKey] - b[sortKey]) * mul;
  }) : [];

  const maxRate = data ? Math.max(...data.map(p => p.citation_rate), 0.01) : 0.01;

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return <ChevronDown className="w-3 h-3 text-slate-300" />;
    return sortDir === 'desc'
      ? <ChevronDown className="w-3 h-3 text-slate-600" />
      : <ChevronUp className="w-3 h-3 text-slate-600" />;
  }

  const activeRun = runs.find(r => r.engine === activeEngine);

  return (
    <div className="space-y-6">
      {/* Semantic Search */}
      <div className="relative">
        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 bg-white focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
          {searchLoading
            ? <Loader2 size={15} className="text-slate-400 animate-spin shrink-0" />
            : <Search size={15} className="text-slate-400 shrink-0" />}
          <input
            type="text"
            value={searchQuery}
            onChange={e => handleSearchChange(e.target.value)}
            placeholder="Search prompts by meaning… e.g. 'customer trust'"
            className="flex-1 text-sm text-slate-700 placeholder-slate-400 outline-none bg-transparent"
          />
          {searchQuery && (
            <button onClick={() => { if (searchTimeout.current) clearTimeout(searchTimeout.current); setSearchQuery(''); setSearchResults([]); }}>
              <X size={14} className="text-slate-400 hover:text-slate-600" />
            </button>
          )}
        </div>

        {searchResults.length > 0 && (
          <div className="mt-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-100">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                {searchResults.length} related prompts found
              </p>
            </div>
            <ul className="divide-y divide-slate-100">
              {searchResults.map(r => (
                <li key={r.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <p className="text-sm text-slate-700 flex-1">{fillTokens(r.text, brand, city, model)}</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${INTENT_BADGE[r.intent_type] ?? 'bg-slate-100 text-slate-600'}`}>
                      {r.intent_type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {Math.round(r.score * 100)}% match
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {searchQuery && !searchLoading && searchResults.length === 0 && (
          <div className="mt-2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-400">
            No related prompts found for &quot;{searchQuery}&quot;
          </div>
        )}
      </div>

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Prompt-Level Analysis</h1>
          <p className="text-sm text-slate-500 mt-0.5">Citation rate per prompt (last 30 days) — click a row to see answers</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={toggleClustered}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              clustered
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            {clustered ? <List size={14} /> : <LayoutGrid size={14} />}
            {clustered ? 'List View' : 'Group by Topic'}
          </button>
          <GeneratePromptsButton clientId={clientId} />
          <button
            onClick={handleRunPrompts}
            disabled={running}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Play size={14} className={running ? 'animate-pulse' : ''} />
            {running ? 'Queueing…' : 'Run Prompts'}
          </button>
        </div>
      </div>

      {!clustered && isLoading && !data && (
        <div className="h-64 bg-slate-100 rounded-xl animate-pulse" />
      )}

      {!clustered && !isLoading && (!data || data.length === 0) && (
        <p className="text-slate-400 text-sm">No prompt data yet.</p>
      )}

      {clustered && (
        <div className="space-y-4">
          {clustersLoading && (
            <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
          )}
          {!clustersLoading && clusters.length === 0 && (
            <p className="text-slate-400 text-sm">No clustered data yet — embeddings may still be generating.</p>
          )}
          {!clustersLoading && clusters.map(group => (
            <div key={group.intent_type} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700">{group.label}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${INTENT_BADGE[group.intent_type] ?? 'bg-slate-100 text-slate-600'}`}>
                  {group.prompts.length} prompt{group.prompts.length !== 1 ? 's' : ''}
                </span>
              </div>
              <ul className="divide-y divide-slate-100">
                {group.prompts.map(p => (
                  <li key={p.id} className="px-4 py-3 text-sm text-slate-700">{fillTokens(p.text, brand, city, model)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {!clustered && data && data.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left">
                <th className="px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide w-1/2">
                  Prompt
                </th>
                <th className="px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">
                  Intent
                </th>
                <th
                  className="px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide cursor-pointer select-none"
                  onClick={() => toggleSort('citation_rate')}
                >
                  <span className="flex items-center gap-1">Citation Rate <SortIcon col="citation_rate" /></span>
                </th>
                <th
                  className="px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide cursor-pointer select-none"
                  onClick={() => toggleSort('run_count')}
                >
                  <span className="flex items-center gap-1">Runs <SortIcon col="run_count" /></span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.map((p) => (
                <Fragment key={p.prompt_id}>
                  <tr
                    onClick={() => handleRowClick(p.prompt_id)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 text-slate-800 max-w-xs">
                      <div className="flex items-center gap-2">
                        {expandedId === p.prompt_id
                          ? <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          : <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                        <p className="truncate" title={fillTokens(p.text, brand, city, model)}>{fillTokens(p.text, brand, city, model)}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${INTENT_BADGE[p.intent_type] ?? 'bg-slate-100 text-slate-600'}`}
                      >
                        {p.intent_type.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full"
                            style={{ width: `${(p.citation_rate / maxRate) * 100}%` }}
                          />
                        </div>
                        <span className="text-slate-700 tabular-nums">{fmt(p.citation_rate)}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{p.run_count}</td>
                  </tr>

                  {expandedId === p.prompt_id && (
                    <tr key={`${p.prompt_id}-expanded`}>
                      <td colSpan={4} className="px-4 py-4 bg-slate-50 border-b border-slate-100">
                        {runsLoading && (
                          <div className="flex items-center gap-2 text-slate-400 text-sm">
                            <Loader2 size={14} className="animate-spin" />
                            Loading answers…
                          </div>
                        )}

                        {!runsLoading && runs.length === 0 && (
                          <p className="text-slate-400 text-sm">No completed runs yet for this prompt.</p>
                        )}

                        {!runsLoading && runs.length > 0 && (
                          <div className="space-y-3">
                            <div className="flex gap-2 flex-wrap">
                              {runs.map(r => (
                                <button
                                  key={r.engine}
                                  onClick={(e) => { e.stopPropagation(); setActiveEngine(r.engine); }}
                                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                                    activeEngine === r.engine
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300'
                                  }`}
                                >
                                  {ENGINE_LABEL[r.engine] ?? r.engine}
                                </button>
                              ))}
                            </div>
                            {activeRun && (
                              <div className="bg-white rounded-lg border border-slate-200 p-4 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                                {activeRun.raw_response ?? 'No response text stored.'}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
