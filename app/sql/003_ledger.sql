-- ============================================================================
-- VNeGov — Chính Quyền Số
-- Copyright (C) 2026  HUTECH-FOSS 2026
--
-- Licensed under the Apache License, Version 2.0 (the "License");
-- you may not use this file except in compliance with the License.
-- You may obtain a copy of the License at
--
--     http://www.apache.org/licenses/LICENSE-2.0
--
-- Unless required by applicable law or agreed to in writing, software
-- distributed under the License is distributed on an "AS IS" BASIS,
-- WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
-- See the License for the specific language governing permissions and
-- limitations under the License.
--
-- SPDX-License-Identifier: Apache-2.0
-- For more information, visit: https://github.com/ttadev24/VNeGov
-- ============================================================================

CREATE TABLE IF NOT EXISTS api.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  process_instance_id text NOT NULL UNIQUE,
  service_code text NOT NULL,
  holder_name text NOT NULL,
  holder_birth_date date,
  ward_code text NOT NULL,
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  pdf_sha256 text NOT NULL,
  approved_by text NOT NULL
);
-- The person who filed the request (process variable `initiator`). Rows issued before this column stay NULL.
ALTER TABLE api.documents ADD COLUMN IF NOT EXISTS owner text;
COMMENT ON TABLE api.documents IS 'Giấy xác nhận đã cấp; chỉ thêm, không sửa, không xóa';

CREATE TABLE IF NOT EXISTS api.document_events (
  seq bigserial PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES api.documents,
  kind text NOT NULL CHECK (kind IN ('cap','thu-hoi')),
  reason text,
  actor text NOT NULL,
  at timestamptz NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL
);
COMMENT ON TABLE api.document_events IS 'Sự kiện cấp/thu hồi, nối chuỗi băm SHA-256';

CREATE OR REPLACE FUNCTION api.forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only: % on api.% is not allowed', TG_OP, TG_TABLE_NAME;
END $$;
DROP TRIGGER IF EXISTS append_only ON api.documents;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON api.documents FOR EACH ROW EXECUTE FUNCTION api.forbid_change();
DROP TRIGGER IF EXISTS append_only_truncate ON api.documents;
CREATE TRIGGER append_only_truncate BEFORE TRUNCATE ON api.documents FOR EACH STATEMENT EXECUTE FUNCTION api.forbid_change();
DROP TRIGGER IF EXISTS append_only ON api.document_events;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON api.document_events FOR EACH ROW EXECUTE FUNCTION api.forbid_change();
DROP TRIGGER IF EXISTS append_only_truncate ON api.document_events;
CREATE TRIGGER append_only_truncate BEFORE TRUNCATE ON api.document_events FOR EACH STATEMENT EXECUTE FUNCTION api.forbid_change();

-- RLS: only app_service reads the tables directly; users read through api.document_list.
ALTER TABLE api.documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_read ON api.documents;
CREATE POLICY service_read ON api.documents FOR SELECT TO app_service USING (true);
ALTER TABLE api.document_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_read ON api.document_events;
CREATE POLICY service_read ON api.document_events FOR SELECT TO app_service USING (true);

CREATE OR REPLACE FUNCTION api.document_event_hash(prev_hash text, document_id uuid, kind text, reason text, actor text, at timestamptz)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', prev_hash, document_id, kind, coalesce(reason, ''), actor,
    to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    -- 'cap' also seals the document row, so rewriting api.documents breaks the chain (NULL is skipped for thu-hoi).
    -- concat_ws skips a NULL owner, so rows sealed before the owner column existed keep their hash.
    CASE WHEN kind = 'cap' THEN (
      SELECT encode(sha256(convert_to(concat_ws('|', d.process_instance_id, d.service_code, d.holder_name,
        coalesce(to_char(d.holder_birth_date, 'YYYY-MM-DD'), ''), d.ward_code, d.pdf_sha256,
        to_char(d.issued_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
        to_char(d.expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
        d.approved_by, d.owner), 'UTF8')), 'hex')
      FROM api.documents d WHERE d.id = document_event_hash.document_id) END), 'UTF8')), 'hex')
$$;

-- Appends one chained event. Internal: only called from the definer functions below.
CREATE OR REPLACE FUNCTION api.append_document_event(doc uuid, ev_kind text, ev_reason text, ev_actor text, ev_at timestamptz)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  prev text;
BEGIN
  -- Serialises writers so seq order equals chain order.
  PERFORM pg_advisory_xact_lock(hashtext('document_events'));
  SELECT e.hash INTO prev FROM api.document_events e ORDER BY e.seq DESC LIMIT 1;
  prev := coalesce(prev, repeat('0', 64));
  INSERT INTO api.document_events (document_id, kind, reason, actor, at, prev_hash, hash)
  VALUES (doc, ev_kind, ev_reason, ev_actor, ev_at, prev,
          api.document_event_hash(prev, doc, ev_kind, ev_reason, ev_actor, ev_at));
END $$;

CREATE OR REPLACE FUNCTION api.issue_document(p jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  existing uuid;
  new_id uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid());
  ts timestamptz;
BEGIN
  -- Lock before the idempotency check so concurrent retries of one process see each other.
  PERFORM pg_advisory_xact_lock(hashtext('document_events'));
  SELECT d.id INTO existing FROM api.documents d WHERE d.process_instance_id = p ->> 'process_instance_id';
  IF FOUND THEN
    RETURN existing;
  END IF;
  ts := clock_timestamp();
  -- Expiry is decided by the caller (per service); the NOT NULL columns reject an incomplete call.
  INSERT INTO api.documents (id, process_instance_id, service_code, holder_name, holder_birth_date, ward_code,
                             issued_at, expires_at, pdf_sha256, approved_by, owner)
  VALUES (new_id, p ->> 'process_instance_id', p ->> 'service_code', p ->> 'holder_name',
          (p ->> 'holder_birth_date')::date, p ->> 'ward_code', ts, (p ->> 'expires_at')::timestamptz,
          p ->> 'pdf_sha256', p ->> 'approved_by', p ->> 'owner');
  PERFORM api.append_document_event(new_id, 'cap', NULL, p ->> 'approved_by', ts);
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION api.revoke_document(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  doc uuid := (p ->> 'id')::uuid;
BEGIN
  IF coalesce(p ->> 'reason', '') = '' OR coalesce(p ->> 'actor', '') = '' THEN
    RAISE EXCEPTION 'Thiếu lý do hoặc người thu hồi';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('document_events'));
  IF NOT EXISTS (SELECT 1 FROM api.documents d WHERE d.id = doc) THEN
    RAISE EXCEPTION 'Không tìm thấy giấy %', doc;
  END IF;
  IF EXISTS (SELECT 1 FROM api.document_events e WHERE e.document_id = doc AND e.kind = 'thu-hoi') THEN
    RAISE EXCEPTION 'Giấy % đã bị thu hồi', doc;
  END IF;
  PERFORM api.append_document_event(doc, 'thu-hoi', p ->> 'reason', p ->> 'actor', clock_timestamp());
END $$;

-- Public verification: never returns the full name or the birth date.
CREATE OR REPLACE FUNCTION api.verify_document(p jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  d api.documents;
  names text[];
  revoked timestamptz;
  as_of timestamptz := coalesce((p ->> 'at')::timestamptz, now());
BEGIN
  IF coalesce(p ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN jsonb_build_object('status', 'khong-ton-tai');
  END IF;
  SELECT * INTO d FROM api.documents x WHERE x.id = (p ->> 'id')::uuid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'khong-ton-tai');
  END IF;
  SELECT e.at INTO revoked FROM api.document_events e WHERE e.document_id = d.id AND e.kind = 'thu-hoi';
  names := regexp_split_to_array(trim(d.holder_name), '\s+');
  RETURN jsonb_build_object(
    'status', CASE WHEN revoked IS NOT NULL THEN 'da-thu-hoi' WHEN as_of > d.expires_at THEN 'het-han' ELSE 'hop-le' END,
    'service_name', coalesce((SELECT s.name FROM api.services s WHERE s.code = d.service_code), d.service_code),
    'ward_name', coalesce((SELECT a.name FROM api.areas a WHERE a.code = d.ward_code), d.ward_code),
    'holder', concat_ws(' ', names[1], (SELECT string_agg(left(w, 1) || '.', ' ' ORDER BY i)
                                        FROM unnest(names[2:]) WITH ORDINALITY u(w, i))),
    'issued_at', d.issued_at,
    'expires_at', d.expires_at,
    'revoked_at', revoked,
    'pdf_sha256', d.pdf_sha256,
    -- Issued to a guest (CONTEXT.md "Dữ liệu thử"); the owner itself is never returned.
    'trial', coalesce(d.owner LIKE 'khach-%', false));
END $$;

CREATE OR REPLACE FUNCTION api.verify_ledger() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  e api.document_events;
  prev text := repeat('0', 64);
  n bigint := 0;
BEGIN
  FOR e IN SELECT * FROM api.document_events ORDER BY seq LOOP
    n := n + 1;
    IF e.prev_hash <> prev OR e.hash <> api.document_event_hash(e.prev_hash, e.document_id, e.kind, e.reason, e.actor, e.at) THEN
      RETURN jsonb_build_object('ok', false, 'events', n, 'first_broken_seq', e.seq);
    END IF;
    prev := e.hash;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'events', n, 'first_broken_seq', NULL);
END $$;

-- Owner-rights view: the filer (documents.owner, set by the BFF from the process initiator) sees their documents, a ward role (mot-cua, cong-chuc, lanh-dao) sees their own ward's.
-- app_user needs no grant on the tables; that keeps event hashes and actors away from users.
DROP VIEW IF EXISTS api.document_list;
CREATE VIEW api.document_list WITH (security_barrier = true) AS
SELECT d.id, d.service_code, d.holder_name, d.ward_code, d.issued_at, d.expires_at,
       CASE WHEN r.at IS NOT NULL THEN 'da-thu-hoi' WHEN now() > d.expires_at THEN 'het-han' ELSE 'hop-le' END AS status
FROM api.documents d
LEFT JOIN api.document_events r ON r.document_id = d.id AND r.kind = 'thu-hoi'
WHERE d.owner = current_setting('request.jwt.claims', true)::jsonb ->> 'preferred_username'
   OR ((current_setting('request.jwt.claims', true)::jsonb -> 'realm_access' -> 'roles') ?| array['mot-cua', 'cong-chuc', 'lanh-dao']
       AND d.ward_code = current_setting('request.jwt.claims', true)::jsonb ->> 'ward_code');
COMMENT ON VIEW api.document_list IS 'Giấy xác nhận đã cấp; người nộp hồ sơ thấy giấy của mình, ba vai của phường (một cửa, công chức, lãnh đạo) thấy giấy của phường mình';

-- Default privileges give app_user CRUD on new api tables: app_user only reads the view.
REVOKE ALL ON api.documents, api.document_events, api.document_list FROM app_user;
REVOKE ALL ON SEQUENCE api.document_events_seq_seq FROM app_user;
GRANT SELECT ON api.document_list TO app_user;
GRANT SELECT ON api.documents, api.document_events TO app_service;

REVOKE EXECUTE ON FUNCTION api.forbid_change(),
  api.document_event_hash(text, uuid, text, text, text, timestamptz),
  api.append_document_event(uuid, text, text, text, timestamptz),
  api.issue_document(jsonb), api.revoke_document(jsonb), api.verify_document(jsonb), api.verify_ledger() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.issue_document(jsonb), api.revoke_document(jsonb),
  api.verify_document(jsonb), api.verify_ledger() TO app_service;

NOTIFY pgrst, 'reload schema';
