'use client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { CostReport } from '@/lib/admin-types';

const ENGINE_COLORS: Record<string, string> = {
  chatgpt: '#10b981', claude: '#6366f1', cerebras: '#f59e0b',
  perplexity: '#ec4899', gemini: '#3b82f6', grok: '#8b5cf6',
};

export default function CostCharts({ report }: { report: CostReport }) {
  const engineByDate: Record<string, Record<string, number>> = {};
  for (const row of report.by_engine) {
    engineByDate[row.date] ??= {};
    engineByDate[row.date][row.engine] = (engineByDate[row.date][row.engine] ?? 0) + row.cost_usd;
  }
  const engineData = Object.entries(engineByDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, engines]) => ({ date, ...engines }));
  const engines = Array.from(new Set(report.by_engine.map((r) => r.engine)));

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Cost Monitor</h1>
      <section className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-4 text-sm">Cost by Engine (30 days)</h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={engineData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v as number).toFixed(2)}`} />
            <Tooltip formatter={(v) => `$${(v as number).toFixed(4)}`} />
            <Legend />
            {engines.map((engine) => (
              <Line key={engine} type="monotone" dataKey={engine} stroke={ENGINE_COLORS[engine] ?? '#94a3b8'} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </section>
      <section className="bg-white rounded shadow p-4">
        <h2 className="font-medium mb-4 text-sm">Margin Analysis by Tenant</h2>
        <table className="w-full text-sm border-collapse">
          <thead className="bg-slate-100">
            <tr>
              {['Tenant', 'MRR', 'Cost (30d)', 'Margin'].map((h) => (
                <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.by_tenant.map((row) => (
              <tr key={row.tenant_id} className="border-t">
                <td className="px-4 py-2">{row.tenant_name}</td>
                <td className="px-4 py-2">${row.mrr_usd.toFixed(0)}</td>
                <td className="px-4 py-2">${row.cost_usd.toFixed(4)}</td>
                <td className={`px-4 py-2 font-medium ${row.margin_usd < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  ${row.margin_usd.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
