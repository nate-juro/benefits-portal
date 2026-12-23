import { EMPLOYMENT, formatBirthday, formatMoney, PROGRAMS, RELATIONSHIPS } from '../lib/format.js';
import { Facts } from './ui.jsx';

const joined = (...parts) => parts.filter(Boolean).join(', ');

/** The applicant's answers, read-only. Applicants and caseworkers see the same view. */
export default function ApplicationFacts({ application: a, ssn, ssnAction, heading: H = 'h2' }) {
  return (
    <>
      <section aria-label="About the applicant">
        <H>About the applicant</H>
        <Facts items={[
          ['Program', PROGRAMS[a.program].name],
          ['Name', [a.firstName, a.lastName].filter(Boolean).join(' ')],
          ['Date of birth', formatBirthday(a.dateOfBirth)],
          ['Social Security number', ssn || a.ssnMasked],
          ['Phone', a.phone],
          ['Address', joined(a.address, a.city, a.zip)],
        ]} />
        {ssnAction}
      </section>
      <section aria-label="Household and money">
        <H>Household and money</H>
        <Facts items={[
          ['People in the household', a.householdSize],
          ['Others in the home', a.householdMembers.length ? (
            <ul className="usa-list margin-0">
              {a.householdMembers.map((m, i) => (
                <li key={i}>{m.fullName}, {RELATIONSHIPS[m.relationship].toLowerCase()}, born {m.birthYear}</li>
              ))}
            </ul>
          ) : 'None'],
          ['Employment', EMPLOYMENT[a.employmentStatus]],
          ['Monthly income', formatMoney(a.monthlyIncomeCents)],
          ['Monthly expenses', formatMoney(a.monthlyExpensesCents)],
        ]} />
      </section>
      <section aria-label="Their situation">
        <H>Situation</H>
        {a.circumstances ? <p className="prewrap">{a.circumstances}</p> : <p className="muted">Not answered</p>}
      </section>
    </>
  );
}
