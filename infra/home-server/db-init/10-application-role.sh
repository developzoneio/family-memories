#!/usr/bin/env bash
# Creates the role of the application, which can use data but not change the schema (SPEC-003 NFR-303).
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\set app_password `cat /run/secrets/db-app-password`
CREATE ROLE family_memories_app LOGIN PASSWORD :'app_password';
REVOKE CONNECT ON DATABASE family_memories FROM PUBLIC;
GRANT CONNECT ON DATABASE family_memories TO family_memories_app;
GRANT USAGE ON SCHEMA public TO family_memories_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO family_memories_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO family_memories_app;
SQL
