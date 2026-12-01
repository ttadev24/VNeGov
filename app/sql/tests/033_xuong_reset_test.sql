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
SET LOCAL ROLE app_service;
DO $$ BEGIN
  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs1', 'Thủ tục thử', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs-khac', 'Thủ tục thử', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', 't.rs1', '{}', 'chuyen.vien'), ('quy-trinh', 't.rs1', '{}', 'chuyen.vien'),
    ('quy-tac', 't.rs1', '{}', 'chuyen.vien'), ('tri-thuc', 't.rs1', '{}', 'chuyen.vien'), ('thu-tuc', 't.rs1', '{}', 'chuyen.vien'),
    ('thu-tuc', 't.rs1', '{}', 'chuyen.vien'), ('quy-tac', 't.rs-khac', '{}', 'chuyen.vien');
  UPDATE api.drafts SET status = 'tra-ve', return_reason = 'Thiếu căn cứ'
  WHERE id = (SELECT id FROM api.drafts WHERE ref = 't.rs1' AND kind = 'quy-tac' ORDER BY id LIMIT 1);
  -- Only approve_draft may set approved_by, so the owner marks one draft approved here.
  RESET ROLE;
  UPDATE api.drafts SET status = 'da-duyet', approved_by = 'lanh.dao'
  WHERE id = (SELECT id FROM api.drafts WHERE ref = 't.rs1' AND kind = 'thu-tuc' ORDER BY id LIMIT 1);
  SET LOCAL ROLE app_service;
  PERFORM api.reset_service_draft('t.rs1');
  ASSERT (SELECT draft IS NULL AND status = 'xuat-ban' FROM api.services WHERE code = 't.rs1'), 'a published procedure keeps its row and loses its draft';
  ASSERT NOT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs1' AND kind <> 'tri-thuc' AND status <> 'da-duyet'), 'the nhap and tra-ve drafts are gone, thu-tuc included';
  ASSERT (SELECT count(*) FROM api.drafts WHERE ref = 't.rs1' AND status = 'da-duyet') = 1, 'an approved draft is kept';
  ASSERT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs-khac'), 'a draft of another procedure is untouched';
  ASSERT (SELECT draft IS NOT NULL FROM api.services WHERE code = 't.rs-khac'), 'another procedure keeps its draft';
  ASSERT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs1' AND kind = 'tri-thuc'), 'a knowledge draft is not part of the procedure';

  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs2', 'Thủ tục thử', '{}', 'bat-ky', 'nhap', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', 't.rs2', '{}', 'chuyen.vien'), ('quy-trinh', 't.rs2', '{}', 'chuyen.vien');
  UPDATE api.drafts SET status = 'tra-ve', return_reason = 'Thiếu căn cứ' WHERE ref = 't.rs2' AND kind = 'quy-trinh';
  PERFORM api.reset_service_draft('t.rs2');
  ASSERT NOT EXISTS (SELECT 1 FROM api.services WHERE code = 't.rs2'), 'a never-published procedure loses its row';
  ASSERT NOT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs2'), 'its drafts are gone too, tra-ve included';

  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs3', 'Thủ tục thử', '{}', 'bat-ky', 'nhap', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.rs3', '2099-01-01', '{}');
  PERFORM api.reset_service_draft('t.rs3');
  ASSERT (SELECT draft IS NULL FROM api.services WHERE code = 't.rs3'), 'a never-published procedure with a version waiting for its day keeps its row';
  ASSERT EXISTS (SELECT 1 FROM api.service_versions WHERE code = 't.rs3'), 'the waiting version stays';

  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs4', 'Thủ tục thử', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', 't.rs4', '{}', 'chuyen.vien'), ('quy-trinh', 't.rs4', '{}', 'chuyen.vien');
  UPDATE api.drafts SET status = 'cho-duyet' WHERE ref = 't.rs4' AND kind = 'quy-trinh';
  BEGIN PERFORM api.reset_service_draft('t.rs4');
    ASSERT false, 'a procedure with a part waiting for approval cannot be reset';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
  ASSERT (SELECT count(*) FROM api.drafts WHERE ref = 't.rs4') = 2, 'a refused reset deletes no draft';
  ASSERT (SELECT draft IS NOT NULL FROM api.services WHERE code = 't.rs4'), 'a refused reset keeps the draft';

  BEGIN PERFORM api.reset_service_draft('t.khong-co');
    ASSERT false, 'an unknown procedure is refused';
  EXCEPTION WHEN SQLSTATE 'P0404' THEN NULL; END;

  BEGIN DELETE FROM api.drafts WHERE ref = 't.rs4';
    ASSERT false, 'the BFF cannot delete drafts directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM api.services WHERE code = 't.rs4';
    ASSERT false, 'the BFF cannot delete procedures directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

DO $$ BEGIN
  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('e2e-reset-r1', 'Thủ tục thử', '{}', 'bat-ky', 'nhap', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('e2e-reset-r1', 'Điều 5', 'chuyen.vien', '[{"k":1}]'),
    ('t.rs-khac', 'Điều 5', 'chuyen.vien', '[{"k":1}]');
  INSERT INTO api.service_readings (id, service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by, applied_at)
  VALUES ('00000000-0000-4000-8000-000000000e01', 'e2e-reset-r1', 'form', 'a.pdf', repeat('a', 64), 1, 1, 1, 'm', '[]', '[]', 'chuyen.vien', now()),
    ('00000000-0000-4000-8000-000000000e02', 'e2e-reset-r1', 'form', 'b.pdf', repeat('b', 64), 1, 1, 1, 'm', '[]', '[]', 'chuyen.vien', NULL);
  PERFORM api.reset_service_draft('e2e-reset-r1');
  ASSERT (SELECT count(*) FROM api.rule_suggestions WHERE service_code = 'e2e-reset-r1') = 0, 'reset drops the AI rule suggestions';
  ASSERT (SELECT dismissed_at IS NOT NULL FROM api.service_readings WHERE id = '00000000-0000-4000-8000-000000000e02'), 'reset dismisses unapplied readings';
  ASSERT (SELECT dismissed_at IS NULL FROM api.service_readings WHERE id = '00000000-0000-4000-8000-000000000e01'), 'reset keeps applied readings untouched';
  ASSERT (SELECT count(*) FROM api.service_readings WHERE service_code = 'e2e-reset-r1') = 2, 'readings are never deleted';
  ASSERT (SELECT count(*) FROM api.rule_suggestions WHERE service_code = 't.rs-khac') = 1, 'another procedure keeps its suggestions';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.reset_service_draft('t.rs4'); ASSERT false, 'app_user must not reset a draft';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
