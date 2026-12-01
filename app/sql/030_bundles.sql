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
-- approve_draft giữ cùng thân với 021/028 cộng nhánh phiên bản; sửa một chỗ thì sửa các chỗ kia.
ALTER TABLE api.drafts ADD COLUMN IF NOT EXISTS bundle uuid;
CREATE INDEX IF NOT EXISTS drafts_bundle_idx ON api.drafts (bundle) WHERE bundle IS NOT NULL;

CREATE TABLE IF NOT EXISTS api.service_rule_versions (
  service_code text NOT NULL REFERENCES api.services (code),
  effective_from date NOT NULL,
  body jsonb NOT NULL,
  approved_by text NOT NULL,
  approved_seq bigint,
  PRIMARY KEY (service_code, effective_from)
);
COMMENT ON TABLE api.service_rule_versions IS 'Các bản quy tắc của một thủ tục theo ngày có hiệu lực; promote_due_parts chép bản đến hạn sang service_rules';

CREATE TABLE IF NOT EXISTS api.service_workflow_versions (
  service_code text NOT NULL REFERENCES api.services (code),
  effective_from date NOT NULL,
  body jsonb NOT NULL,
  approved_by text NOT NULL,
  draft_id uuid,
  approved_seq bigint,
  PRIMARY KEY (service_code, effective_from)
);
COMMENT ON TABLE api.service_workflow_versions IS 'Các bản quy trình của một thủ tục theo ngày có hiệu lực; promote_due_parts chép bản đến hạn sang service_workflows';

-- BFF-only, like api.service_workflows.
REVOKE ALL ON api.service_rule_versions FROM app_user;
GRANT SELECT ON api.service_rule_versions TO app_service;
REVOKE ALL ON api.service_workflow_versions FROM app_user;
GRANT SELECT ON api.service_workflow_versions TO app_service;

CREATE OR REPLACE FUNCTION api.approve_draft(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  d api.drafts;
  old_item api.knowledge_items;
  ts timestamptz := clock_timestamp();
  out_ref text;
  out_seq bigint;
  from_day date;
  today date := (p ->> 'today')::date;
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
  IF d.kind IN ('thu-tuc', 'quy-tac', 'quy-trinh') THEN
    from_day := coalesce(d.effective_from, today);
  END IF;
  IF d.kind = 'thu-tuc' THEN
    -- A version that is already in force and newer would hide this one at the next promotion.
    IF EXISTS (SELECT 1 FROM api.service_versions v WHERE v.code = d.ref AND v.effective_from > from_day AND v.effective_from <= today) THEN
      RAISE EXCEPTION 'Đã có phiên bản mới hơn của thủ tục % đang có hiệu lực', d.ref USING ERRCODE = 'P0409';
    END IF;
  END IF;

  IF d.kind = 'quy-trinh' AND EXISTS (SELECT 1 FROM api.service_workflow_versions v WHERE v.service_code = d.ref AND v.effective_from > from_day AND v.effective_from <= today) THEN
    RAISE EXCEPTION 'Đã có phiên bản mới hơn của quy trình % đang có hiệu lực', d.ref USING ERRCODE = 'P0409';
  END IF;

  IF d.kind = 'quy-tac' THEN
    IF EXISTS (SELECT 1 FROM api.service_rule_versions v WHERE v.service_code = d.ref AND v.effective_from > from_day AND v.effective_from <= today) THEN
      RAISE EXCEPTION 'Đã có phiên bản mới hơn của quy tắc % đang có hiệu lực', d.ref USING ERRCODE = 'P0409';
    END IF;
    IF from_day <= today THEN
      INSERT INTO api.service_rules (service_code, body, updated_by, updated_at)
      VALUES (d.ref, d.body, p ->> 'approved_by', ts)
      ON CONFLICT (service_code) DO UPDATE SET body = excluded.body, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    END IF;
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
  ELSIF d.kind = 'quy-tac' THEN
    INSERT INTO api.service_rule_versions (service_code, effective_from, body, approved_by, approved_seq)
    VALUES (d.ref, from_day, d.body, p ->> 'approved_by', out_seq)
    ON CONFLICT (service_code, effective_from) DO UPDATE SET body = excluded.body, approved_by = excluded.approved_by, approved_seq = excluded.approved_seq;
  ELSIF d.kind = 'quy-trinh' THEN
    INSERT INTO api.service_workflow_versions (service_code, effective_from, body, approved_by, draft_id, approved_seq)
    VALUES (d.ref, from_day, d.body, p ->> 'approved_by', d.id, out_seq)
    ON CONFLICT (service_code, effective_from) DO UPDATE SET body = excluded.body, approved_by = excluded.approved_by,
      draft_id = excluded.draft_id, approved_seq = excluded.approved_seq;
    IF from_day <= today THEN
      INSERT INTO api.service_workflows (service_code, body, approved_by, approved_at, draft_id, approved_seq)
      VALUES (d.ref, d.body, p ->> 'approved_by', ts, d.id, out_seq)
      ON CONFLICT (service_code) DO UPDATE SET body = excluded.body, approved_by = excluded.approved_by, approved_at = excluded.approved_at,
        draft_id = excluded.draft_id, approved_seq = excluded.approved_seq;
    END IF;
  END IF;

  UPDATE api.drafts x SET status = 'da-duyet', approved_by = p ->> 'approved_by', updated_at = ts WHERE x.id = d.id;
  RETURN jsonb_build_object('ref', out_ref, 'seq', out_seq, 'effective_from', from_day);
END $$;

-- p = {today}. Copies the newest due version of each part over the live row when the body differs.
CREATE OR REPLACE FUNCTION api.promote_due_parts(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  today date := (p ->> 'today')::date;
  ts timestamptz := clock_timestamp();
  r_codes text[];
  w_codes text[];
BEGIN
  WITH due AS (
    SELECT DISTINCT ON (v.service_code) v.service_code, v.body, v.approved_by
    FROM api.service_rule_versions v WHERE v.effective_from <= today
    ORDER BY v.service_code, v.effective_from DESC
  ), up AS (
    INSERT INTO api.service_rules (service_code, body, updated_by, updated_at)
    SELECT service_code, body, approved_by, ts FROM due
    ON CONFLICT (service_code) DO UPDATE SET body = excluded.body, updated_by = excluded.updated_by, updated_at = excluded.updated_at
    WHERE api.service_rules.body IS DISTINCT FROM excluded.body
    RETURNING service_code
  ) SELECT coalesce(array_agg(service_code ORDER BY service_code), '{}') INTO r_codes FROM up;

  WITH due AS (
    SELECT DISTINCT ON (v.service_code) v.service_code, v.body, v.approved_by, v.draft_id, v.approved_seq
    FROM api.service_workflow_versions v WHERE v.effective_from <= today
    ORDER BY v.service_code, v.effective_from DESC
  ), up AS (
    INSERT INTO api.service_workflows (service_code, body, approved_by, approved_at, draft_id, approved_seq)
    SELECT service_code, body, approved_by, ts, draft_id, approved_seq FROM due
    ON CONFLICT (service_code) DO UPDATE SET body = excluded.body, approved_by = excluded.approved_by, approved_at = excluded.approved_at,
      draft_id = excluded.draft_id, approved_seq = excluded.approved_seq
    WHERE api.service_workflows.body IS DISTINCT FROM excluded.body
    RETURNING service_code
  ) SELECT coalesce(array_agg(service_code ORDER BY service_code), '{}') INTO w_codes FROM up;

  RETURN jsonb_build_object('rules', to_jsonb(r_codes), 'workflows', to_jsonb(w_codes));
END $$;
REVOKE EXECUTE ON FUNCTION api.promote_due_parts(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.promote_due_parts(jsonb) TO app_service;

-- submitBundle tags the drafts it sends; 021 granted only the columns the single-draft flow needed.
GRANT UPDATE (bundle) ON api.drafts TO app_service;

NOTIFY pgrst, 'reload schema';
