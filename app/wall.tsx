'use client';

import { useState } from 'react';

// An illustration of the rules in supabase/migrations. The real checks are in the database
// and are covered by test/rls.test.mjs.

type Result = 'allowed' | 'refused' | 'unchanged';
type Person = { name: string; role: string; team: 'bikes' | 'dental' | null };

const people = [
  { name: 'Olivia', role: 'Owner of Harbor Bikes', team: 'bikes' },
  { name: 'Adam', role: 'Admin at Harbor Bikes', team: 'bikes' },
  { name: 'Mia', role: 'Member of Harbor Bikes', team: 'bikes' },
  { name: 'Rosa', role: 'Owner of Juniper Dental', team: 'dental' },
  { name: 'Visitor', role: 'Not signed in', team: null },
] as const satisfies readonly Person[];

const rooms = [
  { id: 'bikes', name: 'Harbor Bikes', projects: ['Spring catalogue', 'Repair bookings', 'Supplier prices'] },
  { id: 'dental', name: 'Juniper Dental', projects: ['Patient reminders', 'New clinic opening', 'Staff rota'] },
] as const;

// One result per person, in the order of `people`
const attempts: { label: string; results: [Result, Result, Result, Result, Result] }[] = [
  { label: 'Add a project to Harbor Bikes', results: ['allowed', 'allowed', 'allowed', 'refused', 'refused'] },
  { label: 'Invite someone to Harbor Bikes', results: ['allowed', 'allowed', 'refused', 'refused', 'refused'] },
  { label: 'Make Mia an owner', results: ['allowed', 'refused', 'unchanged', 'unchanged', 'refused'] },
  { label: 'Remove Olivia, the only owner', results: ['refused', 'unchanged', 'unchanged', 'unchanged', 'refused'] },
];

const words: Record<Result, string> = {
  allowed: 'Allowed',
  refused: 'Refused',
  unchanged: 'Nothing changes',
};

export function Wall() {
  const [who, setWho] = useState(3);
  const person: Person = people[who]!;

  return (
    <div className="wall-demo">
      <fieldset className="people">
        <legend>Look at the database as</legend>
        {people.map((option, index) => (
          <label key={option.name}>
            <input type="radio" name="person" checked={who === index} onChange={() => setWho(index)} />
            <span><strong>{option.name}</strong> {option.role}</span>
          </label>
        ))}
      </fieldset>

      <div className="rooms">
        {rooms.map((room) => {
          const open = person.team === room.id;
          return (
            <section key={room.id} className={`room ${room.id}`} data-open={open}>
              <h3>{room.name}</h3>
              <ul>
                {room.projects.map((project) => (
                  <li key={project}>{open ? project : <span className="blank" aria-hidden="true" />}</li>
                ))}
              </ul>
              <p>{open ? `${person.name} sees 3 projects` : `${person.name} sees 0 projects`}</p>
            </section>
          );
        })}
      </div>

      <dl className="attempts" aria-live="polite">
        {attempts.map(({ label, results }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd data-result={results[who]}>{words[results[who]!]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
