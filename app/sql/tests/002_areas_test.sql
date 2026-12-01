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
BEGIN;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.areas) = 168, 'new wards';
  ASSERT (SELECT count(*) FROM api.legacy_areas) = 492, 'legacy rows (Côn Đảo has no old ward)';
  ASSERT NOT EXISTS (SELECT 1 FROM api.legacy_areas GROUP BY code HAVING count(*) FILTER (WHERE is_default) <> 1),
    'each old ward has exactly one default new ward';
  ASSERT (SELECT new_code FROM api.legacy_areas WHERE name = 'Phường Bến Nghé' AND district = 'Quận 1') = '26740';
  ASSERT (SELECT name FROM api.areas WHERE code = '26740') = 'Phường Sài Gòn';
END $$;
ROLLBACK;
