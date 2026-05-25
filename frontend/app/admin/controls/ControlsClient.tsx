'use client';
import { useState } from 'react';
import { toast } from 'sonner';

async function adminPost(path: string, body: Record<string, unknown>) {
  const res = await fetch('/api/admin/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, body }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function ActionForm({ title, fields, action }: {
  title: string;
  fields: { name: string; label: string; type: string }[];
  action: (vals: Record<string, string>) => Promise<void>;
}) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  return (
    <div className="bg-white rounded shadow p-4">
      <h3 className="font-medium text-sm mb-3">{title}</h3>
      {fields.map((f) => (
        <input key={f.name} type={f.type} placeholder={f.label}
          className="border rounded px-3 py-1.5 text-sm w-full mb-2"
          value={vals[f.name] ?? ''} onChange={(e) => setVals((p) => ({ ...p, [f.name]: e.target.value }))} />
      ))}
      <button disabled={loading} onClick={async () => {
        setLoading(true);
        try { await action(vals); toast.success(`${title} — done`); }
        catch (e) { toast.error(String(e)); }
        finally { setLoading(false); }
      }} className="bg-slate-800 text-white text-sm px-4 py-1.5 rounded hover:bg-slate-700 disabled:opacity-50">
        {loading ? 'Running...' : 'Execute'}
      </button>
    </div>
  );
}

export default function ControlsClient() {
  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Manual Controls &amp; Billing Overrides</h1>
      <div className="grid grid-cols-2 gap-4">
        <ActionForm title="Trigger Prompt Run" fields={[{ name: 'clientId', label: 'Client ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/run', { clientId: v.clientId })} />
        <ActionForm title="Force Weekly Brief" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/weekly-brief', { tenantId: v.tenantId })} />
        <ActionForm title="Regenerate Report" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/report', { tenantId: v.tenantId })} />
        <ActionForm title="Flush Cache" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/flush-cache', { tenantId: v.tenantId })} />
        <ActionForm title="Extend Trial" fields={[
          { name: 'tenantId', label: 'Tenant ID', type: 'text' },
          { name: 'days', label: 'Days', type: 'number' },
        ]} action={(v) => adminPost('/admin/billing/extend-trial', { tenantId: v.tenantId, days: Number(v.days) })} />
        <ActionForm title="Apply Discount" fields={[
          { name: 'tenantId', label: 'Tenant ID', type: 'text' },
          { name: 'percent', label: 'Percent (0-100)', type: 'number' },
        ]} action={(v) => adminPost('/admin/billing/apply-discount', { tenantId: v.tenantId, percent: Number(v.percent) })} />
        <ActionForm title="Force Plan Change" fields={[
          { name: 'tenantId', label: 'Tenant ID', type: 'text' },
          { name: 'plan', label: 'Plan (starter/growth/enterprise)', type: 'text' },
        ]} action={(v) => adminPost('/admin/billing/force-plan', { tenantId: v.tenantId, plan: v.plan })} />
        <ActionForm title="Impersonate Tenant" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={async (v) => {
            const res = await fetch(`/api/admin/impersonate/${v.tenantId}`, { method: 'POST' });
            if (!res.ok) throw new Error(await res.text());
            const { token } = await res.json() as { token: string };
            document.cookie = `aeo_impersonate_token=${token}; path=/`;
            window.location.href = '/dashboard';
          }} />
      </div>
    </div>
  );
}
