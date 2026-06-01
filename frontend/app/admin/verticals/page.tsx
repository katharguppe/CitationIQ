import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import VerticalsClient from './VerticalsClient';

interface Vertical { id: string; name: string; slug: string; is_active: boolean }

export default async function VerticalsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const verticals = await apiFetch<Vertical[]>('/admin/verticals', token);
  return <VerticalsClient initial={verticals} />;
}
