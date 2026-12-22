import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const admin = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres';
const dbName = `rls_test_${process.pid}`;
const root = new URL('../', import.meta.url);
let db;

const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const users = { olivia: id(1), adam: id(2), mia: id(3), rival: id(4), guest: id(5) };

/** Run queries the way Supabase does for a signed-in user, or for `null` when signed out. */
async function as(userId, work) {
  await db.query('begin');
  try {
    await db.query(`set local role ${userId ? 'authenticated' : 'anon'}`);
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [
      userId ? JSON.stringify({ sub: userId }) : '',
    ]);
    const result = await work((sql, params) => db.query(sql, params));
    await db.query('commit');
    return result;
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}
const one = (user, sql, params) => as(user, (q) => q(sql, params));
const denied = (promise) => assert.rejects(promise, { code: '42501' });

let team, rivalTeam;

before(async () => {
  const setup = new pg.Client(admin);
  await setup.connect();
  await setup.query(`create database ${dbName}`);
  await setup.end();
  const url = new URL(admin);
  url.pathname = dbName;
  db = new pg.Client(url.href);
  await db.connect();
  await db.query(await readFile(new URL('test/support/supabase-shim.sql', root), 'utf8'));
  const dir = new URL('supabase/migrations/', root);
  for (const file of (await readdir(dir)).sort()) {
    await db.query(await readFile(new URL(file, dir), 'utf8'));
  }
});

after(async () => {
  await db?.end();
  const cleanup = new pg.Client(admin);
  await cleanup.connect();
  await cleanup.query(`drop database if exists ${dbName}`);
  await cleanup.end();
});

beforeEach(async () => {
  await db.query('truncate auth.users, public.teams cascade');
  for (const [name, uid] of Object.entries(users)) {
    await db.query('insert into auth.users values ($1, $2, now())', [uid, `${name}@example.com`]);
  }
  team = (await one(users.olivia, `select create_team('Acme') as id`)).rows[0].id;
  rivalTeam = (await one(users.rival, `select create_team('Rival') as id`)).rows[0].id;
  await db.query(
    `insert into memberships (team_id, user_id, email, role) values
     ($1, $2, 'adam@example.com', 'admin'), ($1, $3, 'mia@example.com', 'member')`,
    [team, users.adam, users.mia],
  );
  await one(users.mia, `insert into projects (team_id, name) values ($1, 'Launch')`, [team]);
  await one(users.rival, `insert into projects (team_id, name) values ($1, 'Secret')`, [rivalTeam]);
});

describe('one team cannot reach another', () => {
  test('reads return only your own team', async () => {
    for (const table of ['teams', 'memberships', 'projects']) {
      const { rows } = await one(users.mia, `select * from ${table}`);
      assert.ok(rows.length > 0, table);
      assert.ok(rows.every((r) => (r.team_id ?? r.id) === team), table);
    }
  });

  test('writes to another team are refused or change nothing', async () => {
    await denied(one(users.olivia, `insert into projects (team_id, name) values ($1, 'x')`, [rivalTeam]));
    const update = await one(users.olivia, `update projects set name = 'x' where team_id = $1`, [rivalTeam]);
    const remove = await one(users.olivia, 'delete from teams where id = $1', [rivalTeam]);
    assert.equal(update.rowCount + remove.rowCount, 0);
  });

  test('a project cannot be moved to another team', async () => {
    await denied(one(users.mia, 'update projects set team_id = $1', [rivalTeam]));
  });

  test('columns that decide ownership are locked, even between your own teams', async () => {
    const { rows } = await one(users.mia, `select create_team('Second') as id`);
    await denied(one(users.mia, 'update projects set team_id = $1', [rows[0].id]));
    await denied(one(users.mia, 'update projects set created_by = $1', [users.adam]));
    await denied(one(users.olivia, 'truncate projects'));
  });

  test('signed-out visitors can read nothing', async () => {
    for (const table of ['teams', 'memberships', 'invitations', 'projects']) {
      await denied(one(null, `select * from ${table}`));
    }
    await denied(one(null, `select create_team('x')`));
  });
});

describe('roles', () => {
  test('nobody can add themselves to a team', async () => {
    await denied(
      one(users.guest, `insert into memberships (team_id, user_id, email, role)
        values ($1, $2, 'guest@example.com', 'owner')`, [team, users.guest]),
    );
  });

  test('a member cannot promote themselves', async () => {
    const { rowCount } = await one(users.mia, `update memberships set role = 'admin' where user_id = $1`, [users.mia]);
    assert.equal(rowCount, 0);
  });

  test('an admin can promote a member to admin but never to owner', async () => {
    const change = (role) =>
      one(users.adam, 'update memberships set role = $1 where user_id = $2', [role, users.mia]);
    assert.equal((await change('admin')).rowCount, 1);
    await denied(change('owner'));
  });

  test('an admin cannot demote or remove an owner', async () => {
    const demote = await one(users.adam, `update memberships set role = 'member' where user_id = $1`, [users.olivia]);
    const remove = await one(users.adam, 'delete from memberships where user_id = $1', [users.olivia]);
    assert.equal(demote.rowCount + remove.rowCount, 0);
  });

  test('the last owner cannot leave or step down', async () => {
    const last = { code: '23514' };
    await assert.rejects(one(users.olivia, 'delete from memberships where user_id = $1', [users.olivia]), last);
    await assert.rejects(one(users.olivia, `update memberships set role = 'member' where user_id = $1`, [users.olivia]), last);
  });

  test('an owner can hand over the team and then leave', async () => {
    await one(users.olivia, `update memberships set role = 'owner' where user_id = $1`, [users.adam]);
    assert.equal((await one(users.olivia, 'delete from memberships where user_id = $1', [users.olivia])).rowCount, 1);
    assert.equal((await one(users.olivia, 'select * from projects')).rowCount, 0);
  });

  test('an owner can delete the whole team', async () => {
    assert.equal((await one(users.olivia, 'delete from teams where id = $1', [team])).rowCount, 1);
    assert.equal((await db.query('select * from projects where team_id = $1', [team])).rowCount, 0);
  });

  test('members delete only their own projects', async () => {
    await one(users.adam, `insert into projects (team_id, name) values ($1, 'By Adam')`, [team]);
    assert.equal((await one(users.mia, 'delete from projects')).rowCount, 1);
    assert.equal((await one(users.adam, 'delete from projects')).rowCount, 1);
  });
});

describe('invitations', () => {
  const invite = async (by, role = 'member') => {
    const { rows } = await one(by,
      `insert into invitations (team_id, email, role) values ($1, 'guest@example.com', $2) returning id`,
      [team, role]);
    return rows[0].id;
  };
  const accept = (user, invitation) => one(user, 'select accept_invitation($1)', [invitation]);

  test('the invited person can join once', async () => {
    const invitation = await invite(users.adam);
    assert.equal((await one(users.guest, 'select * from my_invitations()')).rows[0].team_name, 'Acme');
    await accept(users.guest, invitation);
    assert.equal((await one(users.guest, 'select * from projects')).rowCount, 1);
    await denied(accept(users.guest, invitation));
  });

  test('knowing the id is not enough for someone else', async () => {
    await denied(accept(users.rival, await invite(users.adam)));
  });

  test('an unconfirmed email address cannot accept', async () => {
    const invitation = await invite(users.adam);
    await db.query('update auth.users set email_confirmed_at = null where id = $1', [users.guest]);
    await denied(accept(users.guest, invitation));
  });

  test('an expired invitation is refused', async () => {
    const invitation = await invite(users.adam);
    await db.query(`update invitations set expires_at = now() - interval '1 minute'`);
    await denied(accept(users.guest, invitation));
  });

  test('members cannot invite, and nobody can invite an owner', async () => {
    await denied(invite(users.mia));
    await assert.rejects(invite(users.olivia, 'owner'), { code: '23514' });
  });
});

test('every table in the public schema has row level security on', async () => {
  const { rows } = await db.query(
    `select relname from pg_class where relnamespace = 'public'::regnamespace
     and relkind in ('r', 'p') and not relrowsecurity`);
  assert.deepEqual(rows, []);
});
