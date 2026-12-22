import Link from 'next/link';
import { Wall } from './wall';

const repo = 'https://github.com/iamasadabbas/saas-starter';

const policy = `create policy "admins change roles below owner"
  on public.memberships for update to authenticated
  using (
    private.my_role(team_id) = 'owner'
    or (private.my_role(team_id) = 'admin' and role <> 'owner')
  )
  with check (
    private.my_role(team_id) = 'owner'
    or (private.my_role(team_id) = 'admin' and role <> 'owner')
  );`;

export default function Home() {
  return (
    <>
      <header className="site">
        <Link href="/" className="brand">SaaS starter</Link>
        <nav>
          <a href={repo}>Code</a>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>

      <main className="landing">
        <section className="hero">
          <h1>Your customers share one database. They should never notice.</h1>
          <div>
            <p>
              A working Next.js and Supabase app where the database keeps every team’s data on its own
              side of the wall, even when the app code gets it wrong.
            </p>
            <Link className="button" href="/login?mode=sign-up">Create an account</Link>
          </div>
        </section>

        <Wall />
        <p className="caption">
          This picture follows the same rules as the real app. The proof is in{' '}
          <a href={`${repo}/blob/main/test/rls.test.mjs`}>19 tests</a> that try to break in on every change.
        </p>

        <section className="explain">
          <div>
            <h2>The rule sits next to the data</h2>
            <p>
              Many apps hide a button and call it security. Here Postgres checks each row before and
              after a change, so an admin cannot demote an owner or promote themselves to one. It does
              not matter which screen, script or bug sent the request.
            </p>
            <p><a href={`${repo}/blob/main/supabase/migrations/20261222000000_teams.sql`}>Read all the rules</a></p>
          </div>
          <pre tabIndex={0} aria-label="One of the database rules"><code>{policy}</code></pre>
        </section>

        <section className="offer">
          <h2>Built your app with Lovable, Cursor or Bolt?</h2>
          <p>I check who can see and change what before your real users arrive, and fix what I find.</p>
          <a className="button" href="https://github.com/iamasadabbas">See my work and contact me</a>
        </section>
      </main>
    </>
  );
}
