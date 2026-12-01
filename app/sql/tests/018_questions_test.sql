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
INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-AAAA-BBBB', 'Câu hỏi thử có đủ dài', 'moi', now() + interval '2 days');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.questions) = 1, 'the BFF writes and reads questions';
  ASSERT (SELECT context = '{}'::jsonb FROM api.questions), 'context defaults to an empty object';
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-CCCC-DDDD', 'Câu hỏi thử có đủ dài', 'la', now());
    ASSERT false, 'an unknown status is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-CCCC-DDDD', 'ab', 'moi', now());
    ASSERT false, 'a question of 2 characters is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-CCCC-DDDD', repeat('a', 1001), 'moi', now());
    ASSERT false, 'a question over 1000 characters is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-AAAA-BBBB', 'Câu hỏi thử có đủ dài', 'moi', now());
    ASSERT false, 'a code is unique';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status) VALUES ('HD-CCCC-DDDD', 'Câu hỏi thử có đủ dài', 'moi');
    ASSERT false, 'due_at is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
END $$;

INSERT INTO api.question_messages (question_id, sender, body) SELECT id, 'so', 'Bản án do toà nào cấp?' FROM api.questions;
DO $$ BEGIN
  ASSERT (SELECT at IS NOT NULL FROM api.question_messages), 'a message has a default time';
  BEGIN INSERT INTO api.question_messages (question_id, sender, body) SELECT id, 'khac', 'x' FROM api.questions;
    ASSERT false, 'an unknown sender is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.question_messages (question_id, sender, body) SELECT id, 'dan', '' FROM api.questions;
    ASSERT false, 'an empty message is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
DELETE FROM api.questions;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.question_messages) = 0, 'messages go with their question';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.questions; ASSERT false, 'questions are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.question_messages; ASSERT false, 'messages are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.questions; ASSERT false, 'anonymous callers never read questions';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.questions (code, question, status, due_at) VALUES ('HD-EEEE-FFFF', 'Câu hỏi thử có đủ dài', 'moi', now());
    ASSERT false, 'anonymous callers never write questions';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
