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
CREATE TABLE IF NOT EXISTS api.service_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_code text NOT NULL, -- no foreign key: a new service has no row in api.services when its document is read
  kind text NOT NULL CHECK (kind IN ('flow', 'form')),
  file_name text NOT NULL,
  file_sha256 text NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  file_bytes int NOT NULL CHECK (file_bytes > 0),
  pages int NOT NULL,
  chars int NOT NULL,
  model text NOT NULL,
  lines jsonb NOT NULL,
  items jsonb NOT NULL,
  applied jsonb,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz
);
CREATE INDEX IF NOT EXISTS service_readings_service_idx ON api.service_readings (service_code, created_at DESC);
COMMENT ON TABLE api.service_readings IS 'Lưu vết mỗi lần đọc tài liệu thủ tục: tệp (băm SHA-256), các dòng đã đọc, các mục AI đề xuất và những gì cán bộ đã áp dụng';
COMMENT ON COLUMN api.service_readings.applied IS 'Các thay đổi cán bộ đã áp dụng: [{key, action, before, after, by, at}]; null khi chưa áp dụng';

-- BFF-only audit trail: citizens never reach it through PostgREST, and rows are never deleted.
REVOKE ALL ON api.service_readings FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.service_readings TO app_service;

NOTIFY pgrst, 'reload schema';
