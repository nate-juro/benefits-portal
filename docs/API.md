# API reference

The base path is `/api`. Requests and responses are JSON. Money is in whole cents.

## Sessions

Signing in sets an `HttpOnly`, `SameSite=Strict` cookie and returns a `csrfToken`. Send that token as `X-CSRF-Token` on every `POST` and `PUT`. A session ends after 15 idle minutes or 8 hours in total.

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /auth/register` | `fullName`, `email`, `password` | `201` New applicant, signed in |
| `POST /auth/login` | `email`, `password` | `200` User, `csrfToken`, `idleMinutes` |
| `GET /auth/me` | | `200` Same as login, or `401` |
| `POST /auth/logout` | | `204` |
| `GET /health` | | `200` when the database answers |

## Applicant

| Method and path | Body | Result |
| --- | --- | --- |
| `GET /applications` | | Your applications |
| `POST /applications` | `program` | `201` New draft, with a `Location` header |
| `GET /applications/:id` | | Full application, SSN masked |
| `PUT /applications/:id` | All answers and `contentVersion` | Saves a draft. `409` if it changed elsewhere |
| `POST /applications/:id/submit` | | `400` lists any missing answers |
| `POST /applications/:id/withdraw` | | Final |

Leave `ssn` out, or send `null`, to keep the one on file.

## Caseworker

| Method and path | Body or query | Who |
| --- | --- | --- |
| `GET /cases` | `status`, `program`, `assigned=me\|none`, `q`, `page` | Any caseworker |
| `GET /cases/stats` | | Any caseworker |
| `GET /cases/:id` | | Any caseworker. Audited |
| `POST /cases/:id/claim` | | Any caseworker, if the case is waiting |
| `POST /cases/:id/release` | | Assigned |
| `POST /cases/:id/status` | `status`: `info_requested`, `approved` or `denied`; `message` | Assigned |
| `POST /cases/:id/notes` | `body` | Assigned |
| `POST /cases/:id/reveal-ssn` | `reason` | Assigned. Audited |
| `GET /cases/:id/summaries` | | Any caseworker |
| `POST /cases/:id/summaries` | | Assigned. `201` with a draft, or `502` if the AI fails |
| `POST /cases/:id/summaries/:summaryId/review` | `{"decision": "approve", "content": {…}, "confirmedAccurate": true}` or `{"decision": "reject", "note": "…"}` | Assigned |
| `GET /cases/:id/audit` | `page` | Any caseworker |
| `GET /audit` | `action`, `outcome`, `page` | Any caseworker |
| `GET /audit/verify` | | Any caseworker |

## Errors

```json
{
  "error": {
    "code": "invalid_request",
    "message": "Check the highlighted answers and try again.",
    "fields": { "zip": "Enter a 5-digit ZIP code." }
  }
}
```

| Status | Meaning |
| --- | --- |
| `400` | Something in the request is missing or wrong |
| `401` | Not signed in, or the session ended |
| `403` | Signed in, but not allowed |
| `404` | Not found, or belongs to another applicant. The two look the same on purpose |
| `409` | Not allowed at this stage, or someone changed it first |
| `429` | Too many requests |
| `502` | The AI provider failed |

Every response has an `X-Request-Id` that matches the server log and the audit log.
