import { requireUser } from '@/lib/supabase';
import type { Role, Team } from '@/lib/types';
import { ActionForm } from '../action-form';
import { acceptInvitation, createTeam } from '../actions';
import { Header } from '../header';

export default async function Teams() {
  const { supabase, user } = await requireUser();
  const [teams, invitations] = await Promise.all([
    supabase.from('teams').select('id, name').order('name').returns<Team[]>(),
    supabase.rpc('my_invitations').returns<{ id: string; team_name: string; role: Role }[]>(),
  ]);
  if (teams.error) throw teams.error;
  if (invitations.error) throw invitations.error;
  const invited = invitations.data as { id: string; team_name: string; role: Role }[];

  return (
    <>
      <Header email={user.email} />
      <main className="inside">
        <h1>Your teams</h1>
        {invited.map((invitation) => (
          <section key={invitation.id} className="notice row spread">
            <span>
              <strong>{invitation.team_name}</strong> invited you to join as {invitation.role}.
            </span>
            <ActionForm action={acceptInvitation} label="Join team" hidden={{ id: invitation.id }} />
          </section>
        ))}
        {teams.data.length === 0 && <p className="empty">You are not in a team yet. Create one to begin.</p>}
        <ul className="teams">
          {teams.data.map((team) => (
            <li key={team.id}><a href={`/teams/${team.id}`}>{team.name}</a></li>
          ))}
        </ul>
        <h2>Create a team</h2>
        <ActionForm action={createTeam} label="Create team">
          <input name="name" aria-label="Team name" placeholder="Team name" maxLength={80} required />
        </ActionForm>
      </main>
    </>
  );
}
