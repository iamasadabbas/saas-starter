import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseKey, supabaseUrl } from './env';

/** A client that acts as the signed-in user, so every query goes through row level security. */
export async function createClient() {
  const store = await cookies();
  return createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll(all) {
        try {
          all.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages cannot set cookies. proxy.ts refreshes the session for them.
        }
      },
    },
  });
}

/** The signed-in user, checked with Supabase rather than read from the cookie alone. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/login');
  return { supabase, user: data.user };
}
