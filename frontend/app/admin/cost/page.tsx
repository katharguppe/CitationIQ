import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import type { CostReport } from '@/lib/admin-types';
import CostCharts from './CostCharts';

export default async function CostPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const report = await apiFetch<CostReport>('/admin/cost', token);
  return <CostCharts report={report} />;
}
