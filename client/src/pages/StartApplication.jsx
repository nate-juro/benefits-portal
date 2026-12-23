import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ErrorSummary, PageTitle } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { PROGRAMS } from '../lib/format.js';

export default function StartApplication() {
  const [program, setProgram] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function onSubmit(e) {
    e.preventDefault();
    if (!program) return setError({ fields: { 'program-food': 'Select a program.' } });
    setBusy(true);
    try {
      const { id } = await api.post('/applications', { program });
      return navigate(`/applications/${id}/edit`);
    } catch (err) {
      setBusy(false);
      return setError(err);
    }
  }

  return (
    <>
      <PageTitle>Apply for benefits</PageTitle>
      <ErrorSummary error={error} />
      <form onSubmit={onSubmit} noValidate>
        <fieldset className="usa-fieldset">
          <legend className="usa-legend usa-legend--large">Which program do you need?</legend>
          <span className="usa-hint">You can apply for others later.</span>
          {Object.entries(PROGRAMS).map(([value, { name, about }]) => (
            <div className="usa-radio maxw-mobile-lg" key={value}>
              <input className="usa-radio__input usa-radio__input--tile" type="radio" name="program" id={`program-${value}`}
                value={value} checked={program === value} onChange={() => setProgram(value)} />
              <label className="usa-radio__label" htmlFor={`program-${value}`}>
                {name}<span className="usa-radio__label-description">{about}</span>
              </label>
            </div>
          ))}
        </fieldset>
        <button className="usa-button margin-top-4" disabled={busy}>Continue</button>
      </form>
    </>
  );
}
