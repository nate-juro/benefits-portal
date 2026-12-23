# Security write-up: NIST SP 800-53

This maps the project's controls to [NIST SP 800-53 Rev. 5](https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final) (Release 5.2.0). It covers the technical controls a small web app can show.

**What this is not:** an authorization package, an assessment, or a claim of compliance. A real system would also need policies, an independent assessor, and an authorizing official. The [gaps](#known-gaps) section matters as much as the tables.

## The system

| | |
| --- | --- |
| Purpose | Demonstrate a benefits-application portal |
| Boundary | One browser, one Express process and one PostgreSQL database, all on one computer |
| Data | Fake only. Real-looking SSNs, phone numbers and emails are refused |
| Outside connections | None by default. With `AI_PROVIDER=claude`, de-identified facts go to the Claude API |
| If the data were real | It would include PII such as SSNs and income, and likely be categorized Moderate for confidentiality under FIPS 199 |

## Access control

| Control | How it is met | Evidence |
| --- | --- | --- |
| AC-3 Access enforcement | Every route needs a role. Every query is limited to the applicant's own records, or needs the assigned caseworker. Another person's record looks the same as a missing one | `middleware/security.js`, `services/applications.js` |
| AC-5 Separation of duties | Applicants cannot decide cases, and caseworkers cannot apply. Sign-up creates applicants only | `lib/workflow.js`, `services/auth.js` |
| AC-6 Least privilege | The app's database role cannot change tables, delete cases or edit the audit log. The app container never gets the owner's password | `migrations/002_app_role_grants.sql`, `docker-compose.yml` |
| AC-7 Unsuccessful logon attempts | Five failures lock an account for 15 minutes. Requests are also limited by IP address | `services/auth.js` |
| AC-8 System use notification | Partly met. A notice is on every page, but there is no consent step | `components/Layout.jsx` |
| AC-12 Session termination | Sessions end after 15 idle minutes, 8 hours in total, or at sign-out. All three are enforced on the server | `services/auth.js` |

## Audit and accountability

| Control | How it is met | Evidence |
| --- | --- | --- |
| AU-2, AU-12 Event logging and record generation | Sign-ins, refusals, case views, edits, status changes, SSN views, AI drafts and reviews | `services/audit.js` |
| AU-3 Content of audit records | Who, role, what, which record, when, from where, result, and request ID. No SSNs, contact details or passwords | `services/audit.js` |
| AU-5 Response to audit failures | An entry is saved in the same transaction as the change. If logging fails, the change is undone | `tests/integration/audit.test.js` |
| AU-6 Audit record review | Caseworkers can search the log and see each case's trail | `pages/AuditLog.jsx` |
| AU-9 Protection of audit information | The app can only add entries, and triggers block edits. Each entry has an HMAC that covers the one before it, so a change made by the database owner is still detected | `lib/audit-chain.js`, `migrations/001_initial_schema.sql` |

## Identification and authentication

| Control | How it is met | Evidence |
| --- | --- | --- |
| IA-2 User identification and authentication | Each person has a unique account. There is no MFA (see gaps) | `services/auth.js` |
| IA-5(1) Password-based authentication | At least 15 characters, no composition rules, and a small blocklist. Stored with salted scrypt (N=2^17, r=8, p=1) | `lib/crypto.js`, `lib/schemas.js` |
| IA-6 Authentication feedback | One message for a wrong password, unknown account or locked account, with similar timing | `services/auth.js` |

## System and communications protection

| Control | How it is met | Evidence |
| --- | --- | --- |
| SC-7 Boundary protection | Everything listens on `127.0.0.1`. The Docker database has no published port | `config.js`, `docker-compose.yml` |
| SC-12 Key management | Random keys are created on each computer and kept in `.env`, outside Git. Encryption and audit use separate keys. There is no rotation (see gaps) | `scripts/setup.js` |
| SC-13 Cryptographic protection | AES-256-GCM, HMAC-SHA-256 and scrypt, from Node's OpenSSL | `lib/crypto.js` |
| SC-23 Session authenticity | Random 256-bit tokens, stored only as hashes. `HttpOnly` and `SameSite=Strict` cookies, CSRF tokens, and an origin check | `middleware/security.js` |
| SC-28(1) Protection of information at rest | SSN, date of birth, phone and street address are encrypted. Each value is tied to its record and field, so it cannot be copied to another | `lib/crypto.js` |

## Integrity, development and privacy

| Control | How it is met | Evidence |
| --- | --- | --- |
| SI-10 Information input validation | Strict schemas refuse unknown fields. All SQL values are parameters | `lib/schemas.js` |
| SI-11 Error handling | People see a plain message and request ID. Details stay in the server log | `app.js` |
| SA-11 Developer testing | Unit, integration, UI and browser tests run on every push | `.github/workflows/ci.yml` |
| RA-5, SI-2 Vulnerability monitoring and flaw remediation | `npm audit` on runtime packages, a secret scan, and weekly Dependabot updates | `.github/` |
| CM-7 Least functionality | The app container drops all Linux capabilities, has a read-only file system, and does not run as root | `Dockerfile`, `docker-compose.yml` |
| PM-25 Minimization of PII used in testing | The app refuses identifiers that could be real | `lib/schemas.js` |

## AI risks and responses

| Risk | Response |
| --- | --- |
| The summary is wrong | It is labeled as an unreviewed draft. A person must edit or confirm it before it is kept |
| It influences the decision | The prompt forbids recommendations, wording that suggests one is flagged, and the AI cannot change a case |
| Personal data leaves the system | Only an allowlist of facts is sent, and free text is redacted. The default provider is offline |
| An applicant writes instructions to the AI | Their words are marked as untrusted data. The output must fit a fixed structure, the model has no tools, and a person reviews the result |
| No one can tell what the AI wrote | The original draft, final text, model, reviewer and time are all kept |

Redaction works by pattern and known names. It will miss some things, such as a neighbor's name in free text.

## Known gaps

These are acceptable for a local demo with fake data. All would need fixing before real use.

| Gap | Control | What a real system needs |
| --- | --- | --- |
| No multi-factor sign-in | IA-2(1), IA-2(2) | Login.gov for the public, PIV or another phishing-resistant method for staff |
| HTTP on localhost, and no TLS to the database | SC-8 | HTTPS with HSTS, `COOKIE_SECURE=true`, and database TLS |
| Keys are in a file, with no rotation | SC-12 | A key management service, and key IDs stored with each value |
| Cryptography is not run in a FIPS-validated module | SC-13 | A FIPS 140-3 validated module. scrypt would change to PBKDF2 |
| Names, income and free text are not encrypted by the app | SC-28 | Full-disk or database encryption, and a review of what else to encrypt |
| Caseworkers can read the whole audit log and every submitted case | AC-5, AC-6 | A separate auditor role, and access limited by office |
| Removing the newest audit entries is not detected | AU-9(2) | Copy entries, or the latest hash, to a separate system |
| Sign-up reveals whether an email is already used | AC-3 | Email verification with the same reply either way |
| No email check, password reset or account removal | AC-2, IA-5 | Full account management |
| No backups, alerts or retention schedule | CP-9, SI-4, AU-11 | Tested backups, monitoring and a records schedule |
| Development tools have open advisories | RA-5 | Tracked by Dependabot. They affect test tools, not the running app |
