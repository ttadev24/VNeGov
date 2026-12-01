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
  ASSERT (SELECT form = '{}'::jsonb AND others = '{}'::jsonb AND unknown_papers = '[]'::jsonb FROM api.checklists WHERE code = 'T-0001'), 'form, others and unknown_papers have defaults';
  ASSERT (SELECT outcome IS NULL AND checked_at IS NULL AND rechecked_at IS NULL AND question_code IS NULL AND notify_email IS NULL FROM api.checklists WHERE code = 'T-0001'), 'a new checklist has no check, question or email';
  BEGIN INSERT INTO api.checklists (code, service_code, outcome) VALUES ('T-0002', '1.004873', 'dat'); ASSERT false, 'an unknown outcome is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.checklists (code, service_code, form) VALUES ('T-0003', '1.004873', '[]'); ASSERT false, 'form must be an object';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.checklists (code, service_code, others) VALUES ('T-0004', '1.004873', '[]'); ASSERT false, 'others must be an object';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.checklists (code, service_code, unknown_papers) VALUES ('T-0005', '1.004873', '{}'); ASSERT false, 'unknown_papers must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE api.checklists SET outcome = 'du' WHERE code = 'T-0001';
  UPDATE api.checklists SET outcome = 'thieu' WHERE code = 'T-0001';
  UPDATE api.checklists SET outcome = 'chua-du-can-cu', checked_at = now(), rechecked_at = now(), question_code = 'T-HD-0001', notify_email = 'mau@example.org' WHERE code = 'T-0001';
  ASSERT (SELECT outcome = 'chua-du-can-cu' AND question_code = 'T-HD-0001' FROM api.checklists WHERE code = 'T-0001'), 'the BFF saves a check result and its question';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.checklists; ASSERT false, 'checklists stay BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
