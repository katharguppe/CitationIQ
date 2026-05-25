import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import type { TenantDetail } from '@/lib/admin-types';

export default async function TenantDetailPage({ params }: { params: { tenantId: string } }) {
  const token = cookies().get('aeo_access_token')!.value;
  const tenant = await apiFetch<TenantDetail>(`/admin/tenants/${params.tenantId}`, token);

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
