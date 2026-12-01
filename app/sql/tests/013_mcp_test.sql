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
INSERT INTO api.mcp_events (kind, username, tool, ok, status, ms, client) VALUES ('call', 'mcp.t@example.vn', 'tra_cuu', true, 200, 12, 'mcp-claude');
INSERT INTO api.mcp_events (kind, username, actor) VALUES ('grant', 'mcp.t@example.vn', 'tester');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.mcp_events WHERE username = 'mcp.t@example.vn') = 2, 'the BFF writes and reads events';
  ASSERT (SELECT bool_and(at IS NOT NULL) FROM api.mcp_events), 'at has a default';
  BEGIN INSERT INTO api.mcp_events (kind) VALUES ('xoa'); ASSERT false, 'kind is call, grant, revoke or create';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.mcp_events (username) VALUES ('x'); ASSERT false, 'kind is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
  BEGIN DELETE FROM api.mcp_events; ASSERT false, 'events are never deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE api.mcp_events SET ok = false; ASSERT false, 'events are never changed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.mcp_events; ASSERT false, 'events are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.mcp_events (kind) VALUES ('call'); ASSERT false, 'users must not write events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.mcp_events; ASSERT false, 'anonymous callers never read events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
