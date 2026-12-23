import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { mockApi, openApp, session } from './helpers.jsx';

const signedOut = [401, { error: { message: 'Sign in to continue.' } }];

const baseCase = {
  id: 'c1', caseNumber: 'CV-001001', program: 'food', status: 'in_review', firstName: 'Alex', lastName: 'Rivera',
  dateOfBirth: '1991-04-12', ssnMasked: '***-**-3456', phone: '217-555-0111', address: '14 Juniper Lane',
  city: 'Cedar Valley', zip: '00001', employmentStatus: 'employed', monthlyIncomeCents: 184000,
  monthlyExpensesCents: 210000, circumstances: 'Hours were cut.', householdMembers: [], householdSize: 1,
  history: [], notes: [], assignedToMe: true, assigneeName: 'Dana Whitfield',
  screening: { result: 'within_limit', limitCents: 200000, percentOfLimit: 92 },
};
const draft = {
  overview: 'The applicant works part time.', keyFacts: ['Household of 1.'],
  missingInformation: ['Pay stub.'], questionsForCaseworker: [],
};
const pending = {
  id: 's1', status: 'pending_review', provider: 'mock', model: 'mock', draft, reviewed: null, warnings: [], outOfDate: false,
};
const caseRoutes = {
  'GET /auth/me': session('caseworker'),
  'GET /cases/c1': baseCase,
  'GET /cases/c1/summaries': { items: [pending] },
  'GET /cases/c1/audit': { items: [], total: 0, page: 1, pageSize: 25 },
};

describe('sign in', () => {
  test('links errors to fields and has no axe violations', async () => {
    mockApi({
      'GET /auth/me': signedOut,
      'POST /auth/login': [400, { error: { message: 'Check', fields: { email: 'Enter your email address.' } } }],
    });
    const { container } = openApp('/sign-in');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const email = screen.getByLabelText('Email address');
    await waitFor(() => expect(email).toHaveAccessibleDescription('Enter your email address.'));
    expect(email).toBeInvalid();
    expect(screen.getByRole('alert')).toHaveFocus();
    expect(await axe(container)).toHaveNoViolations();
  });

  test('protected pages send signed-out visitors to sign in', async () => {
    mockApi({ 'GET /auth/me': signedOut });
    openApp('/cases');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toHaveFocus();
  });

  test('applicants cannot open caseworker pages', async () => {
    const calls = mockApi({ 'GET /auth/me': session('applicant'), 'GET /applications': { items: [] } });
    openApp('/cases');
    expect(await screen.findByRole('heading', { name: 'My applications' })).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/cases'))).toBe(false);
  });
});

describe('AI summary review', () => {
  test('is labeled as an unreviewed draft and cannot be approved without the check', async () => {
    const calls = mockApi(caseRoutes);
    const { container } = openApp('/cases/c1');
    expect(await screen.findByText('AI draft, not reviewed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve summary' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Confirm that you checked');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    expect(await axe(container)).toHaveNoViolations();
  });

  test('sends the edited text and the CSRF token, then shows who approved it', async () => {
    const approved = {
      ...pending, status: 'approved', reviewed: { ...draft, overview: 'Corrected.' }, reviewedByName: 'Dana Whitfield',
      reviewedAt: '2026-01-05T15:00:00Z', editedByReviewer: true,
    };
    const calls = mockApi({ ...caseRoutes, 'POST /cases/c1/summaries/s1/review': { items: [approved] } });
    openApp('/cases/c1');
    const overview = await screen.findByLabelText('Overview');
    await userEvent.clear(overview);
    await userEvent.type(overview, 'Corrected.');
    await userEvent.click(screen.getByLabelText('I checked this summary against the application.'));
    await userEvent.click(screen.getByRole('button', { name: 'Approve summary' }));
    expect(await screen.findByText(/Edited and approved by Dana Whitfield/)).toBeInTheDocument();
    const post = calls.find((c) => c.method === 'POST');
    expect(post.headers['X-CSRF-Token']).toBe('csrf-123');
    expect(post.body).toMatchObject({ decision: 'approve', content: { overview: 'Corrected.', keyFacts: ['Household of 1.'] } });
  });
});

test('a decision needs a message for the applicant', async () => {
  const calls = mockApi(caseRoutes);
  openApp('/cases/c1');
  await userEvent.selectOptions(await screen.findByLabelText('What should happen now?'), 'denied');
  await userEvent.click(screen.getByRole('button', { name: 'Send and update case' }));
  expect(within(screen.getByRole('alert')).getByRole('link')).toHaveTextContent('Enter a message');
  expect(calls.some((c) => c.method === 'POST')).toBe(false);
});

describe('session timeout', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('warns two minutes ahead, and "Stay signed in" resets the timer', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    mockApi({ 'GET /auth/me': session('applicant'), 'GET /applications': { items: [] } });
    openApp('/applications');
    await screen.findByText('You have not started an application yet.');
    act(() => jest.advanceTimersByTime(12 * 60_000));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(70_000));
    await user.click(screen.getByRole('button', { name: 'Stay signed in' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
