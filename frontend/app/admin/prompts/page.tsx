import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import PromptsClient from './PromptsClient';

interface Prompt { id: string; text: string; intent_type: string; buyer_stage: string; category: string; priority: number; is_active: boolean }

export default async function PromptsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const prompts = await apiFetch<Prompt[]>('/admin/prompts', token);
  return <PromptsClient initial={prompts} />;
}
