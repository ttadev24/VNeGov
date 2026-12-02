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
DO $$ BEGIN
  INSERT INTO api.service_readings (id, service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
  VALUES ('00000000-0000-4000-8000-000000000d01', 't.sugg', 'form', 'a.pdf', repeat('a', 64), 1, 1, 1, 'm', '[]', '[]', 'chuyen.vien');
  ASSERT (SELECT dismissed_at FROM api.service_readings WHERE id = '00000000-0000-4000-8000-000000000d01') IS NULL, 'a new reading is not dismissed';
  UPDATE api.service_readings SET dismissed_at = now() WHERE id = '00000000-0000-4000-8000-000000000d01';
  ASSERT (SELECT dismissed_at FROM api.service_readings WHERE id = '00000000-0000-4000-8000-000000000d01') IS NOT NULL, 'the BFF may dismiss a reading';

  BEGIN INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.sugg', 'Điều 5', 'chuyen.vien', '[]');
    ASSERT false, 'rules must be a non-empty array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.sugg', 'Điều 5', 'chuyen.vien', '{"a":1}');
    ASSERT false, 'rules must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;

  INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.sugg', 'Điều 5', 'chuyen.vien', '[{"k":1}]');
  BEGIN INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.sugg', 'Điều 5', 'chuyen.vien', '[{"k":2}]');
    ASSERT false, 'one suggestion per service, person and article';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.sugg', 'Điều 5', 'chuyen.vien', '[{"k":3}]')
    ON CONFLICT (service_code, created_by, article, source) DO UPDATE SET rules = EXCLUDED.rules;
  ASSERT (SELECT rules FROM api.rule_suggestions WHERE service_code = 't.sugg') = '[{"k":3}]'::jsonb, 'a new suggestion replaces the old one';
  INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.sugg', 'Điều 5', 'nguoi.khac', '[{"k":4}]');
  ASSERT (SELECT count(*) FROM api.rule_suggestions WHERE service_code = 't.sugg') = 2, 'each person keeps their own suggestion';

  DELETE FROM api.rule_suggestions WHERE service_code = 't.sugg' AND created_by = 'chuyen.vien';
  ASSERT (SELECT count(*) FROM api.rule_suggestions WHERE service_code = 't.sugg') = 1, 'the BFF may delete a suggestion';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.rule_suggestions; ASSERT false, 'rule suggestions are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
