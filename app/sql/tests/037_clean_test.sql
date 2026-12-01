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
CREATE TEMP TABLE clean_test_ledger AS SELECT count(*) AS n FROM api.approval_events;
-- Run by scripts/test-sql.sh as: the part above "-- CLEAN", then e2e/lib/clean.sql (which opens its own transaction), then the part below.
-- Nothing here is rolled back, so every row this test makes is either removed by the clean-up or removed at the end.
-- The test makes its own procedures (a CI database has only the migrations, no seeded procedure) and deletes its fixed ids first, so a run
-- that stopped halfway does not break the next one.
UPDATE api.knowledge_items SET replaced_by = NULL WHERE id LIKE 'KT-9900%';
DELETE FROM api.drafts WHERE ref IN ('1.990001', '1.990002') OR ref LIKE 'KT-9900%';
DELETE FROM api.chunks WHERE source_kind = 'hoi-dap' AND source_id LIKE 'KT-9900%';
DELETE FROM api.question_messages WHERE question_id IN (SELECT id FROM api.questions WHERE code LIKE 'HD-CLEAN-%');
UPDATE api.questions SET merged_into = NULL WHERE code LIKE 'HD-CLEAN-%';
DELETE FROM api.questions WHERE code LIKE 'HD-CLEAN-%';
DELETE FROM api.knowledge_items WHERE id LIKE 'KT-9900%';
DELETE FROM api.service_workflow_versions WHERE service_code IN ('1.990001', '1.990002');
DELETE FROM api.service_workflows WHERE service_code IN ('1.990001', '1.990002');
DELETE FROM api.services WHERE code IN ('1.990001', '1.990002');

INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES
  ('1.990001', 'Thủ tục thật thử một', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien'),
  ('1.990002', 'Thủ tục thật thử hai', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien');
INSERT INTO api.questions (id, code, question, status, drafted_by, draft, due_at) VALUES
  ('00000000-0000-4000-8000-0000000c1e01', 'HD-CLEAN-0001', 'Thành lập doanh nghiệp tư nhân cần giấy tờ gì? (đợt thử 1)', 'da-tra-loi', 'chuyen.vien', '{}', now()),
  ('00000000-0000-4000-8000-0000000c1e02', 'HD-CLEAN-0002', 'Thành lập doanh nghiệp tư nhân cần giấy tờ gì nhỉ? (đợt thử 1)', 'da-gop', NULL, NULL, now()),
  ('00000000-0000-4000-8000-0000000c1e03', 'HD-CLEAN-0003', 'Xin giấy xác nhận tình trạng hôn nhân cần chuẩn bị gì?', 'moi', NULL, NULL, now()),
  ('00000000-0000-4000-8000-0000000c1e04', 'HD-CLEAN-0004', 'Đăng ký tạm trú cần giấy tờ gì?', 'da-tra-loi', 'chuyen.vien', '{}', now()),
  ('00000000-0000-4000-8000-0000000c1e05', 'HD-CLEAN-0005', 'Đăng ký tạm trú cần giấy tờ gì nhỉ? (đợt thử 1)', 'da-gop', NULL, NULL, now());
UPDATE api.questions SET merged_into = '00000000-0000-4000-8000-0000000c1e01' WHERE code = 'HD-CLEAN-0002';
UPDATE api.questions SET merged_into = '00000000-0000-4000-8000-0000000c1e04' WHERE code = 'HD-CLEAN-0005';
-- What api.approve_answer leaves, written by hand: calling it would add a row to the append-only ledger on every run of the tests.
INSERT INTO api.knowledge_items (id, title, answer, citations, service_code, drafted_by, approved_by, approved_at)
VALUES ('KT-990001', 'Thành lập doanh nghiệp tư nhân', 'Xin liên hệ cơ quan đăng ký kinh doanh.', '[]', NULL, 'chuyen.vien', 'lanh.dao', now()),
       ('KT-990002', 'Mục thật cũ hơn', 'Nội dung cũ.', '[]', NULL, 'chuyen.vien', 'lanh.dao', now()),
       ('KT-990003', 'Đăng ký tạm trú', 'Xin liên hệ công an phường.', '[]', NULL, 'chuyen.vien', 'lanh.dao', now()),
       ('KT-990004', 'Mục của thủ tục thử', 'Nội dung.', '[]', NULL, 'chuyen.vien', 'lanh.dao', now());
-- A real item that the trial item replaced.
UPDATE api.knowledge_items SET replaced_by = 'KT-990001' WHERE id = 'KT-990002';
UPDATE api.questions SET knowledge_id = 'KT-990001' WHERE code IN ('HD-CLEAN-0001', 'HD-CLEAN-0002');
-- The merged trial question took the item of the real question it was merged into: a real question points at it too.
UPDATE api.questions SET knowledge_id = 'KT-990003' WHERE code IN ('HD-CLEAN-0004', 'HD-CLEAN-0005');
INSERT INTO api.chunks (source_kind, source_id, text) VALUES ('hoi-dap', 'KT-990001', 'x'), ('hoi-dap', 'KT-990003', 'y'), ('hoi-dap', 'KT-990004', 'z');
INSERT INTO api.question_messages (question_id, sender, body) VALUES ('00000000-0000-4000-8000-0000000c1e01', 'so', 'Hỏi thêm');

-- A stack may already hold a procedure with this code (the browser flows make 9. ones); the clean-up removes it either way.
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('9.000001', 'Thủ tục thử', '{}', 'bat-ky', 'xuat-ban', 'chuyen.vien')
ON CONFLICT (code) DO NOTHING;
INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('9.000001', '2099-01-01', '{}') ON CONFLICT DO NOTHING;
INSERT INTO api.service_rules (service_code, body, updated_by) VALUES ('9.000001', '{}', 'chuyen.vien') ON CONFLICT DO NOTHING;
INSERT INTO api.drafts (kind, ref, body, drafted_by) VALUES ('quy-tac', '9.000001', '{}', 'chuyen.vien');
INSERT INTO api.trial_runs (ref, luong_hash, run_by) VALUES ('9.000001', repeat('a', 64), 'chuyen.vien');
-- An item filed under the trial procedure, and a real item it replaced.
UPDATE api.knowledge_items SET service_code = '9.000001' WHERE id = 'KT-990004';
INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at, replaced_by)
VALUES ('KT-990005', 'Mục thật cũ hơn nữa', 'Nội dung cũ.', '[]', 'chuyen.vien', 'lanh.dao', now(), 'KT-990004');

-- The workflow an older e2e run approved on a real procedure (prompt 'e2e') goes; a real workflow of another procedure stays, head row and version.
INSERT INTO api.service_workflows (service_code, body, approved_by, approved_at) VALUES ('1.990001', '{"prompt":"e2e"}', 'lanh.dao', now());
INSERT INTO api.service_workflow_versions (service_code, effective_from, body, approved_by) VALUES ('1.990001', '2099-01-01', '{"prompt":"e2e"}', 'lanh.dao');
INSERT INTO api.drafts (kind, ref, body, drafted_by, approved_by, status) VALUES ('quy-trinh', '1.990001', '{"prompt":"e2e"}', 'chuyen.vien', 'lanh.dao', 'da-duyet');
INSERT INTO api.service_workflows (service_code, body, approved_by, approved_at) VALUES ('1.990002', '{"prompt":"real"}', 'lanh.dao', now());
INSERT INTO api.service_workflow_versions (service_code, effective_from, body, approved_by) VALUES ('1.990002', '2099-01-01', '{"prompt":"real"}', 'lanh.dao');
-- CLEAN
DO $$ BEGIN
  ASSERT NOT EXISTS (SELECT 1 FROM api.questions WHERE question LIKE '%(đợt thử %'), 'the questions of a trial run are gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.knowledge_items WHERE id = 'KT-990001'), 'the item approved from them is gone';
  ASSERT (SELECT replaced_by IS NULL FROM api.knowledge_items WHERE id = 'KT-990002'), 'a real item it replaced stays and no longer points at it';
  ASSERT NOT EXISTS (SELECT 1 FROM api.chunks WHERE source_kind = 'hoi-dap' AND source_id = 'KT-990001'), 'its retrieval chunk is gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.question_messages WHERE question_id = '00000000-0000-4000-8000-0000000c1e01'), 'their messages are gone';
  ASSERT EXISTS (SELECT 1 FROM api.questions WHERE code = 'HD-CLEAN-0003'), 'a real question stays';
  ASSERT EXISTS (SELECT 1 FROM api.knowledge_items WHERE id = 'KT-990003')
     AND EXISTS (SELECT 1 FROM api.chunks WHERE source_kind = 'hoi-dap' AND source_id = 'KT-990003')
     AND (SELECT knowledge_id FROM api.questions WHERE code = 'HD-CLEAN-0004') = 'KT-990003', 'the item a real question shares with a merged trial question stays, with its chunk';
  ASSERT NOT EXISTS (SELECT 1 FROM api.questions WHERE code = 'HD-CLEAN-0005'), 'while the merged trial question is gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.knowledge_items WHERE id = 'KT-990004')
     AND NOT EXISTS (SELECT 1 FROM api.chunks WHERE source_kind = 'hoi-dap' AND source_id = 'KT-990004'), 'an item filed under a trial procedure goes with its chunk';
  ASSERT (SELECT replaced_by IS NULL FROM api.knowledge_items WHERE id = 'KT-990005'), 'a real item it replaced stays and no longer points at it';
  ASSERT NOT EXISTS (SELECT 1 FROM api.services WHERE code = '9.000001'), 'a 9. procedure is gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.service_versions WHERE code = '9.000001')
     AND NOT EXISTS (SELECT 1 FROM api.service_rules WHERE service_code = '9.000001')
     AND NOT EXISTS (SELECT 1 FROM api.drafts WHERE ref = '9.000001')
     AND NOT EXISTS (SELECT 1 FROM api.trial_runs WHERE ref = '9.000001'), 'and so is every row that belongs to it';
  ASSERT NOT EXISTS (SELECT 1 FROM api.service_workflows WHERE body ->> 'prompt' = 'e2e'), 'the workflow of an e2e run is gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.service_workflow_versions WHERE body ->> 'prompt' = 'e2e'), 'its versions are gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.drafts WHERE kind = 'quy-trinh' AND body ->> 'prompt' = 'e2e'), 'its drafts are gone';
  ASSERT EXISTS (SELECT 1 FROM api.services WHERE code = '1.990001'), 'the procedure itself stays';
  ASSERT EXISTS (SELECT 1 FROM api.service_workflows WHERE service_code = '1.990002' AND body ->> 'prompt' = 'real')
     AND EXISTS (SELECT 1 FROM api.service_workflow_versions WHERE service_code = '1.990002'), 'the approved workflow of a real procedure stays';
  ASSERT (SELECT count(*) FROM api.approval_events) = (SELECT n FROM clean_test_ledger), 'the approval ledger keeps its rows';
END $$;
DELETE FROM api.chunks WHERE source_kind = 'hoi-dap' AND source_id LIKE 'KT-9900%';
UPDATE api.questions SET merged_into = NULL WHERE code LIKE 'HD-CLEAN-%';
DELETE FROM api.questions WHERE code LIKE 'HD-CLEAN-%';
UPDATE api.knowledge_items SET replaced_by = NULL WHERE id LIKE 'KT-9900%';
DELETE FROM api.knowledge_items WHERE id LIKE 'KT-9900%';
DELETE FROM api.service_workflow_versions WHERE service_code IN ('1.990001', '1.990002');
DELETE FROM api.service_workflows WHERE service_code IN ('1.990001', '1.990002');
DELETE FROM api.services WHERE code IN ('1.990001', '1.990002');
