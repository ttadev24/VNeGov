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

-- Quy trình phác từ tài liệu (Quy trình phac-quy-trinh): tệp nguồn, bản thảo và bản đã duyệt của từng thủ tục.
CREATE TABLE IF NOT EXISTS api.workflow_sources (
  sha256 text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  name text NOT NULL,
  lines jsonb NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE api.workflow_sources IS 'Tệp nguồn đã dùng để phác quy trình (băm SHA-256) và các dòng đã đọc, để dẫn nguồn từng bước';

CREATE TABLE IF NOT EXISTS api.service_workflows (
  service_code text PRIMARY KEY REFERENCES api.services (code),
  body jsonb NOT NULL,
  approved_by text NOT NULL,
  approved_at timestamptz NOT NULL,
  draft_id uuid,
  approved_seq bigint
);
COMMENT ON TABLE api.service_workflows IS 'Quy trình đã được Lãnh đạo Sở duyệt của từng thủ tục; approve_draft ghi đè khi duyệt bản mới';

-- BFF-only, like api.service_readings.
REVOKE ALL ON api.workflow_sources FROM app_user;
GRANT SELECT, INSERT ON api.workflow_sources TO app_service;
REVOKE ALL ON api.service_workflows FROM app_user;
GRANT SELECT ON api.service_workflows TO app_service;

ALTER TABLE api.drafts DROP CONSTRAINT IF EXISTS drafts_kind_check, DROP CONSTRAINT IF EXISTS drafts_kind_allowed,
  ADD CONSTRAINT drafts_kind_allowed CHECK (kind IN ('quy-tac', 'thu-tuc', 'tri-thuc', 'quy-trinh'));
ALTER TABLE api.approval_events DROP CONSTRAINT IF EXISTS approval_events_kind_check, DROP CONSTRAINT IF EXISTS approval_events_kind_allowed,
  ADD CONSTRAINT approval_events_kind_allowed CHECK (kind IN ('tra-loi', 'quy-tac', 'thu-tuc', 'tri-thuc', 'quy-trinh'));

-- One open sketch per procedure.
CREATE UNIQUE INDEX IF NOT EXISTS drafts_one_open_workflow ON api.drafts (ref) WHERE kind = 'quy-trinh' AND status <> 'da-duyet';

-- Same body as 021_drafts.sql plus the quy-trinh branch; keep the two in step.
CREATE OR REPLACE FUNCTION api.approve_draft(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  d api.drafts;
  old_item api.knowledge_items;
  ts timestamptz := clock_timestamp();
  out_ref text;
  out_seq bigint;
  from_day date;
BEGIN
  SELECT * INTO d FROM api.drafts x WHERE x.id = (p ->> 'draft_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy bản thảo %', p ->> 'draft_id';
  END IF;
  IF d.status <> 'cho-duyet' THEN
    RAISE EXCEPTION 'Bản thảo % chưa chờ duyệt', d.id USING ERRCODE = 'P0409';
  END IF;
  IF d.drafted_by = p ->> 'approved_by' THEN
    RAISE EXCEPTION 'Người duyệt không được là người soạn' USING ERRCODE = 'P0403';
  END IF;
  -- The body the BFF checked, hashed and (for a procedure) published is the body applied here.
  IF d.updated_at IS DISTINCT FROM (p ->> 'updated_at')::timestamptz THEN
    RAISE EXCEPTION 'Bản thảo % đã được sửa sau khi đọc', d.id USING ERRCODE = 'P0409';
  END IF;
  out_ref := d.ref;
  IF d.kind = 'thu-tuc' THEN
    from_day := coalesce(d.effective_from, (p ->> 'today')::date);
    -- A version that is already in force and newer would hide this one at the next promotion.
    IF EXISTS (SELECT 1 FROM api.service_versions v WHERE v.code = d.ref AND v.effective_from > from_day AND v.effective_from <= (p ->> 'today')::date) THEN
      RAISE EXCEPTION 'Đã có phiên bản mới hơn của thủ tục % đang có hiệu lực', d.ref USING ERRCODE = 'P0409';
    END IF;
  END IF;

  IF d.kind = 'quy-tac' THEN
    INSERT INTO api.service_rules (service_code, body, updated_by, updated_at)
    VALUES (d.ref, d.body, p ->> 'approved_by', ts)
    ON CONFLICT (service_code) DO UPDATE SET body = excluded.body, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  ELSIF d.kind = 'tri-thuc' THEN
    SELECT * INTO old_item FROM api.knowledge_items k WHERE k.id = d.ref FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Không tìm thấy mục tri thức %', d.ref;
    END IF;
    IF old_item.replaced_by IS NOT NULL THEN
      RAISE EXCEPTION 'Mục tri thức % đã được thay bằng %', d.ref, old_item.replaced_by USING ERRCODE = 'P0409';
    END IF;
    out_ref := api.next_knowledge_id();
    INSERT INTO api.knowledge_items (id, title, answer, citations, service_code, drafted_by, approved_by, approved_at)
    VALUES (out_ref, d.body ->> 'title', d.body ->> 'text', coalesce(p -> 'citations', '[]'::jsonb), d.body ->> 'serviceCode', d.drafted_by, p ->> 'approved_by', ts);
    UPDATE api.knowledge_items k SET replaced_by = out_ref WHERE k.id = d.ref;
  END IF;

  out_seq := api.append_approval_event(jsonb_build_object('kind', d.kind, 'ref', out_ref, 'content_hash', p ->> 'content_hash',
    'drafted_by', d.drafted_by, 'approved_by', p ->> 'approved_by', 'at', ts));

  IF d.kind = 'thu-tuc' THEN
    INSERT INTO api.service_versions (code, effective_from, jsonld, approved_seq)
    VALUES (d.ref, from_day, d.body, out_seq)
    ON CONFLICT (code, effective_from) DO UPDATE SET jsonld = excluded.jsonld, approved_seq = excluded.approved_seq;
  ELSIF d.kind = 'quy-trinh' THEN
    INSERT INTO api.service_workflows (service_code, body, approved_by, approved_at, draft_id, approved_seq)
    VALUES (d.ref, d.body, p ->> 'approved_by', ts, d.id, out_seq)
    ON CONFLICT (service_code) DO UPDATE SET body = excluded.body, approved_by = excluded.approved_by, approved_at = excluded.approved_at,
      draft_id = excluded.draft_id, approved_seq = excluded.approved_seq;
  END IF;

  UPDATE api.drafts x SET status = 'da-duyet', approved_by = p ->> 'approved_by', updated_at = ts WHERE x.id = d.id;
  RETURN jsonb_build_object('ref', out_ref, 'seq', out_seq, 'effective_from', from_day);
END $$;

-- CREATE OR REPLACE keeps the grants from 021_drafts.sql.
NOTIFY pgrst, 'reload schema';
