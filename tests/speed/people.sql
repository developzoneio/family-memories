-- The people of the speed tests, all invented: 49 members and the Admin (SPEC-007 plan §9).
-- Person 1 and the Admin get a session, whose token run.sh makes; only its SHA-256 is stored.
-- Needs the psql variables member_hash and admin_hash (hex).

INSERT INTO members (id, name, role, link_hash, username, password_hash, created_at, access_changed_at,
    entered_at, last_used_at, revoked_at)
SELECT
    ('00000000-0000-7000-8000-' || lpad(n::text, 12, '0'))::uuid,
    CASE WHEN n = 50 THEN 'quanly' ELSE 'Người thử ' || lpad(n::text, 2, '0') END,
    CASE WHEN n = 50 THEN 'Admin' ELSE 'Member' END,
    -- Persons 48 and 49 have lost their access, and nobody knows the link behind the other hashes
    CASE WHEN n >= 48 THEN NULL ELSE sha256(gen_random_uuid()::text::bytea) END,
    CASE WHEN n = 50 THEN 'quanly' END,
    -- Not the hash of any password: nobody signs in with one here
    CASE WHEN n = 50 THEN 'unusable' END,
    now() - interval '4 years',
    now() - interval '4 years',
    now() - interval '4 years',
    now(),
    CASE WHEN n IN (48, 49) THEN now() - interval '1 day' END
FROM generate_series(1, 50) AS n;

INSERT INTO sessions (id, member_id, token_hash, created_at, last_used_at)
VALUES
    (gen_random_uuid(), '00000000-0000-7000-8000-000000000001', decode(:'member_hash', 'hex'), now(), now()),
    (gen_random_uuid(), '00000000-0000-7000-8000-000000000050', decode(:'admin_hash', 'hex'), now(), now());
