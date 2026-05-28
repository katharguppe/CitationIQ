'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import type { TenantDetail } from '@/lib/admin-types';

export default function TenantDetailPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/admin/tenants/${tenantId}`)
      .then(r => r.json())
      .then((data: TenantDetail) => {
        setTenant(data);
        setMfaRequired(data.mfa_required);
      });
  }, [tenantId]);

  async function handleMfaToggle(value: boolean) {
    setSaving(true);
    setMfaRequired(value);
    await fetch(`/api/admin/tenants/${tenantId}/mfa-required`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mfa_required: value }),
    });
    setSaving(false);
  }

  if (!tenant) return <div className="p-6 text-sm text-slate-400">Loading…</div>;

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">{tenant.name}</h1>
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Plan', value: tenant.plan_tier },
          { label: 'Clients', value: tenant.client_count },
          { label: 'Runs Today', value: tenant.runs_today },
          { label: 'Cost Today', value: `$${tenant.cost_today_usd.toFixed(4)}` },
          { label: 'MRR', value: `$${tenant.mrr_usd.toFixed(0)}` },
          { label: 'Last Active', value: tenant.last_active ? new Date(tenant.last_active).toLocaleString() : 'Never' },
          { label: 'Trial Ends', value: tenant.trial_ends_at ? new Date(tenant.trial_ends_at).toLocaleDateString() : 'N/A' },
          { label: 'Status', value: tenant.health_status },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded shadow p-4">
            <div className="text-xs text-slate-500">{stat.label}</div>
            <div className="font-semibold mt-1 capitalize">{stat.value}</div>
          </div>
        ))}
      </div>

      {/* MFA Enforcement */}
      <div className="bg-white rounded shadow p-4 mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-slate-800">Require MFA for all users</p>
          <p className="text-xs text-slate-500 mt-0.5">
            When enabled, users who have not set up MFA will be blocked from logging in.
          </p>
        </div>
        <button
          onClick={() => handleMfaToggle(!mfaRequired)}
          disabled={saving}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
            mfaRequired ? 'bg-blue-600' : 'bg-slate-200'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              mfaRequired ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <h2 className="font-medium mb-2">Clients</h2>
      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            <th className="text-left px-4 py-2">Brand Name</th>
            <th className="text-left px-4 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {tenant.clients.map((c) => (
            <tr key={c.id} className="border-t">
              <td className="px-4 py-2">{c.brand_name}</td>
              <td className="px-4 py-2">{c.is_active ? 'Active' : 'Inactive'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
