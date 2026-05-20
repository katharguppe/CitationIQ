'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { ChevronDown, ChevronRight, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  AggregatorSnapshot,
  ReviewAudit,
  CommunityThread,
  EntityCheck,
  PrSignal,
  PrSignalStatus,
} from '@/lib/types';

interface Props {
  clientId: string;
  initialAggregator: AggregatorSnapshot[];
}

const TABS = [
  { id: 'aggregator',      label: 'Aggregator'      },
  { id: 'reviews',         label: 'Reviews'         },
  { id: 'community',       label: 'Community'       },
  { id: 'knowledge-graph', label: 'Knowledge Graph' },
  { id: 'pr',              label: 'PR'              },
] as const;

type TabId = typeof TABS[number]['id'];

async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json() as Promise<T>;
}

function fmt(date: string | null | undefined): string {
  if (!date) return '—';
  try { return new Date(date).toLocaleString('en-IN'); } catch { return '—'; }
}

// ── Shared ────────────────────────────────────────────────────────────────────

function EmptyState({ message }: { message: string }) {
  return <div className="py-16 text-center text-slate-400 text-sm">{message}</div>;
}

// ── Aggregator tab ────────────────────────────────────────────────────────────

function AggregatorTab({ snapshots }: { snapshots: AggregatorSnapshot[] }) {
  if (!snapshots.length) return <EmptyState message="No aggregator snapshots yet — data will appear after the next scheduled crawl." />;

  return (
    <div className="space-y-4">
      {snapshots.map((snap) => {
        const score = snap?.completeness_score ?? 0;
        const url = snap?.profile_url ?? '';
        const missing = snap?.fields_missing ?? [];
        const pack = snap?.update_pack ?? [];

        return (
          <div key={snap.id} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="font-semibold text-slate-900">{snap?.platform ?? '—'}</p>
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-0.5"
                  >
                    {url.slice(0, 60)}{url.length > 60 ? '…' : ''}
                    <ExternalLink size={10} />
                  </a>
                )}
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-slate-900">{score.toFixed(0)}%</p>
                <p className="text-xs text-slate-400">completeness</p>
              </div>
            </div>

            <div className="h-2 bg-slate-100 rounded-full mb-4">
              <div
                className={cn('h-2 rounded-full',
                  score >= 70 ? 'bg-emerald-500' : score >= 40 ? 'bg-amber-400' : 'bg-red-400')}
                style={{ width: `${score}%` }}
              />
            </div>

            {missing.length > 0 && (
              <div className="mb-3">
                <p className="text-xs font-medium text-slate-500 mb-1.5">Missing fields</p>
                <div className="flex flex-wrap gap-1">
                  {missing.map((f) => (
                    <span key={f} className="text-xs bg-red-50 text-red-700 border border-red-100 rounded px-1.5 py-0.5">{f}</span>
                  ))}
                </div>
              </div>
            )}

            {pack.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1.5">Suggestions</p>
                <ol className="space-y-1">
                  {pack.slice(0, 5).map((u, i) => (
                    <li key={i} className="text-xs text-slate-700 flex gap-2">
                      <span className="text-slate-400 font-mono shrink-0">{i + 1}.</span>
                      <span><span className="font-medium">{u?.field ?? ''}:</span> {u?.suggestion ?? ''}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="text-xs text-slate-400 mt-3">Crawled {fmt(snap?.crawled_at)}</p>
          </div>
        );
      })}
    </div>
  );
}

// ── Reviews tab ───────────────────────────────────────────────────────────────

function ReviewsTab({ audits }: { audits: ReviewAudit[] }) {
  if (!audits.length) return <EmptyState message="No review audits yet — click Run Now to scan review platforms." />;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {audits.map((audit) => {
        const negCount = audit?.negative_count ?? 0;
        const reviewCount = audit?.review_count ?? 0;
        const rating = audit?.average_rating ?? 0;
        const velocity = audit?.review_velocity;

        return (
          <div key={audit.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-slate-900">{audit?.platform ?? '—'}</p>
              {negCount > 0 && (
                <span className="text-xs bg-red-100 text-red-700 font-medium px-2 py-0.5 rounded-full">
                  {negCount} negative
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-xl font-bold text-slate-900">{reviewCount}</p>
                <p className="text-xs text-slate-400">reviews</p>
              </div>
              <div>
                <p className="text-xl font-bold text-amber-500">{rating.toFixed(1)}</p>
                <p className="text-xs text-slate-400">avg rating</p>
              </div>
              <div>
                <p className="text-xl font-bold text-blue-600">
                  {velocity != null ? velocity.toFixed(1) : '—'}
                </p>
                <p className="text-xs text-slate-400">velocity</p>
              </div>
            </div>
            <p className="text-xs text-slate-400">Updated {fmt(audit?.updated_at)}</p>
          </div>
        );
      })}
    </div>
  );
}

// ── Community tab ─────────────────────────────────────────────────────────────

function CommunityTab({ threads }: { threads: CommunityThread[] }) {
  const [opOnly, setOpOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = opOnly
    ? threads.filter((t) => (t?.is_competitor_recommended ?? false) && !(t?.is_client_mentioned ?? false))
    : threads;

  const opCount = threads.filter(
    (t) => (t?.is_competitor_recommended ?? false) && !(t?.is_client_mentioned ?? false),
  ).length;

  if (!threads.length) return <EmptyState message="No community threads yet — data will appear after the next scheduled scan." />;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setOpOnly(false)}
          className={cn('px-3 py-1 rounded-full text-xs font-medium transition-colors',
            !opOnly ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}
        >
          All ({threads.length})
        </button>
        <button
          onClick={() => setOpOnly(true)}
          className={cn('px-3 py-1 rounded-full text-xs font-medium transition-colors',
            opOnly ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}
        >
          Opportunities ({opCount})
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Thread</th>
              <th className="text-left px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden sm:table-cell">Platform</th>
              <th className="text-center px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Comp</th>
              <th className="text-center px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Us</th>
              <th className="text-left px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((t) => {
              const isComp = t?.is_competitor_recommended ?? false;
              const isClient = t?.is_client_mentioned ?? false;
              const status = t?.response_status ?? 'pending';
              const draft = t?.response_draft ?? null;

              return (
                <>
                  <tr
                    key={t.id}
                    className="hover:bg-slate-50 cursor-pointer"
                    onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {expandedId === t.id
                          ? <ChevronDown size={12} className="text-slate-400 shrink-0" />
                          : <ChevronRight size={12} className="text-slate-400 shrink-0" />}
                        <span className="text-slate-800 line-clamp-1">{t?.thread_title ?? '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-500 hidden sm:table-cell">{t?.platform ?? '—'}</td>
                    <td className="px-3 py-3 text-center">
                      {isComp
                        ? <span className="inline-block w-2 h-2 rounded-full bg-red-400" title="Competitor mentioned" />
                        : <span className="inline-block w-2 h-2 rounded-full bg-slate-200" />}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {isClient
                        ? <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" title="Client mentioned" />
                        : <span className="inline-block w-2 h-2 rounded-full bg-slate-200" />}
                    </td>
                    <td className="px-3 py-3">
                      <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium',
                        status === 'posted'  ? 'bg-emerald-100 text-emerald-700' :
                        status === 'skipped' ? 'bg-slate-100 text-slate-500' :
                        'bg-amber-100 text-amber-700'
                      )}>{status}</span>
                    </td>
                  </tr>
                  {expandedId === t.id && draft && (
                    <tr key={`${t.id}-draft`} className="bg-blue-50">
                      <td colSpan={5} className="px-6 py-3">
                        <p className="text-xs font-semibold text-slate-500 mb-1">Draft response</p>
                        <p className="text-sm text-slate-700 leading-relaxed">{draft}</p>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-8">No threads match this filter.</p>
        )}
      </div>
    </div>
  );
}

// ── Knowledge Graph tab ───────────────────────────────────────────────────────

function KnowledgeGraphTab({ check }: { check: EntityCheck | null }) {
  const [draftOpen, setDraftOpen] = useState(false);

  if (!check) return <EmptyState message="No entity check yet — data will appear after the next scheduled monthly check." />;

  const wikidataFound = check?.wikidata_found ?? false;
  const gkpDetected   = check?.gkp_detected   ?? false;
  const wikiNotable   = check?.wikipedia_notable ?? false;
  const wikiFlag      = check?.wikipedia_flag ?? null;

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-400">Last checked {fmt(check?.checked_at)}</p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Wikidata */}
        <div className={cn('border rounded-xl p-5',
          wikidataFound ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50')}>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Wikidata</p>
          <div className="flex items-center gap-2">
            {wikidataFound
              ? <CheckCircle2 size={18} className="text-emerald-600" />
              : <XCircle size={18} className="text-red-500" />}
            <p className={cn('font-semibold', wikidataFound ? 'text-emerald-700' : 'text-red-700')}>
              {wikidataFound ? 'Entity found' : 'Not found'}
            </p>
          </div>
          {check?.wikidata_qid && (
            <a
              href={`https://www.wikidata.org/wiki/${check.wikidata_qid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-2"
            >
              {check.wikidata_qid} <ExternalLink size={10} />
            </a>
          )}
        </div>

        {/* GKP */}
        <div className={cn('border rounded-xl p-5',
          gkpDetected ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white')}>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Knowledge Panel</p>
          <div className="flex items-center gap-2">
            {gkpDetected
              ? <CheckCircle2 size={18} className="text-emerald-600" />
              : <XCircle size={18} className="text-slate-400" />}
            <p className={cn('font-semibold', gkpDetected ? 'text-emerald-700' : 'text-slate-500')}>
              {gkpDetected ? 'Detected' : 'Not detected'}
            </p>
          </div>
          {check?.gkp_snapshot?.title && (
            <p className="text-xs text-slate-600 mt-2">{check.gkp_snapshot.title}</p>
          )}
        </div>

        {/* Wikipedia */}
        <div className={cn('border rounded-xl p-5',
          wikiFlag === 'threshold_met' ? 'border-emerald-200 bg-emerald-50' :
          wikiFlag === 'borderline'    ? 'border-amber-200  bg-amber-50'    :
          'border-slate-200 bg-white')}>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Wikipedia</p>
          <div className="flex items-center gap-2">
            {wikiNotable
              ? <CheckCircle2 size={18} className="text-emerald-600" />
              : <XCircle size={18} className={wikiFlag === 'borderline' ? 'text-amber-500' : 'text-slate-400'} />}
            <p className={cn('font-semibold',
              wikiFlag === 'threshold_met' ? 'text-emerald-700' :
              wikiFlag === 'borderline'    ? 'text-amber-700'   : 'text-slate-500')}>
              {wikiFlag === 'threshold_met' ? 'Notable' :
               wikiFlag === 'borderline'    ? 'Borderline' : 'Not notable'}
            </p>
          </div>
          {check?.wikipedia_url && (
            <a href={check.wikipedia_url} target="_blank" rel="noopener noreferrer"
              className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-2">
              View page <ExternalLink size={10} />
            </a>
          )}
        </div>
      </div>

      {!wikidataFound && check?.wikidata_submission_draft && (
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <button
            onClick={() => setDraftOpen(!draftOpen)}
            className="w-full flex items-center justify-between px-5 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-medium text-slate-700"
          >
            Wikidata submission draft
            {draftOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {draftOpen && (
            <pre className="px-5 py-4 text-xs text-slate-700 bg-white overflow-x-auto">
              {JSON.stringify(check.wikidata_submission_draft, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

// ── PR tab ────────────────────────────────────────────────────────────────────

const PR_STATUSES: PrSignalStatus[] = ['draft', 'approved', 'distributed', 'archived'];

function PrTab({
  signals,
  onApprove,
  onArchive,
  actionLoading,
}: {
  signals: PrSignal[];
  onApprove: (id: string) => void;
  onArchive: (id: string) => void;
  actionLoading: string | null;
}) {
  const [statusFilter, setStatusFilter] = useState<PrSignalStatus | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = statusFilter === 'all'
    ? signals
    : signals.filter((s) => s?.status === statusFilter);

  if (!signals.length) return <EmptyState message="No PR signals yet — data will appear after the next scheduled RSS scan." />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {(['all', ...PR_STATUSES] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn('px-3 py-1 rounded-full text-xs font-medium transition-colors capitalize',
              statusFilter === s ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            {s} ({s === 'all' ? signals.length : signals.filter((x) => x?.status === s).length})
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">News</th>
              <th className="text-left px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden sm:table-cell">Source</th>
              <th className="text-right px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Score</th>
              <th className="text-left px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((sig) => {
              const status    = sig?.status ?? 'draft';
              const score     = sig?.relevance_score ?? 0;
              const checklist = sig?.distribution_checklist ?? [];

              return (
                <>
                  <tr
                    key={sig.id}
                    className="hover:bg-slate-50 cursor-pointer"
                    onClick={() => setExpandedId(expandedId === sig.id ? null : sig.id)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {expandedId === sig.id
                          ? <ChevronDown size={12} className="text-slate-400 shrink-0" />
                          : <ChevronRight size={12} className="text-slate-400 shrink-0" />}
                        <span className="text-slate-800 line-clamp-1">{sig?.news_title ?? '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-500 text-xs hidden sm:table-cell">
                      {sig?.news_source ?? '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-slate-600">
                      {Math.round(score * 100)}%
                    </td>
                    <td className="px-3 py-3">
                      <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium capitalize',
                        status === 'approved'    ? 'bg-emerald-100 text-emerald-700' :
                        status === 'distributed' ? 'bg-blue-100 text-blue-700'      :
                        status === 'archived'    ? 'bg-slate-100 text-slate-500'    :
                        'bg-amber-100 text-amber-700'
                      )}>{status}</span>
                    </td>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1 justify-end">
                        {status === 'draft' && (
                          <button
                            onClick={() => onApprove(sig.id)}
                            disabled={actionLoading === sig.id}
                            className="px-2 py-1 text-xs rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 font-medium"
                          >
                            {actionLoading === sig.id ? '…' : 'Approve'}
                          </button>
                        )}
                        {(status === 'draft' || status === 'approved') && (
                          <button
                            onClick={() => onArchive(sig.id)}
                            disabled={actionLoading === sig.id}
                            className="px-2 py-1 text-xs rounded bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50 font-medium"
                          >
                            Archive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expandedId === sig.id && (
                    <tr key={`${sig.id}-detail`} className="bg-slate-50">
                      <td colSpan={5} className="px-6 py-4 space-y-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-500 mb-1">PR Angle</p>
                          <p className="text-sm text-slate-700">{sig?.pr_angle ?? '—'}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-500 mb-1">Press Release Draft</p>
                          <pre className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                            {sig?.press_release_draft ?? '—'}
                          </pre>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-500 mb-1">
                            Distribution ({checklist.length} contacts)
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {checklist.map((c, i) => (
                              <span key={i} className={cn('text-xs px-2 py-0.5 rounded border',
                                c?.wire_service
                                  ? 'bg-violet-50 border-violet-200 text-violet-700'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              )}>{c?.outlet ?? '—'}</span>
                            ))}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-8">No signals with status "{statusFilter}".</p>
        )}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function OffsiteClient({ clientId, initialAggregator }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('aggregator');
  const [visited, setVisited] = useState<Set<TabId>>(new Set<TabId>(['aggregator']));
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  function activateTab(id: TabId) {
    setActiveTab(id);
    setVisited((prev) => new Set<TabId>([...Array.from(prev), id]));
  }

  const { data: aggData, mutate: mutateAgg } = useSWR<AggregatorSnapshot[]>(
    visited.has('aggregator') ? `/api/offsite/${clientId}/aggregator` : null,
    fetcher, { fallbackData: initialAggregator, revalidateOnFocus: false },
  );
  const { data: revData, mutate: mutateRev } = useSWR<ReviewAudit[]>(
    visited.has('reviews') ? `/api/offsite/${clientId}/reviews` : null,
    fetcher, { fallbackData: [], revalidateOnFocus: false },
  );
  const { data: comData, mutate: mutateCom } = useSWR<CommunityThread[]>(
    visited.has('community') ? `/api/offsite/${clientId}/community` : null,
    fetcher, { fallbackData: [], revalidateOnFocus: false },
  );
  const { data: kgData, mutate: mutateKg } = useSWR<EntityCheck | null>(
    visited.has('knowledge-graph') ? `/api/offsite/${clientId}/knowledge-graph` : null,
    fetcher, { fallbackData: null, revalidateOnFocus: false },
  );
  const { data: prData, mutate: mutatePr } = useSWR<PrSignal[]>(
    visited.has('pr') ? `/api/offsite/${clientId}/pr` : null,
    fetcher, { fallbackData: [], revalidateOnFocus: false },
  );

  async function handleApprove(signalId: string) {
    setActionLoading(signalId);
    try {
      const res = await fetch(`/api/offsite/signal/${signalId}/approve`, { method: 'PATCH' });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      void mutatePr();
    } finally {
      setActionLoading(null);
    }
  }

  async function handleArchive(signalId: string) {
    setActionLoading(signalId);
    try {
      const res = await fetch(`/api/offsite/signal/${signalId}/archive`, { method: 'PATCH' });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      void mutatePr();
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Off-Site Builder</h1>
      </div>

      <div className="flex border-b border-slate-200 gap-0">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => activateTab(id)}
            className={cn(
              'px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
              activeTab === id
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        {activeTab === 'aggregator'      && <AggregatorTab    snapshots={aggData ?? []} />}
        {activeTab === 'reviews'         && <ReviewsTab       audits={revData ?? []} />}
        {activeTab === 'community'       && <CommunityTab     threads={comData ?? []} />}
        {activeTab === 'knowledge-graph' && <KnowledgeGraphTab check={kgData ?? null} />}
        {activeTab === 'pr' && (
          <PrTab
            signals={prData ?? []}
            onApprove={handleApprove}
            onArchive={handleArchive}
            actionLoading={actionLoading}
          />
        )}
      </div>
    </div>
  );
}
