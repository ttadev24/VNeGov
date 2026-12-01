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
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('t.bd', 'Thử gói', '{}', 'bat-ky', 'xuat-ban', 'seed');
INSERT INTO api.service_rules (service_code, body, updated_by, updated_at) VALUES ('t.bd', '{"v":"cu"}', 'seed', now());
INSERT INTO api.service_workflows (service_code, body, approved_by, approved_at) VALUES ('t.bd', '{"v":"cu"}', 'seed', now());
INSERT INTO api.drafts (id, kind, ref, body, status, drafted_by, effective_from) VALUES
  ('00000000-0000-4000-8000-000000000c01', 'quy-tac', 't.bd', '{"v":"moi"}', 'cho-duyet', 'chuyen.vien', '2026-12-01'),
  ('00000000-0000-4000-8000-000000000c02', 'quy-trinh', 't.bd', '{"v":"moi"}', 'cho-duyet', 'chuyen.vien', '2026-12-01');

SET LOCAL ROLE app_service;
DO $$ DECLARE r jsonb; did uuid; BEGIN
  FOREACH did IN ARRAY ARRAY['00000000-0000-4000-8000-000000000c01', '00000000-0000-4000-8000-000000000c02']::uuid[] LOOP
    r := api.approve_draft(jsonb_build_object('draft_id', did, 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE drafts.id = did),
      'approved_by', 'lanh.dao', 'content_hash', repeat('a', 64), 'today', '2026-11-20'));
    ASSERT r ->> 'effective_from' = '2026-12-01', 'the dated approval reports its day';
  END LOOP;
  ASSERT (SELECT count(*) FROM api.service_rule_versions WHERE service_code = 't.bd' AND effective_from = '2026-12-01') = 1, 'rule version row written';
  ASSERT (SELECT count(*) FROM api.service_workflow_versions WHERE service_code = 't.bd' AND effective_from = '2026-12-01') = 1, 'workflow version row written';
  ASSERT (SELECT body ->> 'v' FROM api.service_rules WHERE service_code = 't.bd') = 'cu', 'future rules do not replace the live ones';
  ASSERT (SELECT body ->> 'v' FROM api.service_workflows WHERE service_code = 't.bd') = 'cu', 'future workflow does not replace the live one';

  r := api.promote_due_parts('{"today":"2026-11-30"}');
  ASSERT r = '{"rules":[],"workflows":[]}'::jsonb, 'nothing is due on 30/11';
  r := api.promote_due_parts('{"today":"2026-12-01"}');
  ASSERT r = '{"rules":["t.bd"],"workflows":["t.bd"]}'::jsonb, 'both parts promoted on 01/12';
  ASSERT (SELECT body ->> 'v' FROM api.service_rules WHERE service_code = 't.bd') = 'moi', 'rules promoted';
  ASSERT (SELECT body ->> 'v' FROM api.service_workflows WHERE service_code = 't.bd') = 'moi', 'workflow promoted';
  r := api.promote_due_parts('{"today":"2026-12-01"}');
  ASSERT r = '{"rules":[],"workflows":[]}'::jsonb, 'a second run changes nothing';
END $$;

-- an undated rule draft still applies at once
RESET ROLE;
INSERT INTO api.drafts (id, kind, ref, body, status, drafted_by) VALUES ('00000000-0000-4000-8000-000000000c03', 'quy-tac', 't.bd', '{"v":"ngay"}', 'cho-duyet', 'chuyen.vien');
SET LOCAL ROLE app_service;
DO $$ BEGIN
  PERFORM api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000c03', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000c03'),
    'approved_by', 'lanh.dao', 'content_hash', repeat('b', 64), 'today', '2026-12-02'));
  ASSERT (SELECT body ->> 'v' FROM api.service_rules WHERE service_code = 't.bd') = 'ngay', 'an undated rule draft applies now';
END $$;

-- C1: the BFF can tag a draft with its bundle
RESET ROLE;
INSERT INTO api.drafts (id, kind, ref, body, status, drafted_by) VALUES ('00000000-0000-4000-8000-000000000c04', 'quy-tac', 't.bd', '{"v":"x"}', 'nhap', 'chuyen.vien');
SET LOCAL ROLE app_service;
DO $$ BEGIN
  UPDATE api.drafts SET bundle = '00000000-0000-4000-8000-0000000000b1' WHERE id = '00000000-0000-4000-8000-000000000c04';
  ASSERT (SELECT bundle FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000c04') IS NOT NULL, 'app_service can set drafts.bundle';
END $$;

-- T1-guard: a newer version already in force blocks an older rule or workflow approval
RESET ROLE;
INSERT INTO api.service_rule_versions (service_code, effective_from, body, approved_by) VALUES ('t.bd', '2026-01-01', '{}', 'seed');
INSERT INTO api.service_workflow_versions (service_code, effective_from, body, approved_by) VALUES ('t.bd', '2026-01-01', '{}', 'seed');
INSERT INTO api.drafts (id, kind, ref, body, status, drafted_by, effective_from) VALUES
  ('00000000-0000-4000-8000-000000000c05', 'quy-tac', 't.bd', '{"v":"cu"}', 'cho-duyet', 'chuyen.vien', '2025-06-01'),
  ('00000000-0000-4000-8000-000000000c06', 'quy-trinh', 't.bd', '{"v":"cu"}', 'cho-duyet', 'chuyen.vien', '2025-06-01');
SET LOCAL ROLE app_service;
DO $$ DECLARE did uuid; BEGIN
  FOREACH did IN ARRAY ARRAY['00000000-0000-4000-8000-000000000c05', '00000000-0000-4000-8000-000000000c06']::uuid[] LOOP
    BEGIN
      PERFORM api.approve_draft(jsonb_build_object('draft_id', did, 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE drafts.id = did),
        'approved_by', 'lanh.dao', 'content_hash', repeat('c', 64), 'today', '2026-12-02'));
      ASSERT false, 'an older part must not be approved over a newer one in force';
    EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  END LOOP;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_rule_versions; ASSERT false, 'rule versions are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.service_workflow_versions; ASSERT false, 'workflow versions are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM api.promote_due_parts('{"today":"2099-01-01"}'); ASSERT false, 'promotion is BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
