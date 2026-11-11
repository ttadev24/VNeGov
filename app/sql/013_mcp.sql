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
CREATE TABLE IF NOT EXISTS api.mcp_events (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK (kind IN ('call', 'grant', 'revoke', 'create')),
  username text,
  actor text,
  tool text,
  ok boolean,
  status int,
  ms int,
  client text
);
CREATE INDEX IF NOT EXISTS mcp_events_at_idx ON api.mcp_events (at DESC);
COMMENT ON TABLE api.mcp_events IS 'Nhật ký cắm-rút MCP: lượt gọi công cụ và việc cấp, thu hồi quyền; không lưu nội dung câu hỏi, câu trả lời hay tham số';

-- BFF-only, like api.law_updates: users never reach it through PostgREST, and rows are never changed or deleted.
REVOKE ALL ON api.mcp_events FROM app_user;
GRANT SELECT, INSERT ON api.mcp_events TO app_service;
GRANT USAGE ON SEQUENCE api.mcp_events_id_seq TO app_service;

NOTIFY pgrst, 'reload schema';
