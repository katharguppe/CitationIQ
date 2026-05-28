export interface TenantRow {
  id: string; name: string; plan_tier: string; billing_suspended: boolean;
  trial_ends_at: string | null; client_count: number; runs_today: number;
  cost_today_usd: number; mrr_usd: number; health_status: 'healthy' | 'warning' | 'suspended';
}
export interface TenantDetail extends TenantRow {
  mfa_required: boolean;
  clients: { id: string; brand_name: string; is_active: boolean }[];
  last_active: string | null;
}
export interface QueueHealth {
  name: string; waiting: number; active: number; delayed: number; failed: number;
  dlq: { id: string; name: string; failedReason: string }[];
}
export interface SystemHealth {
  queues: QueueHealth[];
  redis: { used_memory_human: string; used_memory_peak_human: string };
  db_pool: { active: number; idle: number; waiting: number };
  api_key_errors: { engine: string; error_count: number }[];
}
export interface CostRow { date: string; engine: string; cost_usd: number }
export interface TenantCostRow {
  tenant_id: string; tenant_name: string; date: string;
  cost_usd: number; mrr_usd: number; margin_usd: number;
}
export interface CostReport { by_engine: CostRow[]; by_tenant: TenantCostRow[] }
