import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase';

/** Where the link in the sign-up email lands. */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const base = process.env.SITE_URL ?? request.nextUrl.origin;
  if (tokenHash) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: 'email', token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL('/teams', base));
  }
  return NextResponse.redirect(new URL('/login?error=link', base));
}
