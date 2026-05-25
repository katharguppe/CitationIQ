'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ImpersonationBanner() {
  const [impersonating, setImpersonating] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const hasToken = document.cookie.includes('aeo_impersonate_token=');
    setImpersonating(hasToken);
  }, []);

  if (!impersonating) return null;

  function exit() {
    document.cookie = 'aeo_impersonate_token=; path=/; max-age=0';
    router.push('/admin/controls');
  }

  return (
    <div className="bg-amber-500 text-white text-sm px-4 py-2 flex items-center justify-between">
      <span>Viewing as tenant — read only</span>
      <button onClick={exit} className="underline hover:no-underline">
        Exit impersonation
      </button>
    </div>
  );
}
