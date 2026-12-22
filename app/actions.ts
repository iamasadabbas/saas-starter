'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient, requireUser } from '@/lib/supabase';
import type { FormState } from '@/lib/types';

// These checks give people a clear message. The database enforces the real rules, so a
// request that skips this file still cannot do more than its user is allowed to.

const credentials = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(10, 'Use at least 10 characters for the password'),
});
const uuid = z.uuid();
const name = z.string().trim().min(1, 'Enter a name').max(80, 'Use 80 characters or fewer');

/** Turn a database error into something a person can act on, and log the details. */
function explain(error: { code?: string; message: string }): FormState {
  if (error.code === '42501') return { error: 'You do not have permission to do that.' };
  if (error.code === '23505') return { error: 'That person already has an invitation.' };
  if (error.code === '23514') return { error: 'A team needs at least one owner.' };
  console.error(error);
  return { error: 'Something went wrong. Please try again.' };
}
const invalid = (error: z.ZodError): FormState => ({ error: error.issues[0]?.message });

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const input = credentials.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return { error: 'That email and password do not match a confirmed account.' };
  redirect('/teams');
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const input = credentials.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(input.data);
  if (error) {
    console.error(error);
    return { error: 'We could not create that account. Please try again.' };
  }
  if (data.session) redirect('/teams');
  return { message: 'Check your email for a link to confirm your account. If it is not there in a minute, look in your spam folder.' };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function createTeam(_: FormState, form: FormData): Promise<FormState> {
  const input = name.safeParse(form.get('name'));
  if (!input.success) return invalid(input.error);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc('create_team', { team_name: input.data });
  if (error) return explain(error);
  redirect(`/teams/${data}`);
}

export async function acceptInvitation(_: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc('accept_invitation', {
    invitation_id: uuid.parse(form.get('id')),
  });
  if (error) return { error: 'This invitation has expired or was cancelled.' };
  redirect(`/teams/${data}`);
}

export async function addProject(_: FormState, form: FormData): Promise<FormState> {
  const input = name.safeParse(form.get('name'));
  if (!input.success) return invalid(input.error);
  const teamId = uuid.parse(form.get('teamId'));
  const { supabase } = await requireUser();
  const { error } = await supabase.from('projects').insert({ team_id: teamId, name: input.data });
  if (error) return explain(error);
  revalidatePath(`/teams/${teamId}`);
  return {};
}

export async function invite(_: FormState, form: FormData): Promise<FormState> {
  const input = z
    .object({
      teamId: uuid,
      email: z.email('Enter a valid email address').transform((email) => email.toLowerCase()),
      role: z.enum(['admin', 'member']),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { teamId, email, role } = input.data;
  const { supabase } = await requireUser();
  const { error } = await supabase.from('invitations').insert({ team_id: teamId, email, role });
  if (error) return explain(error);
  revalidatePath(`/teams/${teamId}`);
  return { message: `${email} will see the invitation after signing in.` };
}

// Row level security hides rows instead of raising an error when a change is not allowed,
// so these actions ask for the changed row back and treat an empty result as a refusal.
const refused: FormState = { error: 'You do not have permission to do that.' };

export async function changeRole(_: FormState, form: FormData): Promise<FormState> {
  const { teamId, userId, role } = z
    .object({ teamId: uuid, userId: uuid, role: z.enum(['owner', 'admin', 'member']) })
    .parse(Object.fromEntries(form));
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from('memberships')
    .update({ role })
    .match({ team_id: teamId, user_id: userId })
    .select('user_id');
  if (error) return explain(error);
  if (!data.length) return refused;
  revalidatePath(`/teams/${teamId}`);
  return {};
}

export async function removeMember(_: FormState, form: FormData): Promise<FormState> {
  const teamId = uuid.parse(form.get('teamId'));
  const userId = uuid.parse(form.get('userId'));
  const { supabase, user } = await requireUser();
  const { error, count } = await supabase
    .from('memberships')
    .delete({ count: 'exact' })
    .match({ team_id: teamId, user_id: userId });
  if (error) return explain(error);
  if (!count) return refused;
  if (userId === user.id) redirect('/teams');
  revalidatePath(`/teams/${teamId}`);
  return {};
}

export async function removeRow(_: FormState, form: FormData): Promise<FormState> {
  const { teamId, id, table } = z
    .object({ teamId: uuid, id: uuid, table: z.enum(['projects', 'invitations']) })
    .parse(Object.fromEntries(form));
  const { supabase } = await requireUser();
  const { error, count } = await supabase
    .from(table)
    .delete({ count: 'exact' })
    .match({ id, team_id: teamId });
  if (error) return explain(error);
  if (!count) return refused;
  revalidatePath(`/teams/${teamId}`);
  return {};
}
