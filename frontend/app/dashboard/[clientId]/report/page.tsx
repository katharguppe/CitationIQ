import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { AgentReport } from '@/lib/types';
import ReportClient from './ReportClient';
import RunAgentButton from './RunAgentButton';
import GeneratePromptsButton from './GeneratePromptsButton';

export default async function ReportPage({ params }: { params: { clientId: string } }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) redirect('/login');

  let report: AgentReport | null = null;
  try {
    report = await apiFetch<AgentReport>(
      `/agent-report/clients/${params.clientId}`,
      token,
    );
  } catch {
    // no iterations yet or error — show empty state
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Recommendations</h1>
          <p className="text-sm text-slate-500 mt-1">
            Competitive analysis from your latest agent run — insights, actions, and what to do next
          </p>
        </div>
        <div className="flex items-center gap-2">
          <GeneratePromptsButton clientId={params.clientId} />
          <RunAgentButton clientId={params.clientId} />
        </div>
      </div>

      {report === null ? (
        <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-2">
          <p className="text-sm">No agent runs yet — click &ldquo;Run Agent&rdquo; to generate recommendations</p>
        </div>
      ) : (
        <ReportClient report={report} clientId={params.clientId} />
      )}
    </div>
  );
}
