import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase';
import type { Invitation, Member, Project, Role, Team } from '@/lib/types';
import { ActionForm } from '../../action-form';
import { addProject, changeRole, invite, removeMember, removeRow } from '../../actions';
import { Header } from '../../header';

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: teamId } = await params;
  if (!z.uuid().safeParse(teamId).success) notFound();
  const { supabase, user } = await requireUser();

  const { data: team, error } = await supabase
    .from('teams').select('id, name').eq('id', teamId).maybeSingle<Team>();
  if (error) throw error;
  // Someone else's team looks the same as one that does not exist
  if (!team) notFound();

  const [members, projects, invitations] = await Promise.all([
    supabase.from('memberships').select('user_id, email, role').eq('team_id', teamId).order('email').returns<Member[]>(),
    supabase.from('projects').select('id, name, created_by').eq('team_id', teamId).order('created_at').returns<Project[]>(),
    supabase.from('invitations').select('id, email, role').eq('team_id', teamId).order('email').returns<Invitation[]>(),
  ]);
  for (const result of [members, projects, invitations]) if (result.error) throw result.error;

  const myRole = members.data!.find((member) => member.user_id === user.id)?.role;
  const canManage = myRole === 'owner' || myRole === 'admin';
  const roles: Role[] = myRole === 'owner' ? ['owner', 'admin', 'member'] : ['admin', 'member'];

  return (
    <>
      <Header email={user.email} />
      <main className="inside">
        <p className="back"><a href="/teams">All teams</a></p>
        <h1>{team.name}</h1>

        <h2>Projects</h2>
        {projects.data!.length === 0 && <p className="empty">No projects yet. Add the first one below.</p>}
        <ul className="list">
          {projects.data!.map((project) => (
            <li key={project.id} className="row spread">
              {project.name}
              {(canManage || project.created_by === user.id) && (
                <ActionForm action={removeRow} label="Delete" quiet
                  hidden={{ teamId, id: project.id, table: 'projects' }} />
              )}
            </li>
          ))}
        </ul>
        <ActionForm action={addProject} label="Add project" hidden={{ teamId }}>
          <input name="name" aria-label="Project name" placeholder="Project name" maxLength={80} required />
        </ActionForm>

        <h2>People</h2>
        <ul className="list">
          {members.data!.map((member) => {
            const editable = canManage && (myRole === 'owner' || member.role !== 'owner');
            const isMe = member.user_id === user.id;
            return (
              <li key={member.user_id} className="row spread">
                <span>{member.email}{isMe && ' (you)'}</span>
                <span className="row">
                  {editable ? (
                    <ActionForm action={changeRole} label="Save" quiet hidden={{ teamId, userId: member.user_id }}>
                      <select key={member.role} name="role" defaultValue={member.role} aria-label={`Role for ${member.email}`}>
                        {roles.map((role) => <option key={role}>{role}</option>)}
                      </select>
                    </ActionForm>
                  ) : (
                    <span className="muted">{member.role}</span>
                  )}
                  {(editable || isMe) && (
                    <ActionForm action={removeMember} label={isMe ? 'Leave' : 'Remove'} quiet
                      hidden={{ teamId, userId: member.user_id }} />
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        {canManage && (
          <>
            <h2>Invite someone</h2>
            <ActionForm action={invite} label="Invite" hidden={{ teamId }}>
              <input name="email" type="email" aria-label="Email" placeholder="name@example.com" required />
              <select name="role" aria-label="Role" defaultValue="member">
                <option>member</option>
                <option>admin</option>
              </select>
            </ActionForm>
            <ul className="list">
              {invitations.data!.map((invitation) => (
                <li key={invitation.id} className="row spread">
                  <span>{invitation.email} <span className="muted">invited as {invitation.role}</span></span>
                  <ActionForm action={removeRow} label="Cancel" quiet
                    hidden={{ teamId, id: invitation.id, table: 'invitations' }} />
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}
