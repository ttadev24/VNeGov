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
  INSERT INTO api.rule_suggestions (service_code, article, created_by, rules) VALUES ('t.ans', 'Điều 5', 'chuyen.vien', '[{"k":1}]');
  ASSERT (SELECT source FROM api.rule_suggestions WHERE service_code = 't.ans') = '', 'a row written without a source has an empty one';
  ASSERT (SELECT option FROM api.rule_suggestions WHERE service_code = 't.ans') IS NULL, 'a row has no option by default';

  INSERT INTO api.rule_suggestions (service_code, article, created_by, rules, source, option)
  VALUES ('t.ans', 'Điều 5', 'chuyen.vien', '[{"k":2}]', 'HD-AAAA-BBBB', '{"fact":"f","value":"v","label":"Nhãn"}');
  ASSERT (SELECT count(*) FROM api.rule_suggestions WHERE service_code = 't.ans') = 2, 'two suggestions for one article from two sources live side by side';
  BEGIN INSERT INTO api.rule_suggestions (service_code, article, created_by, rules, source) VALUES ('t.ans', 'Điều 5', 'chuyen.vien', '[{"k":3}]', 'HD-AAAA-BBBB');
    ASSERT false, 'one suggestion per service, person, article and source';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  BEGIN INSERT INTO api.rule_suggestions (service_code, article, created_by, rules, source, option) VALUES ('t.ans', 'Điều 6', 'chuyen.vien', '[{"k":1}]', '', '"text"');
    ASSERT false, 'an option that is not an object is refused';
  EXCEPTION WHEN check_violation THEN NULL; END;

END $$;
ROLLBACK;
