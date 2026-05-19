'use client';

import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function RunAgentButton({ clientId }: { clientId: string }) {
  const [running, setRunning] = useState(false);
  const router = useRouter();

  async function handleRun() {
    setRunning(true);
    try {
      const r = await fetch(`/api/agent-reco/${clientId}/run`, { method: 'POST' });
      if (!r.ok) {
        const body = await r.json().catch(() => ({})) as { error?: string };
        window.alert(body.error ?? 'Failed to run analysis. Make sure you have run prompts first.');
        return;
      }
      router.refresh();
    } finally {
      setRunning(false);
    }
  }

  return (
    <button
      onClick={handleRun}
      disabled={running}
      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
    >
      {running ? (
        <Loader2 size={15} className="animate-spin" />
      ) : (
        <Sparkles size={15} />
      )}
      {running ? 'Analysing…' : 'Run Agent'}
    </button>
  );
}
