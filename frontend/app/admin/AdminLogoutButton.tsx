'use client';

import { useRouter } from 'next/navigation';

export default function AdminLogoutButton() {
  const router = useRouter();

  async function logout() {
    await fetch('/api/auth', { method: 'DELETE' });
    router.push('/login');
  }

  return (
    <button
      onClick={logout}
      className="ml-auto text-sm text-slate-400 hover:text-white transition-colors"
    >
      Sign out
    </button>
  );
}
