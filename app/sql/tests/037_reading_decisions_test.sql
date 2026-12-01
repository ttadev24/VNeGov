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
  INSERT INTO api.service_readings (id, service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by) VALUES
    ('00000000-0000-4000-8000-000000000e01', 't.dec', 'form', 'a.docx', repeat('a', 64), 1, 1, 1, 'm', '[]', '[{"key":"f1"},{"key":"f2"}]', 'chuyen.vien'),
    ('00000000-0000-4000-8000-000000000e02', 't.dec', 'form', 'b.docx', repeat('b', 64), 1, 1, 1, 'm', '[]', '[{"key":"f1"}]', 'chuyen.vien');
  UPDATE api.service_readings SET applied_at = now() WHERE id = '00000000-0000-4000-8000-000000000e02';
  ASSERT (SELECT decisions FROM api.service_readings WHERE id = '00000000-0000-4000-8000-000000000e01') = '{}'::jsonb, 'decisions start empty';

  ASSERT api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'chuyen.vien', 'f1', '{"action":"accept"}') = '{"f1":{"action":"accept"}}'::jsonb, 'a decision is stored under its key';
  ASSERT api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'chuyen.vien', 'f2', '{"action":"edit","value":{"label":"X"}}') = '{"f1":{"action":"accept"},"f2":{"action":"edit","value":{"label":"X"}}}'::jsonb, 'another key keeps the first';
  ASSERT api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'chuyen.vien', 'f2', NULL) = '{"f1":{"action":"accept"}}'::jsonb, 'null takes the key back';
  ASSERT api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'chuyen.vien', 'f1', NULL) = '{}'::jsonb, 'all taken back leaves {}';
  ASSERT (SELECT decisions FROM api.service_readings WHERE id = '00000000-0000-4000-8000-000000000e01') = '{}'::jsonb, 'the row holds what was returned';

  BEGIN PERFORM api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'chuyen.vien', 'f9', '{"action":"accept"}');
    ASSERT false, 'a key that is not an item is refused';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN PERFORM api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'nguoi.khac', 'f1', '{"action":"accept"}');
    ASSERT false, 'another officer finds no reading';
  EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL; END;
  BEGIN PERFORM api.decide_reading_item('00000000-0000-4000-8000-000000000e02', 'chuyen.vien', 'f1', '{"action":"accept"}');
    ASSERT false, 'an applied reading is closed';
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.decide_reading_item('00000000-0000-4000-8000-000000000e01', 'chuyen.vien', 'f1', NULL);
    ASSERT false, 'only the BFF decides';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
