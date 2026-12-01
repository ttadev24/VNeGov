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
  INSERT INTO api.trial_runs (id, ref, luong_hash, run_by)
  VALUES ('00000000-0000-4000-8000-000000000c01', 't.trial', repeat('a', 64), 'chuyen.vien');
  ASSERT (SELECT status FROM api.trial_runs WHERE id = '00000000-0000-4000-8000-000000000c01') = 'dang-chay', 'a new run is in progress';
  ASSERT (SELECT own_files FROM api.trial_runs WHERE id = '00000000-0000-4000-8000-000000000c01') = false, 'own files default to off';
  ASSERT (SELECT state FROM api.trial_runs WHERE id = '00000000-0000-4000-8000-000000000c01') = '{}'::jsonb, 'state starts empty';

  UPDATE api.trial_runs SET status = 'xong', result = '{"ok":true}', finished_at = now() WHERE id = '00000000-0000-4000-8000-000000000c01';
  ASSERT (SELECT status FROM api.trial_runs WHERE id = '00000000-0000-4000-8000-000000000c01') = 'xong', 'the BFF may update a run';

  BEGIN INSERT INTO api.trial_runs (ref, luong_hash, run_by) VALUES ('t.trial', 'khong-phai-bam', 'chuyen.vien');
    ASSERT false, 'luong_hash must be a 64-char hex digest';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.trial_runs (ref, luong_hash, run_by, status) VALUES ('t.trial', repeat('a', 64), 'chuyen.vien', 'khac');
    ASSERT false, 'status must be one of dang-chay, xong, bo';
  EXCEPTION WHEN check_violation THEN NULL; END;

  DELETE FROM api.trial_runs WHERE id = '00000000-0000-4000-8000-000000000c01';
  ASSERT NOT EXISTS (SELECT 1 FROM api.trial_runs WHERE id = '00000000-0000-4000-8000-000000000c01'), 'the BFF may delete a run';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.trial_runs; ASSERT false, 'trial runs are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
