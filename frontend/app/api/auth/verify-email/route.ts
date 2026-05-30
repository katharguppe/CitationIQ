import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  if (!token) return NextResponse.json({ message: 'Missing token' }, { status: 400 });

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/verify-email?token=${encodeURIComponent(token)}`);
  } catch {
    return NextResponse.json({ message: 'API unreachable' }, { status: 502 });
  }

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
