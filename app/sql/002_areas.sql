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
-- HCMC administrative units (2025 reform) and the old wards that map to them. Safe to run many times.
-- Data: app/data/areas-hcm.csv (see app/data/README.md), mounted at /data in the migrate container.

CREATE TABLE IF NOT EXISTS api.areas (
  code text PRIMARY KEY,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('phuong', 'xa', 'dac-khu')),
  lat float8,
  lon float8
);
COMMENT ON TABLE api.areas IS 'Phường, xã, đặc khu hiện hành của TP.HCM (sau sắp xếp 2025)';

CREATE TABLE IF NOT EXISTS api.legacy_areas (
  code text NOT NULL,
  name text NOT NULL,
  district text NOT NULL,
  province text NOT NULL,
  new_code text NOT NULL REFERENCES api.areas,
  is_default boolean NOT NULL,
  -- Old and new codes can coincide, and a divided old ward has one row per new ward.
  PRIMARY KEY (code, new_code)
);
COMMENT ON TABLE api.legacy_areas IS 'Đơn vị hành chính cũ và phường/xã mới tương ứng; is_default đánh dấu đơn vị mới mặc định';

CREATE TEMP TABLE staging (
  old_code text, old_name text, old_district text, old_province text, new_code text, new_name text,
  new_type text, is_default boolean, new_lat float8, new_lon float8);
\copy staging FROM '/data/areas-hcm.csv' WITH (FORMAT csv, HEADER true)

INSERT INTO api.areas (code, name, type, lat, lon)
SELECT DISTINCT ON (new_code) new_code, new_name, new_type, new_lat, new_lon FROM staging ORDER BY new_code
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, type = EXCLUDED.type, lat = EXCLUDED.lat, lon = EXCLUDED.lon;

INSERT INTO api.legacy_areas (code, name, district, province, new_code, is_default)
SELECT old_code, old_name, old_district, old_province, new_code, is_default FROM staging
WHERE old_code IS NOT NULL -- Huyện Côn Đảo maps to Đặc khu Côn Đảo as a whole, with no old ward
ON CONFLICT (code, new_code) DO UPDATE
  SET name = EXCLUDED.name, district = EXCLUDED.district, province = EXCLUDED.province, is_default = EXCLUDED.is_default;

-- Public reference data: read-only for everyone signed in (default privileges would also grant writes).
REVOKE ALL ON api.areas, api.legacy_areas FROM app_user;
GRANT SELECT ON api.areas, api.legacy_areas TO app_user, app_service;

NOTIFY pgrst, 'reload schema';
