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
-- A reading may now also be of the papers a procedure asks for ('papers', from a file) or of the steps a citizen sees ('steps', from typed text, so it has no file).
ALTER TABLE api.service_readings DROP CONSTRAINT IF EXISTS service_readings_kind_check;
ALTER TABLE api.service_readings ADD CONSTRAINT service_readings_kind_check CHECK (kind IN ('flow', 'form', 'papers', 'steps'));
ALTER TABLE api.service_readings ALTER COLUMN file_name DROP NOT NULL, ALTER COLUMN file_sha256 DROP NOT NULL, ALTER COLUMN file_bytes DROP NOT NULL,
  ALTER COLUMN pages DROP NOT NULL, ALTER COLUMN chars DROP NOT NULL;
ALTER TABLE api.service_readings DROP CONSTRAINT IF EXISTS service_readings_file_check;
ALTER TABLE api.service_readings ADD CONSTRAINT service_readings_file_check
  CHECK (kind = 'steps' OR (file_name IS NOT NULL AND file_sha256 IS NOT NULL AND file_bytes IS NOT NULL AND pages IS NOT NULL AND chars IS NOT NULL));
COMMENT ON CONSTRAINT service_readings_file_check ON api.service_readings IS 'Chỉ lần đọc kiểu steps (từ văn bản nhập tay) được thiếu thông tin tệp';

NOTIFY pgrst, 'reload schema';
