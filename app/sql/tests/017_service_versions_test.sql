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
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('t.ver', 'Thử', '{}', 'bat-ky', 'nhap', 'seed');
INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.ver', '2026-06-19', '{"v":1}');
DO $$ BEGIN
  ASSERT (SELECT approved_seq IS NULL FROM api.service_versions WHERE code = 't.ver'), 'approved_seq starts empty';
  INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.ver', '2027-03-01', '{"v":2}');
  ASSERT (SELECT count(*) FROM api.service_versions WHERE code = 't.ver') = 2, 'a procedure keeps one version per effective day';
  BEGIN INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.ver', '2026-06-19', '{}'); ASSERT false, 'one version per code and day';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.khong-co', '2026-06-19', '{}'); ASSERT false, 'versions need an existing service';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN INSERT INTO api.service_versions (code, effective_from) VALUES ('t.ver', '2028-01-01'); ASSERT false, 'jsonld is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_versions; ASSERT false, 'versions are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.service_versions; ASSERT false, 'anonymous callers never read versions';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.service_versions (code, effective_from, jsonld) VALUES ('t.ver', '2029-01-01', '{}'); ASSERT false, 'anonymous callers never write versions';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
