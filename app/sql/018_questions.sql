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
CREATE TABLE IF NOT EXISTS api.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  question text NOT NULL CHECK (length(question) BETWEEN 5 AND 1000),
  context jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL CHECK (status IN ('moi', 'dang-soan', 'cho-dan', 'cho-duyet', 'da-tra-loi', 'da-gop')),
  process_instance_id text,
  merged_into uuid REFERENCES api.questions(id),
  drafted_by text,
  draft jsonb,
  checks jsonb,
  return_reason text,
  due_at timestamptz NOT NULL,
  answered_at timestamptz,
  knowledge_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_status_idx ON api.questions (status, due_at);
COMMENT ON TABLE api.questions IS 'Câu hỏi người dân gửi cho Sở, theo dõi bằng mã HD-xxxx-xxxx; không có tài khoản, không lưu giá trị đọc từ giấy tờ';

CREATE TABLE IF NOT EXISTS api.question_messages (
  id bigserial PRIMARY KEY,
  question_id uuid REFERENCES api.questions(id) ON DELETE CASCADE,
  sender text CHECK (sender IN ('so', 'dan')),
  body text CHECK (length(body) BETWEEN 1 AND 1000),
  at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS question_messages_question_idx ON api.question_messages (question_id, at);
COMMENT ON TABLE api.question_messages IS 'Lời hỏi thêm của Sở (so) và câu trả lời của người dân (dan) cho một câu hỏi';

-- BFF-only: a question is reached by its code through the BFF.
REVOKE ALL ON api.questions, api.question_messages FROM app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.questions, api.question_messages TO app_service;
GRANT USAGE ON SEQUENCE api.question_messages_id_seq TO app_service;

NOTIFY pgrst, 'reload schema';
