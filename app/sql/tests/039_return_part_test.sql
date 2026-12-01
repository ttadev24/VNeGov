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
INSERT INTO api.drafts (id, kind, ref, body, status, drafted_by) VALUES ('00000000-0000-4000-8000-000000000b39', 'quy-tac', 't.part', '{}', 'cho-duyet', 'chuyen.vien');
SET LOCAL ROLE app_service;
DO $$ DECLARE d uuid := '00000000-0000-4000-8000-000000000b39'; BEGIN
  UPDATE api.drafts SET return_part = 'giay-to' WHERE id = d;
  ASSERT (SELECT return_part FROM api.drafts WHERE id = d) = 'giay-to';
  BEGIN
    UPDATE api.drafts SET return_part = 'khac' WHERE id = d;
    ASSERT false, 'an unknown part is refused';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
