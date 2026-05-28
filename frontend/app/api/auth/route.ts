import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function POST(request: Request) {
  const body = await request.json() as { email: string; password: string };

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return NextResponse.json({ error: 'Cannot reach API' }, { status: 502 });
  }

  if (!res.ok) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }

  const data = await res.json() as { accessToken?: string; mfaRequired?: boolean; mfaSession?: string };

  if (data.mfaRequired) {
    return NextResponse.json({ mfaRequired: true, mfaSession: data.mfaSession });
  }

  const accessToken = data.accessToken!;

  // Decode role from JWT payload (no verification needed — server-side trust)
  const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64').toString()) as { role?: string };
  const role = payload.role ?? 'tenant_admin';

  const response = NextResponse.json({ ok: true, role });
  response.cookies.set('aeo_access_token', accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 86400,
    path: '/',
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete('aeo_access_token');
  return response;
}
