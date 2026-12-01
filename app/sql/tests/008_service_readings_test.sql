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
INSERT INTO api.service_readings (service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
VALUES ('t.reading', 'flow', 'a.pdf', repeat('a', 64), 10, 1, 5, 'm', '[]', '[]', 'tester');
UPDATE api.service_readings SET applied = '[{"key":"k","action":"add","before":null,"after":"x","by":"tester","at":"2026-01-01T00:00:00Z"}]', applied_at = now()
WHERE service_code = 't.reading';
DO $$ BEGIN
  ASSERT (SELECT jsonb_array_length(applied) FROM api.service_readings WHERE service_code = 't.reading') = 1, 'the BFF records what was applied';
  BEGIN DELETE FROM api.service_readings; ASSERT false, 'readings are an audit trail and cannot be deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.service_readings (service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
    VALUES ('t.bad', 'x', 'a.pdf', repeat('a', 64), 10, 1, 5, 'm', '[]', '[]', 'tester'); ASSERT false, 'kind must be flow or form';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_readings; ASSERT false, 'readings are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.service_readings (service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
    VALUES ('t.user', 'flow', 'a.pdf', repeat('a', 64), 10, 1, 5, 'm', '[]', '[]', 'user'); ASSERT false, 'users must not write readings';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
