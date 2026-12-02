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

-- Bản thảo chung: quy tắc, thủ tục và bản sửa tri thức đi cùng một vòng duyệt (Quy trình duyet-ban-thao).
CREATE TABLE IF NOT EXISTS api.drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('quy-tac', 'thu-tuc', 'tri-thuc')),
  -- quy-tac and thu-tuc: the procedure code; tri-thuc: the KT id of the item being revised.
  ref text NOT NULL CHECK (ref <> ''),
  body jsonb NOT NULL,
  effective_from date,
  status text NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap', 'cho-duyet', 'tra-ve', 'da-duyet')),
  drafted_by text NOT NULL,
  approved_by text,
  return_reason text,
  process_instance_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_by IS NULL OR approved_by <> drafted_by),
  CHECK ((status = 'da-duyet') = (approved_by IS NOT NULL))
);
COMMENT ON TABLE api.drafts IS 'Bản thảo chờ Lãnh đạo Sở duyệt (quy tắc, thủ tục, tri thức); người duyệt khác người soạn';
CREATE INDEX IF NOT EXISTS drafts_status_idx ON api.drafts (status, updated_at);

-- Applies an approved draft and writes its ledger row in one transaction. The BFF checks the content first; this is the
-- second layer. p: draft_id, approved_by, content_hash, updated_at (the draft's updated_at as the BFF read and hashed it), today
-- (YYYY-MM-DD, the Vietnam date, used when a procedure draft has no effective_from). Returns {ref, seq, effective_from}: ref is the new KT id for tri-thuc, else the draft's ref.
-- Errors: P0403 the approver is the drafter (BFF answers 409); P0409 the draft is not awaiting approval, was edited after the BFF
-- read it, a newer procedure version is already in force, or the item was replaced meanwhile.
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
  END IF;

  UPDATE api.drafts x SET status = 'da-duyet', approved_by = p ->> 'approved_by', updated_at = ts WHERE x.id = d.id;
  RETURN jsonb_build_object('ref', out_ref, 'seq', out_seq, 'effective_from', from_day);
END $$;

-- BFF-only, like the other ledgers. The BFF moves a draft between nhap, cho-duyet and tra-ve; only approve_draft sets da-duyet and approved_by.
REVOKE ALL ON api.drafts FROM app_user;
-- A new draft is always 'nhap' with no approver (column defaults); the BFF cannot insert a row that is already approved.
REVOKE INSERT ON api.drafts FROM app_service;
GRANT SELECT ON api.drafts TO app_service;
GRANT INSERT (kind, ref, body, effective_from, drafted_by) ON api.drafts TO app_service;
GRANT UPDATE (body, effective_from, status, drafted_by, return_reason, process_instance_id, updated_at) ON api.drafts TO app_service;
REVOKE EXECUTE ON FUNCTION api.approve_draft(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.approve_draft(jsonb) TO app_service;

NOTIFY pgrst, 'reload schema';
