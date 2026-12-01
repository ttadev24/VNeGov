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
  INSERT INTO api.service_readings (service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
    VALUES ('t.kind', 'papers', 'a.docx', repeat('a', 64), 1, 1, 1, 'm', '[]', '[]', 'chuyen.vien');
  INSERT INTO api.service_readings (service_code, kind, model, lines, items, created_by)
    VALUES ('t.kind', 'steps', 'm', '[]', '[]', 'chuyen.vien');
  INSERT INTO api.service_readings (service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
    VALUES ('t.kind', 'steps', 'a.docx', repeat('a', 64), 1, 1, 1, 'm', '[]', '[]', 'chuyen.vien');
  BEGIN
    INSERT INTO api.service_readings (service_code, kind, model, lines, items, created_by) VALUES ('t.kind', 'form', 'm', '[]', '[]', 'chuyen.vien');
    ASSERT false, 'a form reading needs its file';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO api.service_readings (service_code, kind, model, lines, items, created_by) VALUES ('t.kind', 'papers', 'm', '[]', '[]', 'chuyen.vien');
    ASSERT false, 'a papers reading needs its file';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO api.service_readings (service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
      VALUES ('t.kind', 'other', 'a.docx', repeat('a', 64), 1, 1, 1, 'm', '[]', '[]', 'chuyen.vien');
    ASSERT false, 'an unknown kind is refused';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
