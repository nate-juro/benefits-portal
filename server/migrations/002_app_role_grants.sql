-- Least privilege for the role the web application uses.
-- "{{APP_ROLE}}" is replaced with the quoted APP_DB_USER by the migration runner.
-- No DELETE on case records, and only SELECT + INSERT on the audit trail.

-- PostgreSQL 14 lets every role create tables here by default. Later versions do not.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO {{APP_ROLE}};
GRANT SELECT, INSERT, UPDATE ON users, applications, ai_summaries TO {{APP_ROLE}};
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, household_members TO {{APP_ROLE}};
GRANT SELECT, INSERT ON status_history, case_notes, audit_logs TO {{APP_ROLE}};
GRANT USAGE ON SEQUENCE case_number_seq, status_history_id_seq, audit_logs_id_seq TO {{APP_ROLE}};
