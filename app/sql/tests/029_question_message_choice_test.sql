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
INSERT INTO api.questions (id, code, question, status, due_at) VALUES
  ('00000000-0000-4000-8000-0000000000e1', 'HD-CHOICE-0001', 'Câu hỏi có người dân bấm một lựa chọn', 'lam-ro', now() + interval '1 day');
INSERT INTO api.question_messages (question_id, sender, body, choice) VALUES
  ('00000000-0000-4000-8000-0000000000e1', 'dan', 'Đã ly hôn', 'ly-hon'),
  ('00000000-0000-4000-8000-0000000000e1', 'dan', 'Đã ly hôn', NULL),
  ('00000000-0000-4000-8000-0000000000e1', 'so', 'Bạn nhớ năm nào không?', NULL);
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.question_messages WHERE question_id = '00000000-0000-4000-8000-0000000000e1' AND choice = 'ly-hon') = 1, 'a button answer keeps the value that was clicked';
  ASSERT (SELECT count(*) FROM api.question_messages WHERE question_id = '00000000-0000-4000-8000-0000000000e1' AND sender = 'dan' AND choice IS NULL) = 1, 'a typed answer has no choice, even with the same text as an option label';
  ASSERT (SELECT choice IS NULL FROM api.question_messages WHERE question_id = '00000000-0000-4000-8000-0000000000e1' AND sender = 'so'), 'a message of the department has no choice';
END $$;
ROLLBACK;
