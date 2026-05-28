import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function POST(request: Request) {
  const body = await request.json() as { mfaSession: string; token: string };

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return NextResponse.json({ error: 'Cannot reach API' }, { status: 502 });
  }

  if (!res.ok) {
    return NextResponse.json({ error: 'Invalid code' }, { status: 401 });
  }

  const { accessToken } = await res.json() as { accessToken: string };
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
