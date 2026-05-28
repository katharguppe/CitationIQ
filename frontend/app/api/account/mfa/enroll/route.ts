import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function POST() {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: 'Cannot reach API' }, { status: 502 });
  }

  if (!res.ok) return NextResponse.json({ error: 'Enroll failed' }, { status: res.status });
  return NextResponse.json(await res.json());
}
