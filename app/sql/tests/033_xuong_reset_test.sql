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
BEGIN;
SET LOCAL ROLE app_service;
DO $$ BEGIN
  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs1', 'Thủ tục thử', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', 't.rs1', '{}', 'chuyen.vien'), ('quy-trinh', 't.rs1', '{}', 'chuyen.vien'),
    ('quy-tac', 't.rs1', '{}', 'chuyen.vien'), ('tri-thuc', 't.rs1', '{}', 'chuyen.vien');
  UPDATE api.drafts SET status = 'tra-ve', return_reason = 'Thiếu căn cứ'
  WHERE id = (SELECT id FROM api.drafts WHERE ref = 't.rs1' AND kind = 'quy-tac' ORDER BY id LIMIT 1);
  PERFORM api.reset_service_draft('t.rs1');
  ASSERT (SELECT draft IS NULL AND status = 'xuat-ban' FROM api.services WHERE code = 't.rs1'), 'a published procedure keeps its row and loses its draft';
  ASSERT NOT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs1' AND kind <> 'tri-thuc'), 'the nhap and tra-ve drafts are gone';
  ASSERT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs1' AND kind = 'tri-thuc'), 'a knowledge draft is not part of the procedure';

  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft) VALUES ('t.rs2', 'Thủ tục thử', '{}', 'bat-ky', 'nhap', 'chuyen.vien', '{"name":"Bản đang soạn"}');
  INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', 't.rs2', '{}', 'chuyen.vien');
  PERFORM api.reset_service_draft('t.rs2');
  ASSERT NOT EXISTS (SELECT 1 FROM api.services WHERE code = 't.rs2'), 'a never-published procedure loses its row';
  ASSERT NOT EXISTS (SELECT 1 FROM api.drafts WHERE ref = 't.rs2'), 'its drafts are gone too';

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

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.reset_service_draft('t.rs4'); ASSERT false, 'app_user must not reset a draft';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
