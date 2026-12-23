# Cedar Valley Benefits

A mock benefits-application portal. Applicants fill out and track an application. Caseworkers review it, ask for more information, and decide. An AI feature drafts a case summary that a person must check, edit and approve.

> **This is a portfolio demonstration, not a government website.** Cedar Valley is made up, and so is all the data. The app refuses Social Security numbers, phone numbers and email addresses that could be real.

![A caseworker reviewing an AI-drafted case summary](docs/images/case-review.png)

<details>
<summary>More screens</summary>

![The case queue with filters and status labels](docs/images/case-queue.png)

![The first step of the application form](docs/images/application-form.png)

</details>

## What it shows

| Area | How it is done |
| --- | --- |
| Front end | React 19, React Router, Vite, U.S. Web Design System |
| REST API | Node, Express 5, Zod validation, one error format. See the [API reference](docs/API.md) |
| Database | PostgreSQL with SQL migrations, constraints, transactions and row locks. No ORM |
| Roles | Applicant and caseworker, checked by the API on every request and again per case |
| Security | Encrypted fields, server-side sessions, CSRF protection, lockout, a limited database role. See the [NIST 800-53 write-up](docs/SECURITY-NIST-800-53.md) |
| Audit log | Append-only and HMAC-chained, so edits and deletions can be detected |
| Accessibility | axe checks in a real browser, plus keyboard, focus and reflow tests. See [Section 508](docs/ACCESSIBILITY.md) |
| AI | De-identified input, structured output, and human review enforced by the database |
| Testing | Jest unit, UI and API integration tests, Playwright browser tests, GitHub Actions |

## Run it

You need [Node.js 22 or later](https://nodejs.org) and either Docker Desktop or PostgreSQL 14 or later.

### Option A: Docker

```bash
npm run setup
docker compose up --build
```

Open <http://localhost:3000>. The first command creates your private `.env` file. The second creates the database, tables and demo data.

Stop with `Ctrl+C`. To delete the database too, run `docker compose down --volumes`. Do that too if you ever recreate `.env`, because the old database still expects the old passwords and keys.

### Option B: Node and your own PostgreSQL

```bash
npm install
npm run setup
```

Open `.env` and set `POSTGRES_ADMIN_PASSWORD` to the password you chose when you installed PostgreSQL. Then:

```bash
npm run db:setup
npm run dev
```

Open <http://localhost:5173>.

Use one option at a time, or change `PORT` in `.env`. Both use port 3000.

### Sign in

Every demo account uses the `DEMO_PASSWORD` in your `.env` file. It is random and different on every computer, so nothing in this repository can sign anyone in.

| Role | Email | Good for |
| --- | --- | --- |
| Caseworker | `dana.caseworker@example.com` | An open case with an AI draft waiting for review |
| Caseworker | `marcus.caseworker@example.com` | Seeing what someone who is not assigned can and cannot do |
| Applicant | `june.applicant@example.com` | A caseworker's request for more information |
| Applicant | `alex.applicant@example.com` | A half-finished draft |

## How it fits together

```mermaid
flowchart LR
  B[Browser<br>React + USWDS] -->|JSON, session cookie, CSRF token| A[Express API]
  A -->|limited role| D[(PostgreSQL)]
  A -->|de-identified facts only| P{AI provider}
  P --> M[Mock, the default]
  P -.optional.-> C[Claude API]
  S[Migrate and seed scripts] -->|owner role| D
```

```text
client/   React app: src/pages, src/components, src/lib
server/   Express API
  migrations/     SQL schema and database permissions
  src/routes/     HTTP: which role, which schema, which service
  src/services/   Business rules and database work
  src/lib/        Pure logic: encryption, audit chain, workflow, validation
e2e/      Playwright browser and accessibility tests
docs/     API reference, NIST 800-53 write-up, Section 508 notes
```

A case moves through these steps. The rules live in one table in [`workflow.js`](server/src/lib/workflow.js).

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> submitted: applicant submits
  submitted --> in_review: caseworker claims
  in_review --> submitted: caseworker returns to queue
  in_review --> info_requested: caseworker asks
  info_requested --> in_review: applicant resubmits
  in_review --> approved
  in_review --> denied
  approved --> [*]
  denied --> [*]
```

An applicant can also withdraw at any point before a decision.

## The AI summary

1. The API builds a short list of facts. Names, SSN, date of birth, contact details and case number are never copied in, and identifiers are stripped from free text.
2. The provider returns a draft in a fixed structure. Anything that does not match is thrown away.
3. The draft is flagged if it seems to suggest a decision or contain an identifier.
4. The assigned caseworker compares it with the application, edits it, and approves or rejects it. A database constraint refuses an approval with no reviewer.
5. The original draft, the approved version and the reviewer's name are all kept.

The AI never changes a case's status. If the application changes, its old draft can no longer be approved.

By default a free, offline mock writes the drafts with simple rules. To use Claude, set these in `.env` and restart. API use is billed to your account.

```ini
AI_PROVIDER=claude
ANTHROPIC_API_KEY=your-key
```

## Tests

```bash
npm test                                       # unit, UI and API tests
npx -w e2e playwright install chromium         # once
npm run test:e2e                               # full journey and accessibility, in a browser
npm run lint
```

The API and browser tests need PostgreSQL running (Option B). They create their own databases, `benefits_test` and `benefits_e2e`, and never touch your demo data.

GitHub Actions runs all of this on every push, scans the full Git history for secrets, audits dependencies, and checks that Docker Compose starts.

## Keeping it private

- `.env` holds every password and key. Git ignores it. Do not send it to anyone or paste it into an issue.
- The app and the Docker port listen on `127.0.0.1`, so other devices on your network cannot open it.
- Cloud-synced folders such as OneDrive upload `.env` along with everything else. Keep the project in an unsynced folder.
- If a key ever reaches GitHub, replace it. Deleting the commit is not enough.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run db:reset -- --yes` | Deletes the demo database and creates it again |
| `npm run audit:verify` | Checks the audit log for tampering |
| `npm run build && npm start` | Runs the production build at <http://localhost:3000> |

## License

[MIT](LICENSE)
