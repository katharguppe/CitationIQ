'use client';

import { useState } from 'react';
import { AlertCircle, AlertTriangle, ChevronDown, ChevronRight, Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgentReport, PerPromptReco } from '@/lib/types';

interface Props {
  report: AgentReport;
  isPrinting?: boolean;
}

function PromptRow({ reco, isPrinting }: { reco: PerPromptReco; isPrinting?: boolean }) {
  const [open, setOpen] = useState(false);
  const expanded = isPrinting || open;
  const expandedContent = (
    <div className="px-4 pb-3 space-y-3 border-t border-slate-100 pt-3">
      {reco.why_they_rank.length > 0 && (
        <div>
          <p className="text-xs font-medium text-red-600 mb-1">Why they rank</p>
          <ul className="space-y-1">
            {reco.why_they_rank.map((r, i) => (
              <li key={i} className="text-xs text-slate-600 flex items-start gap-1.5">
                <AlertCircle size={11} className="text-red-400 shrink-0 mt-0.5" />{r}
              </li>
            ))}
          </ul>
        </div>
      )}
      {reco.why_we_are_low.length > 0 && (
        <div>
          <p className="text-xs font-medium text-amber-600 mb-1">Why you're not cited</p>
          <ul className="space-y-1">
            {reco.why_we_are_low.map((r, i) => (
              <li key={i} className="text-xs text-slate-600 flex items-start gap-1.5">
                <AlertTriangle size={11} className="text-amber-400 shrink-0 mt-0.5" />{r}
              </li>
            ))}
          </ul>
        </div>
      )}
      {reco.sentiment_summary && (
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">Sentiment</p>
          <p className="text-xs text-slate-600">{reco.sentiment_summary}</p>
        </div>
      )}
      {reco.competitors_found.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {reco.competitors_found.map(c => (
            <span key={c} className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{c}</span>
          ))}
        </div>
      )}
    </div>
  );

  if (isPrinting) {
    return (
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="w-full flex items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm text-slate-700">{reco.prompt_text || reco.prompt_id}</span>
          </div>
          {reco.top_competitor && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0 ml-2">{reco.top_competitor}</span>
          )}
        </div>
        {expandedContent}
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {open ? <ChevronDown size={13} className="text-slate-400 shrink-0" /> : <ChevronRight size={13} className="text-slate-400 shrink-0" />}
          <span className="text-sm text-slate-700 truncate">{reco.prompt_text || reco.prompt_id}</span>
        </div>
        {reco.top_competitor && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0 ml-2">{reco.top_competitor}</span>
        )}
      </button>
      {expanded && expandedContent}
    </div>
  );
}

export default function InsightsTab({ report, isPrinting }: Props) {
  const { why_competitors_rank, why_we_are_low, keywords, competitors_found, per_prompt } = report;

  return (
    <div className="space-y-6">

      {/* Why They Rank */}
      <section>
        <h3 className="text-sm font-semibold text-red-600 mb-2 flex items-center gap-1.5">
          <AlertCircle size={14} /> Why Competitors Are Ranked Top
        </h3>
        {why_competitors_rank.length === 0 ? (
          <p className="text-sm text-slate-400">No data yet</p>
        ) : (
          <div className="bg-red-50 border border-red-100 rounded-lg px-4 py-3 space-y-2">
            {why_competitors_rank.map((r, i) => (
              <p key={i} className="text-sm text-red-800 flex items-start gap-2">
                <AlertCircle size={13} className="text-red-400 shrink-0 mt-0.5" />{r}
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Why You're Not Cited */}
      <section>
        <h3 className="text-sm font-semibold text-amber-600 mb-2 flex items-center gap-1.5">
          <AlertTriangle size={14} /> Why You're Not Being Cited
        </h3>
        {why_we_are_low.length === 0 ? (
          <p className="text-sm text-slate-400">No data yet</p>
        ) : (
          <div className="bg-amber-50 border border-amber-100 rounded-lg px-4 py-3 space-y-2">
            {why_we_are_low.map((r, i) => (
              <p key={i} className="text-sm text-amber-800 flex items-start gap-2">
                <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />{r}
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Keywords */}
      {keywords.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-blue-700 mb-2">Keywords to Target</h3>
          <div className="flex flex-wrap gap-2">
            {keywords.map((k, i) => (
              <span key={i} className="text-xs px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">{k}</span>
            ))}
          </div>
        </section>
      )}

      {/* Competitors Found */}
      {competitors_found.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-slate-700 mb-2">Competitors Found</h3>
          <div className="flex flex-wrap gap-2">
            {competitors_found.map(c => (
              <span key={c} className="text-xs px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">{c}</span>
            ))}
          </div>
        </section>
      )}

      {/* Sources */}
      {report.sources.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
            <Globe size={14} /> Sources Found
          </h3>
          <div className="space-y-1.5">
            {report.sources.map(s => (
              <div key={s.url} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 bg-white text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe size={11} className="text-slate-400 shrink-0" />
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline truncate">{s.domain}</a>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-3">
                  {s.domain_authority_score !== null && (
                    <span className="text-slate-400">DA {s.domain_authority_score}</span>
                  )}
                  <span className={cn('px-2 py-0.5 rounded-full', s.has_faq_schema ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                    {s.has_faq_schema ? 'FAQ ✓' : 'No FAQ'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Per-Prompt Breakdown */}
      {per_prompt.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-slate-700 mb-2">Per-Prompt Breakdown</h3>
          <div className="space-y-2">
            {per_prompt.map(reco => (
              <PromptRow key={reco.prompt_id} reco={reco} isPrinting={isPrinting} />
            ))}
          </div>
        </section>
      )}

    </div>
  );
}
