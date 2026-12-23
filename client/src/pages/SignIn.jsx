import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, ErrorSummary, Field, PageTitle } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';

function useForm(initial, submit) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  return {
    error, busy,
    field: (id) => ({
      id, value: values[id], error: error?.fields?.[id], required: true,
      onChange: (e) => setValues((v) => ({ ...v, [id]: e.target.value })),
    }),
    onSubmit: async (e) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      try { await submit(values); } catch (err) { setError(err); setBusy(false); }
    },
  };
}

export function SignIn() {
  const { signIn, ended } = useAuth();
  const form = useForm({ email: '', password: '' }, signIn);
  return (
    <>
      <PageTitle>Sign in</PageTitle>
      {ended && !form.error && <Alert type="info">You were signed out to protect your information. Sign in to continue.</Alert>}
      <ErrorSummary error={form.error} />
      <form className="usa-form" onSubmit={form.onSubmit} noValidate>
        <Field label="Email address" type="email" autoComplete="username" {...form.field('email')} />
        <Field label="Password" type="password" autoComplete="current-password" {...form.field('password')} />
        <button className="usa-button" disabled={form.busy}>{form.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p>New here? <Link className="usa-link" to="/register">Create an account</Link></p>
    </>
  );
}

export function Register() {
  const { register } = useAuth();
  const form = useForm({ fullName: '', email: '', password: '' }, register);
  return (
    <>
      <PageTitle>Create an account</PageTitle>
      <p>Use made-up details only. All fields are required.</p>
      <ErrorSummary error={form.error} />
      <form className="usa-form" onSubmit={form.onSubmit} noValidate>
        <Field label="Full name" autoComplete="off" {...form.field('fullName')} />
        <Field label="Email address" type="email" autoComplete="off"
          hint="Make one up that ends in @example.com." {...form.field('email')} />
        <Field label="Password" type="password" autoComplete="new-password"
          hint="At least 15 characters. A phrase of several words works well." {...form.field('password')} />
        <button className="usa-button" disabled={form.busy}>{form.busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p>Already have an account? <Link className="usa-link" to="/sign-in">Sign in</Link></p>
    </>
  );
}
