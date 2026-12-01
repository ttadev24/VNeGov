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
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('t.wf', 'Thử quy trình', '{}', 'bat-ky', 'xuat-ban', 'seed');
INSERT INTO api.drafts (id, kind, ref, body, status, drafted_by)
VALUES ('00000000-0000-4000-8000-000000000b01', 'quy-trinh', 't.wf', '{"steps":[{"id":"b1"}]}', 'cho-duyet', 'chuyen.vien');

SET LOCAL ROLE app_service;
DO $$ DECLARE r jsonb; BEGIN
  BEGIN INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-trinh', 't.wf', '{}', 'chuyen.vien');
    ASSERT false, 'a second open workflow draft for one procedure is refused';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  r := api.approve_draft(jsonb_build_object('draft_id', '00000000-0000-4000-8000-000000000b01', 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE id = '00000000-0000-4000-8000-000000000b01'),
    'approved_by', 'lanh.dao', 'content_hash', repeat('a', 64), 'today', '2026-11-18'));
  ASSERT (SELECT body FROM api.service_workflows WHERE service_code = 't.wf') = '{"steps":[{"id":"b1"}]}'::jsonb, 'the workflow is stored as drafted';
  ASSERT (SELECT approved_seq FROM api.service_workflows WHERE service_code = 't.wf') = (r ->> 'seq')::bigint, 'the workflow points at its ledger row';
  ASSERT (SELECT approved_by || '/' || draft_id FROM api.service_workflows WHERE service_code = 't.wf') = 'lanh.dao/00000000-0000-4000-8000-000000000b01';
  ASSERT (SELECT kind || '/' || ref FROM api.approval_events ORDER BY seq DESC LIMIT 1) = 'quy-trinh/t.wf', 'the ledger records the approval';

  -- once approved, a new draft for the same procedure may open; approving it replaces the row.
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-trinh', 't.wf', '{"steps":[{"id":"b2"}]}', 'chuyen.vien');
  UPDATE api.drafts SET status = 'cho-duyet' WHERE ref = 't.wf' AND status = 'nhap';
  r := api.approve_draft(jsonb_build_object('draft_id', (SELECT id FROM api.drafts WHERE ref = 't.wf' AND status = 'cho-duyet'), 'updated_at', (SELECT updated_at::text FROM api.drafts WHERE ref = 't.wf' AND status = 'cho-duyet'),
    'approved_by', 'lanh.dao', 'content_hash', repeat('b', 64), 'today', '2026-11-18'));
  ASSERT (SELECT count(*) FROM api.service_workflows WHERE service_code = 't.wf') = 1, 'one workflow row per procedure';
  ASSERT (SELECT body -> 'steps' -> 0 ->> 'id' FROM api.service_workflows WHERE service_code = 't.wf') = 'b2', 'the newer approval replaces the body';

  INSERT INTO api.workflow_sources (sha256, name, lines, created_by) VALUES (repeat('c', 64), 'quy-trinh.docx', '[]', 'chuyen.vien');
  BEGIN INSERT INTO api.workflow_sources (sha256, name, lines, created_by) VALUES ('khong-phai-bam', 'x', '[]', 'chuyen.vien');
    ASSERT false, 'sha256 must be a 64-char hex digest';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_workflows; ASSERT false, 'workflows are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.workflow_sources; ASSERT false, 'workflow sources are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
