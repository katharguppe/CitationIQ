'use client';
import { useEffect, useState } from 'react';
import type { SystemHealth } from '@/lib/admin-types';

export default function HealthPage() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const fetchHealth = async () => {
    const res = await fetch('/api/admin/health');
    if (res.ok) {
      setHealth(await res.json());
      setLastRefresh(new Date());
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30_000);
    return () => clearInterval(interval);
  }, []);

  if (!health) return <div className="p-6 text-sm text-slate-500">Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">System Health</h1>
        {lastRefresh && <span className="text-xs text-slate-400">Last refreshed: {lastRefresh.toLocaleTimeString()}</span>}
      </div>
      <section className="mb-6">
        <h2 className="font-medium mb-2">Queues</h2>
        {health.queues.map((q) => (
          <div key={q.name} className="bg-white rounded shadow p-4 mb-2">
            <div className="font-medium text-sm mb-2">{q.name}</div>
            <div className="flex gap-6 text-sm">
              {([['Waiting', q.waiting], ['Active', q.active], ['Delayed', q.delayed], ['Failed', q.failed]] as [string, number][]).map(([label, val]) => (
                <div key={label}>
                  <span className="text-slate-500">{label}: </span>
                  <span className={val > 0 && label === 'Failed' ? 'text-red-600 font-semibold' : 'font-medium'}>{val}</span>
                </div>
              ))}
            </div>
            {q.dlq.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-red-600">DLQ ({q.dlq.length} jobs)</summary>
                <div className="mt-2 space-y-1">
                  {q.dlq.map((job) => (
                    <div key={job.id} className="bg-red-50 p-2 rounded">
                      <span className="font-medium">{job.name}</span>: {job.failedReason}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ))}
      </section>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2 text-sm">Redis Memory</h2>
          <div className="text-sm"><span className="text-slate-500">Used: </span>{health.redis.used_memory_human}</div>
          <div className="text-sm"><span className="text-slate-500">Peak: </span>{health.redis.used_memory_peak_human}</div>
        </div>
        <div className="bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2 text-sm">API Key Errors (24h)</h2>
          {health.api_key_errors.length === 0
            ? <div className="text-sm text-slate-400">No errors</div>
            : health.api_key_errors.map((e) => (
                <div key={e.engine} className="text-sm">
                  <span className="font-medium capitalize">{e.engine}</span>: {e.error_count} errors
                </div>
              ))
          }
        </div>
      </div>
    </div>
  );
}
