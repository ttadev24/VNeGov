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
  ASSERT (SELECT facts = '{}'::jsonb AND confirmed = '[]'::jsonb AND created_at IS NOT NULL FROM api.checklists WHERE code = 'T-0001'), 'facts, confirmed and created_at have defaults';
  BEGIN INSERT INTO api.checklists (code, service_code, confirmed) VALUES ('T-0002', '1.004873', '{"a":1}'); ASSERT false, 'confirmed must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.checklists (code, service_code) VALUES ('T-0001', '1.004873'); ASSERT false, 'code is unique';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  DELETE FROM api.checklists WHERE code = 'T-0001'; ASSERT NOT EXISTS (SELECT 1 FROM api.checklists WHERE code = 'T-0001'), 'the BFF purges expired checklists';
  INSERT INTO api.checklists (code, service_code) VALUES ('T-0001', '1.004873');
  BEGIN INSERT INTO api.checklists (code) VALUES ('T-0003'); ASSERT false, 'service_code is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.checklists; ASSERT false, 'checklists are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.checklists; ASSERT false, 'anonymous callers never read checklists';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.checklists (code, service_code) VALUES ('T-0004', 'x'); ASSERT false, 'anonymous callers never write checklists';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
