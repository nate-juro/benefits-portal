-- Benefits portal schema. Applied by scripts/migrate.js as the database owner.
-- The web application connects as a separate, limited role (see 002_app_role_grants.sql).

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  password_hash text NOT NULL,
  full_name     text NOT NULL,
  role          text NOT NULL CHECK (role IN ('applicant', 'caseworker')),
  failed_logins integer NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE sessions (
  token_hash   text PRIMARY KEY,            -- SHA-256 of the cookie value, never the value itself
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  csrf_token   text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE SEQUENCE case_number_seq START 1001;

CREATE TABLE applications (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number            text NOT NULL UNIQUE
                           DEFAULT 'CV-' || lpad(nextval('case_number_seq')::text, 6, '0'),
  applicant_id           uuid NOT NULL REFERENCES users (id),
  assigned_to            uuid REFERENCES users (id),
  program                text NOT NULL CHECK (program IN ('food', 'medical', 'cash', 'energy')),
  status                 text NOT NULL DEFAULT 'draft' CHECK (status IN
                           ('draft', 'submitted', 'in_review', 'info_requested',
                            'approved', 'denied', 'withdrawn')),
  first_name             text,
  last_name              text,
  -- *_enc columns hold AES-256-GCM ciphertext produced by the application.
  ssn_enc                text CHECK (ssn_enc IS NULL OR ssn_enc LIKE 'v1:%'),
  date_of_birth_enc      text CHECK (date_of_birth_enc IS NULL OR date_of_birth_enc LIKE 'v1:%'),
  phone_enc              text CHECK (phone_enc IS NULL OR phone_enc LIKE 'v1:%'),
  address_enc            text CHECK (address_enc IS NULL OR address_enc LIKE 'v1:%'),
  city                   text,
  zip                    text,
  employment_status      text CHECK (employment_status IN
                           ('employed', 'self_employed', 'unemployed', 'retired', 'unable_to_work')),
  monthly_income_cents   integer CHECK (monthly_income_cents >= 0),
  monthly_expenses_cents integer CHECK (monthly_expenses_cents >= 0),
  circumstances          text,
  content_version        integer NOT NULL DEFAULT 1,  -- bumped whenever the applicant edits
  submitted_at           timestamptz,
  decided_at             timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX applications_applicant_idx ON applications (applicant_id);
CREATE INDEX applications_queue_idx ON applications (status, submitted_at);
CREATE INDEX applications_assigned_idx ON applications (assigned_to);

CREATE TABLE household_members (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  position       integer NOT NULL,
  full_name      text NOT NULL,
  relationship   text NOT NULL CHECK (relationship IN ('spouse_partner', 'child', 'parent', 'other')),
  birth_year     integer NOT NULL CHECK (birth_year BETWEEN 1900 AND 2100),
  UNIQUE (application_id, position)
);

-- Every status change. The message, when present, is shown to the applicant.
CREATE TABLE status_history (
  id             bigserial PRIMARY KEY,
  application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  from_status    text,
  to_status      text NOT NULL,
  changed_by     uuid NOT NULL REFERENCES users (id),
  message        text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX status_history_app_idx ON status_history (application_id, id);

-- Internal caseworker notes. Never returned to applicants.
CREATE TABLE case_notes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  author_id      uuid NOT NULL REFERENCES users (id),
  body           text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX case_notes_app_idx ON case_notes (application_id, created_at);

CREATE TABLE ai_summaries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id  uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  content_version integer NOT NULL,          -- which revision of the application was summarized
  provider        text NOT NULL,
  model           text NOT NULL,
  draft           jsonb NOT NULL,            -- exactly what the model returned
  warnings        jsonb NOT NULL DEFAULT '[]',
  status          text NOT NULL DEFAULT 'pending_review'
                    CHECK (status IN ('pending_review', 'approved', 'rejected')),
  reviewed        jsonb,                     -- the text a person approved
  review_note     text,
  requested_by    uuid NOT NULL REFERENCES users (id),
  reviewed_by     uuid REFERENCES users (id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  reviewed_at     timestamptz,
  -- Human review is enforced by the database, not only by the API.
  CONSTRAINT approval_needs_a_person CHECK (
    status <> 'approved' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed IS NOT NULL)
  )
);
CREATE INDEX ai_summaries_app_idx ON ai_summaries (application_id, created_at DESC);
CREATE UNIQUE INDEX one_pending_summary_per_case ON ai_summaries (application_id)
  WHERE status = 'pending_review';

-- Append-only, hash-chained audit trail.
CREATE TABLE audit_logs (
  id          bigserial PRIMARY KEY,
  occurred_at timestamptz NOT NULL,
  actor_id    uuid,
  actor_role  text,
  action      text NOT NULL,
  entity_type text,
  entity_id   text,
  outcome     text NOT NULL CHECK (outcome IN ('success', 'failure', 'denied')),
  ip          text,
  request_id  text,
  details     jsonb NOT NULL DEFAULT '{}',
  prev_hash   text NOT NULL,
  hash        text NOT NULL
);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id, id);
CREATE INDEX audit_logs_action_idx ON audit_logs (action, id);

CREATE FUNCTION block_audit_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only (% blocked)', TG_OP;
END;
$$;
CREATE TRIGGER audit_logs_no_change BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION block_audit_changes();
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION block_audit_changes();
