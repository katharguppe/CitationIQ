import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';

interface Vertical { id: string; name: string; slug: string; is_active: boolean }

export default async function VerticalsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const verticals = await apiFetch<Vertical[]>('/admin/verticals', token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Verticals ({verticals.length})</h1>
      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            {['Name', 'Slug', 'Status'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {verticals.map((v) => (
            <tr key={v.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2">{v.name}</td>
              <td className="px-4 py-2 font-mono text-xs">{v.slug}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${v.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                  {v.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
