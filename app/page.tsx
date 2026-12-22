import Link from 'next/link';

const attempts = [
  ['Read another team’s projects', 'No rows come back'],
  ['Add yourself to a team as owner', 'Refused'],
  ['Promote yourself from member to admin', 'Nothing changes'],
  ['Move a project into a different team', 'Refused'],
  ['Accept an invitation meant for someone else', 'Refused'],
  ['Remove the last owner of a team', 'Refused'],
];

export default function Home() {
  return (
    <main>
      <h1>One customer can never see another customer’s data</h1>
      <p>
        This is a working app with teams, roles and invitations, built with Next.js and Supabase. The
        rules live in the database, so a mistake in the app code cannot get around them.
      </p>
      <p className="row">
        <Link className="button" href="/login?mode=sign-up">Create an account and try it</Link>
        <a href="https://github.com/iamasadabbas/saas-starter">Read the code</a>
      </p>

      <h2>What happens when someone tries to break in</h2>
      <table>
        <thead>
          <tr><th scope="col">Attempt</th><th scope="col">What the database does</th></tr>
        </thead>
        <tbody>
          {attempts.map(([attempt, result]) => (
            <tr key={attempt}><td>{attempt}</td><td>{result}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        Each of these is an <a href="https://github.com/iamasadabbas/saas-starter/blob/main/test/rls.test.mjs">automated test</a> that
        runs on every change.
      </p>

      <h2>Have an app that needs this?</h2>
      <p>
        I check apps built with Lovable, Cursor and Bolt before real users arrive.{' '}
        <a href="https://github.com/iamasadabbas">See my work and contact details</a>.
      </p>
    </main>
  );
}
