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
-- The migration has run once at start-up; running its statement again must change nothing and not fail.
ALTER TABLE api.laws ADD COLUMN IF NOT EXISTS effective_to date;
SET LOCAL ROLE app_service;
INSERT INTO api.laws (slug, number, title, issuer, effective_from, effective_to, checked_at, source_url)
VALUES ('t-luat-het', '1/2000/QH10', 'Luật thử', 'Quốc hội', '2000-01-01', '2027-02-28', '2026-11-01', 'https://example.invalid/het'),
       ('t-luat-con', '2/2000/QH10', 'Luật thử', 'Quốc hội', '2000-01-01', NULL, '2026-11-01', 'https://example.invalid/con');
DO $$ BEGIN
  ASSERT (SELECT effective_to FROM api.laws WHERE slug = 't-luat-het') = DATE '2027-02-28', 'effective_to is stored as a date';
  ASSERT (SELECT effective_to FROM api.laws WHERE slug = 't-luat-con') IS NULL, 'a law with no end day stays open';
  ASSERT (SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'api' AND table_name = 'laws' AND column_name = 'effective_to') = 'YES', 'effective_to is optional';
END $$;
ROLLBACK;
