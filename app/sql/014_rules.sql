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
CREATE TABLE IF NOT EXISTS api.service_rules (
  service_code text PRIMARY KEY REFERENCES api.services (code),
  body jsonb NOT NULL,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE api.service_rules IS 'Quy tắc chuẩn bị hồ sơ của một thủ tục (câu hỏi, điều kiện, giấy tờ thêm, căn cứ trích nguyên văn)';

-- BFF-only: the citizen flow reads rules through the BFF, never through PostgREST.
REVOKE ALL ON api.service_rules FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.service_rules TO app_service;

NOTIFY pgrst, 'reload schema';
