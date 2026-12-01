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
SET LOCAL ROLE app_service;
CREATE TEMP TABLE before_stats ON COMMIT DROP AS SELECT api.dashboard_stats(7) AS s;
-- A paper read before a procedure was chosen is logged with no code; the sheet made from it within the hour after counts as read.
-- A reading with no code after the sheet, or more than an hour before it, does not.
INSERT INTO api.usage_events (kind, service_code, ward_code, at) VALUES
  ('doc-giay', NULL, NULL, now() - interval '5 days' - interval '10 minutes'), ('lap-phieu', '1.004873', NULL, now() - interval '5 days'),
  ('lap-phieu', '1.000894', NULL, now() - interval '4 days'), ('doc-giay', NULL, NULL, now() - interval '4 days' + interval '10 minutes'),
  ('doc-giay', NULL, NULL, now() - interval '3 days' - interval '2 hours'), ('lap-phieu', '1.001193', NULL, now() - interval '3 days');
DO $$ DECLARE b jsonb; s jsonb; BEGIN
  SELECT x.s INTO b FROM before_stats x;
  s := api.dashboard_stats(7);
  ASSERT (s -> 'checklists' ->> 'count')::int = (b -> 'checklists' ->> 'count')::int + 3, 'three sheets were made';
  ASSERT (s -> 'checklists' ->> 'with_reading')::int = (b -> 'checklists' ->> 'with_reading')::int + 1, 'only the sheet made within the hour after a reading with no code counts';
END $$;
ROLLBACK;
