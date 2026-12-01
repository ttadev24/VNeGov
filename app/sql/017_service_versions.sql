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
CREATE TABLE IF NOT EXISTS api.service_versions (
  code text NOT NULL REFERENCES api.services (code),
  effective_from date NOT NULL,
  jsonld jsonb NOT NULL,
  approved_seq bigint,
  PRIMARY KEY (code, effective_from)
);
COMMENT ON TABLE api.service_versions IS 'Các bản của một thủ tục theo ngày có hiệu lực; bản có hiệu lực vào một ngày là bản có effective_from lớn nhất không quá ngày đó';

-- BFF-only: versions are read and written through the BFF.
REVOKE ALL ON api.service_versions FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.service_versions TO app_service;

NOTIFY pgrst, 'reload schema';
