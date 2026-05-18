import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { UserTodo } from '@/lib/types';
import TodosClient from './TodosClient';

export default async function TodosPage({ params }: { params: { clientId: string } }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) redirect('/login');

  let initial: UserTodo[] = [];
  try {
    initial = await apiFetch<UserTodo[]>(
      `/agent-actor/todos?clientId=${params.clientId}`,
      token,
    );
  } catch {
    // SWR will retry on the client
  }

  // Filter out completed todos on initial load
  const pending = initial.filter(t => !t.is_done);

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900">Action Items</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manual actions recommended by the agent for your brand
        </p>
      </div>
      <TodosClient clientId={params.clientId} initial={pending} />
    </div>
  );
}
