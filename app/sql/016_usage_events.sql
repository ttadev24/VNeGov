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
CREATE TABLE IF NOT EXISTS api.usage_events (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('hoi', 'tra-loi-ngay', 'khong-can-cu', 'hoi-lai', 'doc-giay', 'lap-phieu', 'gui-can-bo')),
  service_code text,
  ward_code text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_at_idx ON api.usage_events (at DESC);
COMMENT ON TABLE api.usage_events IS 'Đếm lượt dùng theo loại, thủ tục, xã; không có cột nội dung nên không lưu câu hỏi hay giấy tờ';

-- BFF-only, append-only, like api.mcp_events.
REVOKE ALL ON api.usage_events FROM app_user;
GRANT SELECT, INSERT ON api.usage_events TO app_service;
GRANT USAGE ON SEQUENCE api.usage_events_id_seq TO app_service;

NOTIFY pgrst, 'reload schema';
