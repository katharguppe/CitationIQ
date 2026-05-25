import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import type { TenantRow } from '@/lib/admin-types';

const HEALTH_BADGE: Record<string, string> = {
  healthy: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  suspended: 'bg-red-100 text-red-800',
};

export default async function AdminTenantsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const tenants = await apiFetch<TenantRow[]>('/admin/tenants', token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Tenants ({tenants.length})</h1>
      <table className="w-full text-sm border-collapse bg-white rounded shadow">
        <thead className="bg-slate-100">
          <tr>
            {['Tenant', 'Plan', 'MRR', 'Clients', 'Runs Today', 'Cost Today', 'Health'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tenants.map((t) => (
            <tr key={t.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2">
                <a href={`/admin/tenants/${t.id}`} className="text-blue-600 hover:underline">{t.name}</a>
              </td>
              <td className="px-4 py-2 capitalize">{t.plan_tier}</td>
              <td className="px-4 py-2">${t.mrr_usd.toFixed(0)}</td>
              <td className="px-4 py-2">{t.client_count}</td>
              <td className="px-4 py-2">{t.runs_today}</td>
              <td className="px-4 py-2">${t.cost_today_usd.toFixed(4)}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${HEALTH_BADGE[t.health_status]}`}>
                  {t.health_status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
