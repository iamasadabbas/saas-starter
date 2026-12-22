import { signOut } from './actions';

export function Header({ email }: { email?: string }) {
  return (
    <header>
      <a href="/teams"><strong>SaaS starter</strong></a>
      <form action={signOut} className="row">
        <span className="muted">{email}</span>
        <button className="quiet">Sign out</button>
      </form>
    </header>
  );
}
