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
INSERT INTO api.requests (owner, process_instance_id, process_key, service_code, ward_code, title) VALUES
  ('khach-ab12cd34', 'g1', 'k', '1.004873', '26740', 'Khách 1'),
  ('khach-ab12cd34', 'g2', 'k', '1.004873', '26740', 'Khách 2'),
  ('dan.an', 'c1', 'k', '1.004873', '26740', 'Người dân');
SET LOCAL ROLE app_service;
DO $$ BEGIN
  ASSERT (SELECT array_agg(x ORDER BY x) FROM api.guest_requests('{"owner":"khach-ab12cd34"}') x) = ARRAY['g1', 'g2'], 'the guest''s processes';
  ASSERT api.purge_guest_requests('{"owner":"khach-ab12cd34"}') = 2, 'both guest rows go';
  ASSERT api.purge_guest_requests('{"owner":"khach-ab12cd34"}') = 0, 'running again is harmless';
  BEGIN PERFORM api.purge_guest_requests('{"owner":"dan.an"}'); ASSERT false, 'a citizen is never purged';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN PERFORM api.guest_requests('{}'); ASSERT false, 'no owner';
  EXCEPTION WHEN raise_exception THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN ASSERT (SELECT count(*) FROM api.requests WHERE owner = 'dan.an' AND process_instance_id = 'c1') = 1, 'the citizen row stays'; END $$;
SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.purge_guest_requests('{"owner":"khach-ab12cd34"}'); ASSERT false, 'app_user cannot purge';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- A guest must not delete or rewrite its rows: that would lift the case cap and point the sweep at another process.
  BEGIN DELETE FROM api.requests; ASSERT false, 'app_user deletes request rows';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE api.requests SET process_instance_id = 'x'; ASSERT false, 'app_user rewrites request rows';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
