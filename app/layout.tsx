import type { Metadata } from 'next';
import '@fontsource-variable/schibsted-grotesk';
import './globals.css';

export const metadata: Metadata = {
  title: 'SaaS starter: teams and roles, enforced by the database',
  description: 'Teams, roles and invitations with Next.js and Supabase',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
