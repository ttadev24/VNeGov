-- ============================================================================
-- VNeGov — Chính Quyền Số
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
INSERT INTO api.support_requests (track_code, conversation) VALUES ('aaaaaaaaaaaaaaaa', 'Xin chào');
DO $$ BEGIN
  ASSERT (SELECT status FROM api.support_requests WHERE track_code = 'aaaaaaaaaaaaaaaa') = 'moi', 'a new request is moi';
  BEGIN INSERT INTO api.support_requests (track_code, conversation, status) VALUES ('bbbbbbbbbbbbbbbb', 'x', 'x');
    ASSERT false, 'status outside the three values';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.support_requests (track_code, conversation) VALUES ('aaaaaaaaaaaaaaaa', 'x');
    ASSERT false, 'duplicate track code';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  UPDATE api.support_requests SET status = 'da-nhan', accepted_by = 'motcua.saigon', accepted_at = now() WHERE track_code = 'aaaaaaaaaaaaaaaa';
  ASSERT (SELECT status FROM api.support_requests WHERE track_code = 'aaaaaaaaaaaaaaaa') = 'da-nhan', 'the BFF updates a request';
  DELETE FROM api.support_requests WHERE track_code = 'aaaaaaaaaaaaaaaa';
  ASSERT (SELECT count(*) FROM api.support_requests) = 0, 'the BFF deletes a request';
END $$;
RESET ROLE;
INSERT INTO api.support_requests (track_code, conversation) VALUES ('cccccccccccccccc', 'Xin chào');
SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM count(*) FROM api.support_requests; ASSERT false, 'app_user reads';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.support_requests (track_code, conversation) VALUES ('dddddddddddddddd', 'x'); ASSERT false, 'app_user inserts';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE api.support_requests SET status = 'xong'; ASSERT false, 'app_user updates';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM api.support_requests; ASSERT false, 'app_user deletes';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
