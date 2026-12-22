import Link from 'next/link';
import { ActionForm } from '../action-form';
import { signIn, signUp } from '../actions';

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string }>;
}) {
  const { mode, error } = await searchParams;
  const creating = mode === 'sign-up';
  return (
    <div className="entry">
      <aside>
        <Link href="/" className="brand">SaaS starter</Link>
        <p>What your team adds, only your team sees.</p>
      </aside>
      <main>
      <h1>{creating ? 'Create your account' : 'Sign in'}</h1>
      {error && <p role="alert" className="error">That link has expired. Sign in, or create your account again.</p>}
      <ActionForm
        key={mode}
        action={creating ? signUp : signIn}
        label={creating ? 'Create account' : 'Sign in'}
        className="stack"
      >
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            minLength={10}
            required
          />
        </label>
      </ActionForm>
      <p>
        {creating ? (
          <a href="/login">I already have an account</a>
        ) : (
          <a href="/login?mode=sign-up">Create an account</a>
        )}
      </p>
      </main>
    </div>
  );
}
