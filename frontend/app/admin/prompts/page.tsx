import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';

interface Prompt { id: string; text: string; intent_type: string; is_active: boolean; priority: number }

export default async function PromptsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const prompts = await apiFetch<Prompt[]>('/admin/prompts', token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Platform Prompts ({prompts.length})</h1>
      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            {['Text', 'Intent', 'Priority', 'Status'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {prompts.map((p) => (
            <tr key={p.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2 max-w-md truncate" title={p.text}>{p.text}</td>
              <td className="px-4 py-2 capitalize text-xs">{p.intent_type.replace(/_/g, ' ')}</td>
              <td className="px-4 py-2">{p.priority}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${p.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                  {p.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
