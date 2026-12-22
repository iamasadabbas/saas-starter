-- Teams, roles, invitations and projects, protected by row level security.
--
-- Rules this file enforces, whatever the app code does:
--   * You only see teams you belong to, and only their data.
--   * Members read and write projects. Admins also invite people and manage members.
--   * Only an owner can create, change or remove another owner.
--   * A team always keeps at least one owner.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.team_role as enum ('owner', 'admin', 'member');

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.memberships (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  role public.team_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%'),
  role public.team_role not null default 'member' check (role <> 'owner'),
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  unique (team_id, email)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index projects_team_id_idx on public.projects (team_id);

-- Helper used by the policies. SECURITY DEFINER lets it read memberships without
-- triggering the memberships policy again, which would recurse forever.
create function private.my_role(target_team uuid)
returns public.team_role
language sql stable security definer set search_path = ''
as $$
  select role from public.memberships
  where team_id = target_team and user_id = (select auth.uid())
$$;
revoke all on function private.my_role(uuid) from public;
grant execute on function private.my_role(uuid) to authenticated;

alter table public.teams enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.projects enable row level security;

create policy "members read their team" on public.teams
  for select to authenticated using (private.my_role(id) is not null);
create policy "admins rename their team" on public.teams
  for update to authenticated
  using (private.my_role(id) in ('owner', 'admin'))
  with check (private.my_role(id) in ('owner', 'admin'));
create policy "owners delete their team" on public.teams
  for delete to authenticated using (private.my_role(id) = 'owner');

create policy "members see who is in the team" on public.memberships
  for select to authenticated using (private.my_role(team_id) is not null);
-- USING checks the row before the change, WITH CHECK the row after it. Together
-- they stop an admin from demoting an owner or promoting anyone to owner.
create policy "admins change roles below owner" on public.memberships
  for update to authenticated
  using (private.my_role(team_id) = 'owner'
         or (private.my_role(team_id) = 'admin' and role <> 'owner'))
  with check (private.my_role(team_id) = 'owner'
              or (private.my_role(team_id) = 'admin' and role <> 'owner'));
create policy "leave a team, or be removed by an admin" on public.memberships
  for delete to authenticated
  using (user_id = (select auth.uid())
         or private.my_role(team_id) = 'owner'
         or (private.my_role(team_id) = 'admin' and role <> 'owner'));

create policy "admins read invitations" on public.invitations
  for select to authenticated using (private.my_role(team_id) in ('owner', 'admin'));
create policy "admins invite" on public.invitations
  for insert to authenticated with check (private.my_role(team_id) in ('owner', 'admin'));
create policy "admins cancel invitations" on public.invitations
  for delete to authenticated using (private.my_role(team_id) in ('owner', 'admin'));

create policy "members read projects" on public.projects
  for select to authenticated using (private.my_role(team_id) is not null);
create policy "members add projects" on public.projects
  for insert to authenticated
  with check (private.my_role(team_id) is not null and created_by = (select auth.uid()));
create policy "members rename projects" on public.projects
  for update to authenticated
  using (private.my_role(team_id) is not null)
  with check (private.my_role(team_id) is not null);
create policy "admins or the author delete projects" on public.projects
  for delete to authenticated
  using (private.my_role(team_id) in ('owner', 'admin')
         or (private.my_role(team_id) is not null and created_by = (select auth.uid())));

-- Grants are explicit. Column lists mean team_id, user_id and created_by can never
-- be changed after a row exists. Memberships have no INSERT grant: people only join
-- through the two functions below.
revoke all on public.teams, public.memberships, public.invitations, public.projects
  from anon, authenticated;
grant select, delete on public.teams, public.memberships, public.invitations, public.projects
  to authenticated;
grant update (name) on public.teams to authenticated;
grant update (role) on public.memberships to authenticated;
grant insert (team_id, email, role) on public.invitations to authenticated;
grant insert (team_id, name) on public.projects to authenticated;
grant update (name) on public.projects to authenticated;

create function private.keep_one_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role <> 'owner' or (tg_op = 'UPDATE' and new.role = 'owner') then
    return null;
  end if;
  -- Lock the team so two owners cannot leave at the same moment. If the team itself
  -- is being deleted there is nothing left to protect.
  perform 1 from public.teams where id = old.team_id for update;
  if found and not exists (
    select 1 from public.memberships where team_id = old.team_id and role = 'owner'
  ) then
    raise exception 'A team needs at least one owner' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
create trigger keep_one_owner
  after update of role or delete on public.memberships
  for each row execute function private.keep_one_owner();

create function public.create_team(team_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege';
  end if;
  insert into public.teams (name) values (trim(team_name)) returning id into new_id;
  insert into public.memberships (team_id, user_id, email, role)
    select new_id, id, email, 'owner' from auth.users where id = auth.uid();
  return new_id;
end;
$$;

-- An invitation belongs to a confirmed email address, not to whoever has the link.
create function public.my_invitations()
returns table (id uuid, team_name text, role public.team_role)
language sql stable security definer set search_path = ''
as $$
  select i.id, t.name, i.role
  from public.invitations i
  join public.teams t on t.id = i.team_id
  join auth.users u on lower(u.email) = i.email
  where u.id = auth.uid() and u.email_confirmed_at is not null and i.expires_at > now()
$$;

create function public.accept_invitation(invitation_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  invite public.invitations;
begin
  delete from public.invitations i using auth.users u
    where i.id = invitation_id and u.id = auth.uid()
      and lower(u.email) = i.email and u.email_confirmed_at is not null
      and i.expires_at > now()
    returning i.* into invite;
  if invite.id is null then
    raise exception 'This invitation is not valid' using errcode = 'insufficient_privilege';
  end if;
  insert into public.memberships (team_id, user_id, email, role)
    values (invite.team_id, auth.uid(), invite.email, invite.role)
    on conflict (team_id, user_id) do nothing;
  return invite.team_id;
end;
$$;

revoke all on function public.create_team(text), public.my_invitations(),
  public.accept_invitation(uuid) from public, anon;
grant execute on function public.create_team(text), public.my_invitations(),
  public.accept_invitation(uuid) to authenticated;
