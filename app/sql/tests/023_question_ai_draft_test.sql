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
INSERT INTO api.questions (id, code, question, status, due_at) VALUES ('00000000-0000-4000-8000-0000000000b1', 'HD-AIDR-0001', 'Câu hỏi thử có đủ dài', 'dang-soan', now() + interval '2 days');
DO $$ BEGIN
  ASSERT (SELECT ai_draft IS NULL FROM api.questions WHERE code = 'HD-AIDR-0001'), 'a question has no AI draft until one is made';
  UPDATE api.questions SET ai_draft = 'Nháp do máy soạn.' WHERE code = 'HD-AIDR-0001';
  ASSERT (SELECT ai_draft = 'Nháp do máy soạn.' FROM api.questions WHERE code = 'HD-AIDR-0001'), 'the BFF stores and reads the AI draft';
  BEGIN UPDATE api.questions SET ai_draft = repeat('a', 2001) WHERE code = 'HD-AIDR-0001';
    ASSERT false, 'an AI draft over 2000 characters is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  ASSERT (SELECT is_nullable = 'YES' AND data_type = 'text' FROM information_schema.columns
          WHERE table_schema = 'api' AND table_name = 'questions' AND column_name = 'ai_draft'), 'ai_draft is nullable text';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM ai_draft FROM api.questions; ASSERT false, 'the AI draft is BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM ai_draft FROM api.questions; ASSERT false, 'anonymous callers never read the AI draft';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
