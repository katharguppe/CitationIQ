import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { PromptAnalysis } from '@/lib/types';
import PromptsClient from './PromptsClient';

interface ClientInfo { id: string; brand_name: string; city: string; aliases: unknown }

export default async function PromptsPage({ params }: { params: { clientId: string } }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) redirect('/login');

  let initial: PromptAnalysis[] | null = null;
  let clientInfo: ClientInfo | null = null;
  try {
    initial = await apiFetch<PromptAnalysis[]>(`/analytics/${params.clientId}/prompts`, token);
  } catch {
    // render with null; client will retry via SWR
  }
  try {
    clientInfo = await apiFetch<ClientInfo>(`/clients/${params.clientId}`, token);
  } catch {
    // fall back to no substitution
  }

  const brand = clientInfo?.brand_name ?? '';
  const city = clientInfo?.city ?? '';
  const aliases = Array.isArray(clientInfo?.aliases) ? clientInfo.aliases as string[] : [];
  const model = aliases[0] ?? brand;

  return <PromptsClient clientId={params.clientId} initial={initial} brand={brand} city={city} model={model} />;
}
