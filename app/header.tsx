import { signOut } from './actions';

export function Header({ email }: { email?: string }) {
  return (
    <header className="app">
      <a href="/teams" className="brand">SaaS starter</a>
      <form action={signOut} className="row">
        <span className="muted">{email}</span>
        <button className="quiet">Sign out</button>
      </form>
    </header>
  );
}
