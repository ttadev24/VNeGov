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
BEGIN;
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('t.dr', 'Thử bản thảo', '{"v":0}', 'bat-ky', 'xuat-ban', 'seed');
INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at)
VALUES ('KT-9101', 'Hỏi cũ', 'Đáp cũ', '[]', 'chuyen.vien', 'lanh.dao', now());
INSERT INTO api.drafts (id, kind, ref, body, effective_from, status, drafted_by) VALUES
  ('00000000-0000-4000-8000-000000000a01', 'quy-tac', 't.dr', '{"service":"t.dr","rules":[]}', NULL, 'cho-duyet', 'chuyen.vien'),
  ('00000000-0000-4000-8000-000000000a02', 'thu-tuc', 't.dr', '{"identifier":"t.dr","v":2}', '2099-01-01', 'cho-duyet', 'chuyen.vien'),
  ('00000000-0000-4000-8000-000000000a03', 'tri-thuc', 'KT-9101', '{"title":"Hỏi mới","text":"Đáp mới","serviceCode":"t.dr"}', NULL, 'cho-duyet', 'chuyen.vien'),
  ('00000000-0000-4000-8000-000000000a04', 'quy-tac', 't.dr', '{}', NULL, 'nhap', 'chuyen.vien'),
  ('00000000-0000-4000-8000-000000000a05', 'quy-tac', 't.dr', '{}', NULL, 'cho-duyet', 'chuyen.vien'),
  ('00000000-0000-4000-8000-000000000a06', 'quy-tac', 't.dr', '{}', NULL, 'cho-duyet', 'chuyen.vien'),
  ('00000000-0000-4000-8000-000000000a07', 'thu-tuc', 't.dr', '{"identifier":"t.dr","v":3}', '2026-01-01', 'cho-duyet', 'chuyen.vien');
INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.dr', '2026-06-01', '{"v":1}');

SET LOCAL ROLE app_service;
DO $$ DECLARE r jsonb; n bigint; kid text; BEGIN
  n := (SELECT count(*) FROM api.approval_events);

  r := api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a01', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a01'), 'approved_by', 'lanh.dao',
    'content_hash', repeat('a', 64), 'today', '2026-11-13'));
  ASSERT r ->> 'ref' = 't.dr', 'a rule draft keeps its ref';
  ASSERT (SELECT body ->> 'service' FROM api.service_rules WHERE service_code = 't.dr') = 't.dr', 'the rule set is stored';
  ASSERT (SELECT updated_by FROM api.service_rules WHERE service_code = 't.dr') = 'lanh.dao';
  ASSERT (SELECT count(*) FROM api.approval_events) = n + 1, 'one ledger row per approval';
  ASSERT (SELECT kind || '/' || ref || '/' || drafted_by || '/' || approved_by FROM api.approval_events ORDER BY seq DESC LIMIT 1) = 'quy-tac/t.dr/chuyen.vien/lanh.dao';
  ASSERT (SELECT status || '/' || approved_by FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a01') = 'da-duyet/lanh.dao';

  r := api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a02', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a02'), 'approved_by', 'lanh.dao',
    'content_hash', repeat('b', 64), 'today', '2026-11-13'));
  ASSERT (r ->> 'effective_from')::date = '2099-01-01', 'a dated procedure keeps its day';
  ASSERT (SELECT jsonld ->> 'v' FROM api.service_versions WHERE code = 't.dr' AND effective_from = '2099-01-01') = '2', 'the version row is written';
  ASSERT (SELECT approved_seq FROM api.service_versions WHERE code = 't.dr' AND effective_from = '2099-01-01') = (r ->> 'seq')::bigint, 'the version points at its ledger row';
  ASSERT (SELECT jsonld ->> 'v' FROM api.services WHERE code = 't.dr') = '0', 'the database function never publishes; the BFF does';

  r := api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a03', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a03'), 'approved_by', 'lanh.dao',
    'content_hash', repeat('c', 64), 'today', '2026-11-13', 'citations', '[{"kind":"service","id":"t.dr"}]'::jsonb));
  kid := r ->> 'ref';
  ASSERT kid ~ '^KT-[0-9]{4,6}$' AND kid <> 'KT-9101', 'a revision gets a new KT id: ' || kid;
  ASSERT (SELECT replaced_by FROM api.knowledge_items WHERE id = 'KT-9101') = kid, 'the old item points at the new one';
  ASSERT (SELECT title || '/' || answer || '/' || drafted_by || '/' || approved_by FROM api.knowledge_items WHERE id = kid) = 'Hỏi mới/Đáp mới/chuyen.vien/lanh.dao';
  ASSERT (SELECT ref FROM api.approval_events ORDER BY seq DESC LIMIT 1) = kid, 'the ledger names the new item';
  ASSERT (api.verify_ledger() ->> 'ok')::bool, 'chain is intact';

  BEGIN PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a05', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a05'), 'approved_by', 'chuyen.vien',
      'content_hash', repeat('d', 64), 'today', '2026-11-13'));
    ASSERT false, 'the drafter cannot approve';
  EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
  BEGIN PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a04', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a04'), 'approved_by', 'lanh.dao',
      'content_hash', repeat('e', 64), 'today', '2026-11-13'));
    ASSERT false, 'a draft that was not submitted cannot be approved';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  BEGIN PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a01', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a01'), 'approved_by', 'lanh.dao.khac',
      'content_hash', repeat('f', 64), 'today', '2026-11-13'));
    ASSERT false, 'an approved draft cannot be approved again';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  BEGIN PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a06', 'approved_by', 'lanh.dao',
      'updated_at', '2020-01-01T00:00:00Z', 'content_hash', repeat('1', 64), 'today', '2026-11-13'));
    ASSERT false, 'a draft edited after the BFF read it is refused';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  BEGIN PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a06', 'approved_by', 'lanh.dao',
      'content_hash', repeat('1', 64), 'today', '2026-11-13'));
    ASSERT false, 'a missing updated_at is refused too';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  BEGIN PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000a07', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a07'), 'approved_by', 'lanh.dao',
      'content_hash', repeat('2', 64), 'today', '2026-11-13'));
    ASSERT false, 'a procedure dated before the version already in force is refused';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  ASSERT (SELECT count(*) FROM api.approval_events) = n + 3, 'refused approvals write no event';
  ASSERT (SELECT count(*) FROM api.service_versions WHERE code = 't.dr' AND effective_from = '2026-01-01') = 0, 'a refused procedure writes no version';
  ASSERT (SELECT status FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000a05') = 'cho-duyet', 'a refused approval changes nothing';

  BEGIN UPDATE api.drafts SET status = 'da-duyet' WHERE id = '00000000-0000-4000-8000-000000000a04';
    ASSERT false, 'the BFF cannot mark a draft approved without an approver';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.drafts (kind, ref, body, drafted_by, approved_by) VALUES ('quy-tac', 'x', '{}', 'a', 'b');
    ASSERT false, 'the BFF cannot insert a draft that has an approver';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.drafts (kind, ref, body, drafted_by, status) VALUES ('quy-tac', 'x', '{}', 'a', 'da-duyet');
    ASSERT false, 'the BFF cannot insert a draft that is already approved';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', 'x', '{}', 'a');
  ASSERT (SELECT status FROM api.drafts WHERE ref = 'x') = 'nhap', 'a new draft starts as nhap';
  BEGIN UPDATE api.drafts SET approved_by = 'x' WHERE id = '00000000-0000-4000-8000-000000000a04';
    ASSERT false, 'the BFF cannot set approved_by';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.drafts; ASSERT false, 'drafts are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM api.approve_draft('{}'); ASSERT false, 'app_user must not approve';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
  BEGIN INSERT INTO api.drafts (kind, ref, body, status, drafted_by, approved_by) VALUES ('quy-tac', 'x', '{}', 'da-duyet', 'a', 'a');
    ASSERT false, 'four eyes in the table';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.drafts (kind, ref, body, status, drafted_by) VALUES ('khac', 'x', '{}', 'nhap', 'a'); ASSERT false, 'kind';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.drafts (kind, ref, body, status, drafted_by) VALUES ('quy-tac', 'x', '{}', 'xong', 'a'); ASSERT false, 'status';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
