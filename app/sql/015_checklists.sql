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
CREATE TABLE IF NOT EXISTS api.checklists (
  code text PRIMARY KEY,
  service_code text NOT NULL,
  ward_code text,
  facts jsonb NOT NULL DEFAULT '{}',
  confirmed jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(confirmed) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE api.checklists IS 'Phiếu chuẩn bị hồ sơ: câu trả lời và các mục người dân đã xác nhận; không lưu giá trị đọc từ giấy tờ';

-- BFF-only: a checklist is reached by its code through the BFF.
REVOKE ALL ON api.checklists FROM app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.checklists TO app_service;

NOTIFY pgrst, 'reload schema';
