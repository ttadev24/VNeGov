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
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('t.rules', 'Thử', '{}', 'bat-ky', 'nhap', 'seed');
INSERT INTO api.service_rules (service_code, body, updated_by) VALUES ('t.rules', '{"rules":[]}', 'seed');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.service_rules WHERE service_code = 't.rules') = 1, 'the BFF writes and reads rules';
  ASSERT (SELECT updated_at IS NOT NULL FROM api.service_rules WHERE service_code = 't.rules'), 'updated_at has a default';
  BEGIN INSERT INTO api.service_rules (service_code, body, updated_by) VALUES ('t.khong-co', '{}', 'seed'); ASSERT false, 'rules need an existing service';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN INSERT INTO api.service_rules (service_code, body, updated_by) VALUES ('t.rules', '{}', 'seed'); ASSERT false, 'one rule set per service';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_rules; ASSERT false, 'rules are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_rules; ASSERT false, 'anonymous callers never read rules';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.service_rules (service_code, body, updated_by) VALUES ('t.rules', '{}', 'x'); ASSERT false, 'anonymous callers never write rules';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
