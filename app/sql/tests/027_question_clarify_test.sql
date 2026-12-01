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
CREATE TEMP TABLE before_stats ON COMMIT DROP AS SELECT api.dashboard_stats(7) AS s;
INSERT INTO api.questions (id, code, question, status, due_at) VALUES
  ('00000000-0000-4000-8000-0000000000d1', 'HD-LAMRO-0001', 'Câu hỏi đang làm rõ với người dân', 'lam-ro', now() - interval '1 day'),
  ('00000000-0000-4000-8000-0000000000d2', 'HD-LAMRO-0002', 'Câu hỏi đã đóng không cần trả lời', 'da-dong', now() - interval '1 day');
DO $$ DECLARE b jsonb; s jsonb; BEGIN
  ASSERT (SELECT notify_email IS NULL AND email_changes = 0 AND waiting_since IS NULL AND wait_no = 0 AND wait_expired = false
            AND citizen_wrote_at IS NULL AND closed_reason IS NULL AND closed_at IS NULL AND mails = '[]'::jsonb
          FROM api.questions WHERE code = 'HD-LAMRO-0001'), 'the new columns have their defaults';
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-LAMRO-0003', 'Câu hỏi có trạng thái lạ', 'khac', now()); ASSERT false, 'an unknown status is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-LAMRO-0004', 'Câu hỏi có thư không phải mảng', 'lam-ro', now()); UPDATE api.questions SET mails = '{}' WHERE code = 'HD-LAMRO-0004'; ASSERT false, 'mails must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at, mails) VALUES ('HD-LAMRO-0005', 'Câu hỏi có thư không phải mảng', 'lam-ro', now(), '{}'); ASSERT false, 'mails must be an array on insert';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-LAMRO-0006', 'Câu hỏi các trạng thái cũ vẫn qua', 'da-gop', now()); EXCEPTION WHEN check_violation THEN ASSERT false, 'the old statuses still pass'; END;
  UPDATE api.questions SET mails = '[{"kind":"nhac","wait":1}]', notify_email = 'dan@example.com', waiting_since = now(), wait_no = 1 WHERE code = 'HD-LAMRO-0001';
  ASSERT (SELECT mails = '[{"kind":"nhac","wait":1}]'::jsonb AND wait_no = 1 FROM api.questions WHERE code = 'HD-LAMRO-0001'), 'the BFF saves the clock marks and the mail log';

  INSERT INTO api.question_messages (question_id, sender, body, options, fact_id) VALUES
    ('00000000-0000-4000-8000-0000000000d1', 'so', 'Bạn ở đâu?', '[{"value":"a","label":"Thành phố"}]', 'noi-cu-tru'),
    ('00000000-0000-4000-8000-0000000000d1', 'dan', 'Thành phố', NULL, NULL);
  ASSERT (SELECT options = '[{"value":"a","label":"Thành phố"}]'::jsonb AND fact_id = 'noi-cu-tru' FROM api.question_messages WHERE sender = 'so' AND question_id = '00000000-0000-4000-8000-0000000000d1'), 'a message keeps its options and fact id';
  ASSERT (SELECT options IS NULL AND fact_id IS NULL FROM api.question_messages WHERE sender = 'dan' AND question_id = '00000000-0000-4000-8000-0000000000d1'), 'options and fact id are optional';
  BEGIN INSERT INTO api.question_messages (question_id, sender, body, options) VALUES ('00000000-0000-4000-8000-0000000000d1', 'so', 'Lựa chọn không phải mảng', '{"value":"a"}'); ASSERT false, 'options must be an array or NULL';
  EXCEPTION WHEN check_violation THEN NULL; END;

  SELECT x.s INTO b FROM before_stats x;
  s := api.dashboard_stats(7);
  ASSERT (s -> 'pending' ->> 'count')::int = (b -> 'pending' ->> 'count')::int + 1, 'a question being clarified is pending and a closed one is not';
  ASSERT (s -> 'pending' ->> 'overdue')::int = (b -> 'pending' ->> 'overdue')::int + 1, 'a clarified question past its due date is overdue, a closed one is not';
END $$;
ROLLBACK;
