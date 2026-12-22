export type Role = 'owner' | 'admin' | 'member';
export type Team = { id: string; name: string };
export type Member = { user_id: string; email: string; role: Role };
export type Invitation = { id: string; email: string; role: Role };
export type Project = { id: string; name: string; created_by: string | null };

/** What an action hands back to the form that called it. */
export type FormState = { error?: string; message?: string };
