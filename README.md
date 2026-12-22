# SaaS starter

**[Try the live demo](https://saas-starter-gray.vercel.app)**

![The home page lets you view two companies' data as different people](docs/home.png)

Teams, roles, invitations and projects with Next.js and Supabase, where the database itself keeps one customer's data away from another. Tests sign in as different people and try to break in.

I built it to show how I would secure an app that an AI tool got to "it works on my screen".

## The rules

| | Owner | Admin | Member |
|---|---|---|---|
| Read and write the team's projects | Yes | Yes | Yes |
| Delete projects | Any | Any | Their own |
| Invite and remove people | Yes | Yes, except owners | No |
| Change roles | Yes | Yes, below owner | No |
| Delete the team | Yes | No | No |

A team always keeps at least one owner. All of this lives in one [migration](supabase/migrations/20261222000000_teams.sql), so a bug in the app cannot get around it.

## Mistakes it guards against

| Common mistake | What this does |
|---|---|
| A table without row level security | A test fails if any public table has it switched off |
| A user edits their own role | Role changes check the row both before and after the update |
| A row is moved to another team by changing `team_id` | Only named columns can be updated |
| A policy that reads its own table and loops forever | Membership is looked up by one function in a private schema |
| Anyone with an invitation link can join | The invitation must match a confirmed email address |
| Fixing "permission denied" (42501) with `GRANT ALL` | Every grant is written out, table by table |

[`test/rls.test.mjs`](test/rls.test.mjs) has 19 tests for these rules. They run on plain Postgres, so you do not need a Supabase account to try them.

## Set it up

1. Create a [Supabase](https://supabase.com) project and run the migration in its SQL editor, or with `supabase db push`.
2. In **Authentication > Email Templates > Confirm signup**, point the link at this app:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
3. Copy `.env.example` to `.env.local` and fill it in.
4. Run `npm install` and `npm run dev`, then open http://localhost:3000.

## Run the tests

```bash
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17
npm test
```

Set `TEST_DATABASE_URL` to use another server. The tests create their own database and delete it afterwards.

## How a request is checked

1. `proxy.ts` refreshes the session cookie. It makes no access decisions.
2. Each page and action asks Supabase who the user is.
3. Actions check the input with Zod, to give a clear message.
4. The query runs as that user, and Postgres decides which rows they can touch.

Step 4 is the one that protects the data. The app never uses a secret key that skips it.

## Not included yet

- Emails for invitations. People see theirs after signing in.
- Password reset and billing.
- Browser tests.
