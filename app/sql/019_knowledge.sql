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

CREATE SEQUENCE IF NOT EXISTS api.knowledge_seq;

CREATE TABLE IF NOT EXISTS api.knowledge_items (
  id text PRIMARY KEY CHECK (id ~ '^KT-[0-9]{4,6}$'),
  title text NOT NULL,
  answer text NOT NULL,
  citations jsonb NOT NULL CHECK (jsonb_typeof(citations) = 'array'),
  service_code text REFERENCES api.services(code),
  drafted_by text NOT NULL,
  approved_by text NOT NULL,
  approved_at timestamptz NOT NULL,
  replaced_by text REFERENCES api.knowledge_items(id),
  CHECK (drafted_by <> approved_by)
);
COMMENT ON TABLE api.knowledge_items IS 'Câu trả lời đã được Lãnh đạo Sở duyệt (KT-NNNN); nội dung không sửa, chỉ trỏ replaced_by tới bản thay thế';

CREATE OR REPLACE FUNCTION api.next_knowledge_id() RETURNS text LANGUAGE sql AS $$
  SELECT 'KT-' || lpad(nextval('api.knowledge_seq')::text, 4, '0')
$$;

-- A knowledge item is a retrievable source, so api.chunks may hold its text.
ALTER TABLE api.chunks DROP CONSTRAINT IF EXISTS chunks_source_kind_check;
ALTER TABLE api.chunks ADD CONSTRAINT chunks_source_kind_check CHECK (source_kind IN ('article', 'service', 'area', 'hoi-dap'));

-- BFF-only: the public reads items through /id/hoi-dap. Rows are created by api.approve_answer (definer); the BFF only marks a replacement.
REVOKE ALL ON api.knowledge_items FROM app_user;
GRANT SELECT ON api.knowledge_items TO app_service;
GRANT UPDATE (replaced_by) ON api.knowledge_items TO app_service;
REVOKE EXECUTE ON FUNCTION api.next_knowledge_id() FROM PUBLIC;

NOTIFY pgrst, 'reload schema';
