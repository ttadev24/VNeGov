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
INSERT INTO api.checklists (code, service_code) VALUES ('T-0001', '1.004873');
DO $$ BEGIN
  ASSERT (SELECT ticked = '[]'::jsonb AND issues = '[]'::jsonb AND updated_at IS NOT NULL FROM api.checklists WHERE code = 'T-0001'), 'ticked, issues and updated_at have defaults';
  BEGIN INSERT INTO api.checklists (code, service_code, ticked) VALUES ('T-0002', '1.004873', '{"a":1}'); ASSERT false, 'ticked must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.checklists (code, service_code, issues) VALUES ('T-0003', '1.004873', '{"a":1}'); ASSERT false, 'issues must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE api.checklists SET ticked = '["can-cuoc"]', updated_at = now() WHERE code = 'T-0001';
  ASSERT (SELECT ticked = '["can-cuoc"]'::jsonb FROM api.checklists WHERE code = 'T-0001'), 'the BFF saves manual ticks';
  INSERT INTO api.usage_events (kind) VALUES ('gui-phieu-email');
  ASSERT EXISTS (SELECT 1 FROM api.usage_events WHERE kind = 'gui-phieu-email'), 'the BFF logs a sent email as a count';
  BEGIN INSERT INTO api.usage_events (kind) VALUES ('hoi'); EXCEPTION WHEN check_violation THEN ASSERT false, 'the old kinds still pass'; END;
  BEGIN INSERT INTO api.usage_events (kind) VALUES ('khac'); ASSERT false, 'an unknown kind is still rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
