import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import ApplicationFacts from '../components/ApplicationFacts.jsx';
import { Alert, ErrorSummary, Field, Loading, LoadError, Options, PageTitle } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { centsToDollars, dollarsToCents, EMPLOYMENT, PROGRAMS, RELATIONSHIPS } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';

export const STEPS = [
  { title: 'About you', fields: ['firstName', 'lastName', 'dateOfBirth', 'ssn', 'phone', 'address', 'city', 'zip'] },
  { title: 'Your household', fields: ['householdMembers'] },
  { title: 'Work and money', fields: ['employmentStatus', 'monthlyIncomeCents', 'monthlyExpensesCents'] },
  { title: 'Your situation', fields: ['circumstances'] },
  { title: 'Review and submit', fields: [] },
];

export const stepFor = (field) => STEPS.findIndex((s) => s.fields.includes(field.split('.')[0]));

const TEXT = ['firstName', 'lastName', 'dateOfBirth', 'phone', 'address', 'city', 'zip', 'employmentStatus', 'circumstances'];

function toForm(app) {
  return {
    ...Object.fromEntries(TEXT.map((key) => [key, app[key] ?? ''])),
    ssn: '',
    monthlyIncomeCents: centsToDollars(app.monthlyIncomeCents),
    monthlyExpensesCents: centsToDollars(app.monthlyExpensesCents),
    householdMembers: app.householdMembers.map((m) => ({ ...m, birthYear: String(m.birthYear) })),
  };
}

export function toRequest(form, app) {
  // JSON turns NaN into null, which would read as "blank", so send unclear amounts as text to be refused.
  const amount = (value) => { const c = dollarsToCents(value); return Number.isNaN(c) ? value : c; };
  return {
    ...Object.fromEntries(TEXT.map((key) => [key, form[key]])),
    ssn: form.ssn || null,
    program: app.program,
    monthlyIncomeCents: amount(form.monthlyIncomeCents),
    monthlyExpensesCents: amount(form.monthlyExpensesCents),
    householdMembers: form.householdMembers.map((m) => ({
      ...m, birthYear: /^\d{4}$/.test(m.birthYear) ? Number(m.birthYear) : m.birthYear,
    })),
    contentVersion: app.contentVersion,
  };
}

function StepIndicator({ step }) {
  return (
    <div className="usa-step-indicator margin-top-3" aria-label="Progress" role="group">
      <ol className="usa-step-indicator__segments">
        {STEPS.map(({ title }, i) => (
          <li key={title} aria-current={i === step ? 'step' : undefined}
            className={`usa-step-indicator__segment ${i < step ? 'usa-step-indicator__segment--complete' : ''} ${i === step ? 'usa-step-indicator__segment--current' : ''}`}>
            <span className="usa-step-indicator__segment-label">
              {title} {i !== step && <span className="usa-sr-only">{i < step ? 'completed' : 'not completed'}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function ApplicationForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: app, error: loadError, reload, setData } = useLoad(`/applications/${id}`);
  const [form, setForm] = useState(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);
  const moved = useRef(false);

  useEffect(() => { if (app && !form) setForm(toForm(app)); }, [app, form]);
  useEffect(() => { if (moved.current) { heading.current?.focus(); window.scrollTo?.(0, 0); } }, [step]);
  useEffect(() => {
    if (app && !['draft', 'info_requested'].includes(app.status)) navigate(`/applications/${id}`, { replace: true });
  }, [app, id, navigate]);

  if (loadError) return <LoadError error={loadError} onRetry={reload} />;
  if (!app || !form) return <Loading what="application" />;

  const errors = error?.fields || {};
  const set = (key, value) => { setSaved(false); setForm((f) => ({ ...f, [key]: value })); };
  const bind = (key) => ({ id: key, value: form[key], error: errors[key], onChange: (e) => set(key, e.target.value) });
  const setMember = (i, key, value) =>
    set('householdMembers', form.householdMembers.map((m, j) => (j === i ? { ...m, [key]: value } : m)));

  function goTo(next) {
    moved.current = true;
    setError(null);
    setSaved(false);
    setStep(next);
  }

  /** Shows errors on the step that owns the first problem field. */
  function showError(err) {
    const first = Object.keys(err.fields).map(stepFor).filter((n) => n >= 0).sort()[0];
    if (first !== undefined) setStep(first);
    setError(err);
  }

  async function save() {
    const updated = await api.put(`/applications/${id}`, toRequest(form, app));
    setData(updated);
    setForm(toForm(updated));
  }

  async function run(work) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try { await work(); } catch (err) { showError(err); } finally { setBusy(false); }
  }

  const onSubmit = (e) => {
    e.preventDefault();
    run(async () => {
      if (step < STEPS.length - 1) {
        await save();
        goTo(step + 1);
      } else {
        await api.post(`/applications/${id}/submit`);
        navigate(`/applications/${id}`, { state: { submitted: true } });
      }
    });
  };

  const request = app.status === 'info_requested' && app.history.findLast((h) => h.to === 'info_requested');
  const last = step === STEPS.length - 1;

  return (
    <>
      <PageTitle>{PROGRAMS[app.program].name} application</PageTitle>
      {request && <Alert type="warning" heading="Your caseworker asked for changes"><p className="prewrap">{request.message}</p></Alert>}
      <StepIndicator step={step} />
      <h2 ref={heading} tabIndex={-1}>
        <span className="usa-sr-only">Step {step + 1} of {STEPS.length}: </span>{STEPS[step].title}
      </h2>
      <ErrorSummary error={error} />
      <form onSubmit={onSubmit} noValidate className={last ? '' : 'usa-form usa-form--large'}>
        {step === 0 && (
          <>
            <p>Use made-up answers only.</p>
            <Field label="First name" autoComplete="off" {...bind('firstName')} />
            <Field label="Last name" autoComplete="off" {...bind('lastName')} />
            <Field label="Date of birth" type="date" autoComplete="off" {...bind('dateOfBirth')} />
            <Field label="Social Security number (made up)" inputMode="numeric" autoComplete="off" placeholder=""
              hint={app.ssnMasked ? `We have ${app.ssnMasked} on file. Leave this blank to keep it.`
                : 'Start with 000 or 666, like 000-12-3456. Real numbers never start that way.'}
              {...bind('ssn')} />
            <Field label="Phone (made up)" type="tel" autoComplete="off"
              hint="Use 555-0100 to 555-0199, like 217-555-0123." {...bind('phone')} />
            <Field label="Street address" autoComplete="off" {...bind('address')} />
            <Field label="City" autoComplete="off" {...bind('city')} />
            <Field label="ZIP code" inputMode="numeric" autoComplete="off" className="usa-input--medium" {...bind('zip')} />
          </>
        )}
        {step === 1 && (
          <>
            <p>Add everyone who lives with you and shares meals or bills. Leave yourself out. If you live alone, continue.</p>
            {form.householdMembers.map((m, i) => {
              const prefix = `householdMembers.${i}`;
              const field = (key) => ({
                id: `${prefix}.${key}`, value: m[key], error: errors[`${prefix}.${key}`],
                onChange: (e) => setMember(i, key, e.target.value),
              });
              return (
                <fieldset className="usa-fieldset member" key={i}>
                  <legend className="usa-legend padding-x-1">Person {i + 1}</legend>
                  <Field label="Full name" autoComplete="off" {...field('fullName')} />
                  <Field label="Relationship to you" as="select" {...field('relationship')}><Options values={RELATIONSHIPS} /></Field>
                  <Field label="Year of birth" inputMode="numeric" autoComplete="off" className="usa-input--small" {...field('birthYear')} />
                  <button type="button" className="usa-button usa-button--unstyled margin-top-2"
                    onClick={() => set('householdMembers', form.householdMembers.filter((_, j) => j !== i))}>
                    Remove person {i + 1}
                  </button>
                </fieldset>
              );
            })}
            <button type="button" className="usa-button usa-button--outline margin-top-3"
              disabled={form.householdMembers.length >= 15}
              onClick={() => set('householdMembers', [...form.householdMembers, { fullName: '', relationship: '', birthYear: '' }])}>
              Add a person
            </button>
          </>
        )}
        {step === 2 && (
          <>
            <Field label="Employment status" as="select" {...bind('employmentStatus')}><Options values={EMPLOYMENT} /></Field>
            <Field label="Monthly household income, in dollars" inputMode="decimal" autoComplete="off"
              hint="Before taxes, for everyone in the home. Enter 0 if there is none." {...bind('monthlyIncomeCents')} />
            <Field label="Monthly household expenses, in dollars" inputMode="decimal" autoComplete="off"
              hint="Rent, utilities, food, medical costs and other bills." {...bind('monthlyExpensesCents')} />
          </>
        )}
        {step === 3 && (
          <Field label="Why do you need help right now?" as="textarea" rows={8} maxLength={3000}
            hint="A few sentences is enough. Do not include Social Security or account numbers." {...bind('circumstances')} />
        )}
        {last && (
          <>
            <p>Check your answers. After you submit, you can change them only if a caseworker asks.</p>
            <ApplicationFacts application={app} heading="h3" />
          </>
        )}
        {saved && <Alert type="success">Your answers were saved.</Alert>}
        <div className="actions">
          <button className="usa-button" disabled={busy}>
            {last ? (request ? 'Send back for review' : 'Submit application') : 'Save and continue'}
          </button>
          {!last && (
            <button type="button" className="usa-button usa-button--outline" disabled={busy}
              onClick={() => run(async () => { await save(); setSaved(true); })}>Save</button>
          )}
          {step > 0 && (
            <button type="button" className="usa-button usa-button--unstyled" disabled={busy}
              onClick={() => (last ? goTo(step - 1) : run(async () => { await save(); goTo(step - 1); }))}>Back</button>
          )}
        </div>
      </form>
    </>
  );
}
