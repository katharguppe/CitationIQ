'use client';

import { useState } from 'react';
import { Loader2, Wand2 } from 'lucide-react';

export default function GeneratePromptsButton({ clientId }: { clientId: string }) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    try {
      const r = await fetch(`/api/prompt-engine/${clientId}/generate-prompts`, { method: 'POST' });
      const body = await r.json();
      if (!r.ok) {
        window.alert(body.error ?? 'Failed to generate prompts.');
        return;
      }
      if (body.skipped) {
        window.alert('Prompts already generated for this client.');
      } else {
        window.alert(`${body.generated} agent prompts generated! Now click "Run Prompts" on the Prompts page.`);
      }
      setDone(true);
    } finally {
      setLoading(false);
    }
  }

  if (done) return null;

  return (
    <button
      onClick={handleGenerate}
      disabled={loading}
      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60 transition-colors"
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}
      {loading ? 'Generating…' : 'Generate Prompts'}
    </button>
  );
}
