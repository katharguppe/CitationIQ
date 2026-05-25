import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import AdminLogoutButton from './AdminLogoutButton';

interface MeResponse { userId: string; tenantId: string; role: string }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) redirect('/login');

  try {
    const me = await apiFetch<MeResponse>('/auth/me', token);
    if (me.role !== 'super_admin') redirect('/dashboard');
  } catch {
    redirect('/login');
  }

  const navItems = [
    { href: '/admin', label: 'Tenants' },
    { href: '/admin/health', label: 'Health' },
    { href: '/admin/cost', label: 'Cost' },
    { href: '/admin/controls', label: 'Controls' },
    { href: '/admin/verticals', label: 'Verticals' },
    { href: '/admin/prompts', label: 'Prompts' },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="bg-slate-900 text-white px-6 py-3 flex gap-6 items-center">
        <span className="font-semibold text-sm mr-4">Super Admin</span>
        {navItems.map((item) => (
          <Link key={item.href} href={item.href} className="text-sm text-slate-300 hover:text-white">
            {item.label}
          </Link>
        ))}
        <AdminLogoutButton />
      </nav>
      <main className="p-6">{children}</main>
    </div>
  );
}
