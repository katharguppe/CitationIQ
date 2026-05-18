'use client';

import { useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function RunAgentButton({ clientId }: { clientId: string }) {
  const [running, setRunning] = useState(false);
  const router = useRouter();

  async function handleRun() {
    setRunning(true);
    try {
      const r = await fetch(`/api/prompt-engine/${clientId}/run-agent`, { method: 'POST' });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        window.alert(body.error ?? 'Failed to start agent run. Please try again.');
        return;
      }
      const data = await r.json();
      window.alert(`Agent run started! ${data.enqueued} prompts enqueued. Refresh the page in a minute to see the report.`);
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
        <Play size={15} />
      )}
      {running ? 'Starting…' : 'Run Agent'}
    </button>
  );
}
