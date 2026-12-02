-- ============================================================================
-- VNeGov — Trợ Lý Thủ Tục Số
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

CREATE TABLE IF NOT EXISTS api.approval_events (
  seq bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('tra-loi', 'quy-tac', 'thu-tuc', 'tri-thuc')),
  ref text NOT NULL,
  content_hash text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  drafted_by text NOT NULL,
  approved_by text NOT NULL,
  at timestamptz NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL,
  CHECK (drafted_by <> approved_by)
);
COMMENT ON TABLE api.approval_events IS 'Sổ duyệt chỉ thêm: mỗi lần Lãnh đạo Sở duyệt một nội dung, nối chuỗi băm SHA-256; người duyệt khác người soạn';

-- Own trigger function: this file does not depend on the name or the file that defines any other forbid_change.
CREATE OR REPLACE FUNCTION api.forbid_approval_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only: % on api.% is not allowed', TG_OP, TG_TABLE_NAME;
END $$;
DROP TRIGGER IF EXISTS append_only ON api.approval_events;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON api.approval_events FOR EACH ROW EXECUTE FUNCTION api.forbid_approval_change();
DROP TRIGGER IF EXISTS append_only_truncate ON api.approval_events;
CREATE TRIGGER append_only_truncate BEFORE TRUNCATE ON api.approval_events FOR EACH STATEMENT EXECUTE FUNCTION api.forbid_approval_change();

CREATE OR REPLACE FUNCTION api.approval_event_hash(prev text, kind text, ref text, content_hash text, drafted_by text, approved_by text, at timestamptz)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', prev, kind, ref, content_hash, drafted_by, approved_by,
    to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')), 'UTF8')), 'hex')
$$;

-- Appends one chained event and returns its seq. Internal: only the definer functions in this schema call it.
CREATE OR REPLACE FUNCTION api.append_approval_event(p jsonb) RETURNS bigint
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  prev text;
  ts timestamptz := coalesce((p ->> 'at')::timestamptz, clock_timestamp());
  new_seq bigint;
BEGIN
  -- Serialises writers so seq order equals chain order.
  PERFORM pg_advisory_xact_lock(hashtext('approval_events'));
  SELECT e.hash INTO prev FROM api.approval_events e ORDER BY e.seq DESC LIMIT 1;
  prev := coalesce(prev, repeat('0', 64));
  INSERT INTO api.approval_events (kind, ref, content_hash, drafted_by, approved_by, at, prev_hash, hash)
  VALUES (p ->> 'kind', p ->> 'ref', p ->> 'content_hash', p ->> 'drafted_by', p ->> 'approved_by', ts, prev,
          api.approval_event_hash(prev, p ->> 'kind', p ->> 'ref', p ->> 'content_hash', p ->> 'drafted_by', p ->> 'approved_by', ts))
  RETURNING seq INTO new_seq;
  RETURN new_seq;
END $$;

CREATE OR REPLACE FUNCTION api.verify_ledger() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  e api.approval_events;
  prev text := repeat('0', 64);
  n bigint := 0;
BEGIN
  FOR e IN SELECT * FROM api.approval_events ORDER BY seq LOOP
    n := n + 1;
    IF e.prev_hash <> prev OR e.hash <> api.approval_event_hash(e.prev_hash, e.kind, e.ref, e.content_hash, e.drafted_by, e.approved_by, e.at) THEN
      RETURN jsonb_build_object('ok', false, 'events', n, 'first_broken_seq', e.seq);
    END IF;
    prev := e.hash;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'events', n, 'first_broken_seq', NULL);
END $$;

-- p: question_id, approved_by, title, answer, citations, service_code (optional), content_hash.
-- content_hash is the SHA-256 of {title, answer, citations, service_code} of the item, keys sorted at every depth (knowledge.js approvedHash);
-- the KT id and the time are not in it, they sit in the ledger row as ref and at.
-- Needs api.questions (018). A second approval of the same question returns the existing KT id and writes nothing.
-- The approver may not be the drafter: ERRCODE P0403 (the BFF answers 409).
CREATE OR REPLACE FUNCTION api.approve_answer(p jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  q api.questions;
  kid text;
  ts timestamptz;
BEGIN
  SELECT * INTO q FROM api.questions x WHERE x.id = (p ->> 'question_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy câu hỏi %', p ->> 'question_id';
  END IF;
  IF q.status <> 'cho-duyet' THEN
    IF q.knowledge_id IS NULL THEN
      RAISE EXCEPTION 'Câu hỏi % chưa ở trạng thái chờ duyệt', p ->> 'question_id';
    END IF;
    RETURN q.knowledge_id;
  END IF;
  IF q.drafted_by = p ->> 'approved_by' THEN
    RAISE EXCEPTION 'Người duyệt không được là người soạn' USING ERRCODE = 'P0403';
  END IF;
  ts := clock_timestamp();
  kid := api.next_knowledge_id();
  INSERT INTO api.knowledge_items (id, title, answer, citations, service_code, drafted_by, approved_by, approved_at)
  VALUES (kid, p ->> 'title', p ->> 'answer', p -> 'citations', p ->> 'service_code', q.drafted_by, p ->> 'approved_by', ts);
  UPDATE api.questions x SET status = 'da-tra-loi', knowledge_id = kid, answered_at = ts
  WHERE x.id = q.id OR x.merged_into = q.id;
  PERFORM api.append_approval_event(jsonb_build_object('kind', 'tra-loi', 'ref', kid, 'content_hash', p ->> 'content_hash',
    'drafted_by', q.drafted_by, 'approved_by', p ->> 'approved_by', 'at', ts));
  RETURN kid;
END $$;

-- BFF-only, like the other ledgers: users never reach it through PostgREST.
REVOKE ALL ON api.approval_events FROM app_user;
REVOKE ALL ON SEQUENCE api.approval_events_seq_seq FROM app_user;
GRANT SELECT ON api.approval_events TO app_service;
REVOKE EXECUTE ON FUNCTION api.forbid_approval_change(), api.approval_event_hash(text, text, text, text, text, text, timestamptz),
  api.append_approval_event(jsonb), api.verify_ledger(), api.approve_answer(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.verify_ledger(), api.approve_answer(jsonb) TO app_service;

NOTIFY pgrst, 'reload schema';
