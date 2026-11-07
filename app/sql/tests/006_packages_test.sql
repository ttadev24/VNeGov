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
DO $$ DECLARE v jsonb; BEGIN
  PERFORM api.append_package_event('{"kind":"cai","package_ref":"2.000815/hcm@1.0.0","reason":null,"actor":"quantri"}');
  PERFORM api.append_package_event('{"kind":"tu-choi","package_ref":"khong-ro","reason":"sai chữ ký","actor":"quantri"}');
  v := api.verify_package_ledger();
  ASSERT (v->>'ok')::boolean AND (v->>'events')::int >= 2, v::text;
  ASSERT v ? 'first_broken_seq' AND v->'first_broken_seq' = 'null'::jsonb, v::text;
  BEGIN
    UPDATE api.package_events SET actor = 'x';
    RAISE EXCEPTION 'update must be refused';
  EXCEPTION WHEN insufficient_privilege OR raise_exception THEN
    ASSERT SQLERRM NOT LIKE 'update must%', SQLERRM;
  END;
  BEGIN PERFORM api.append_package_event('{"kind":"khac","package_ref":"x","actor":"quantri"}'); ASSERT false, 'unknown kind';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN PERFORM api.append_package_event('{"kind":"cai","package_ref":"x"}'); ASSERT false, 'actor is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;

  INSERT INTO api.trusted_publishers (id, name, public_key, fingerprint, added_by) VALUES ('t-pub', 'Thử', 'k', 'f', 'seed');
  INSERT INTO api.package_sources (name, url, publisher_id) VALUES ('Thử', 'http://t.test', 't-pub');
  ASSERT (SELECT enabled FROM api.package_sources WHERE url = 'http://t.test');
  BEGIN INSERT INTO api.package_sources (name, url, publisher_id) VALUES ('Trùng', 'http://t.test', 't-pub'); ASSERT false, 'duplicate url';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO api.packages (code, publisher_id, version, layer, effective_from, reviewed, based_on, manifest, signature, sha256, storage_key, file, name)
  VALUES ('t.goi', 't-pub', '1.0.0', 'tinh', '2026-01-01', false, '{}', '{}', 's', 'h', 'packages/t', 't', 'Thử');
  ASSERT (SELECT legislation FROM api.packages WHERE code = 't.goi') = '[]'::jsonb;
  BEGIN UPDATE api.packages SET layer = 'huyen'; ASSERT false, 'unknown layer';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN DELETE FROM api.packages; ASSERT false, 'packages are kept';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('t.goi', 'Thử', '{}', 'bat-ky', 'xuat-ban', 'test');
  INSERT INTO api.installations (service_code, package_ref, installed_by) VALUES ('t.goi', 't.goi/t-pub@1.0.0', 'quantri');
  DELETE FROM api.installations WHERE service_code = 't.goi';
  DELETE FROM api.package_sources WHERE url = 'http://t.test';
  ASSERT (SELECT count(*) FROM api.trusted_publishers WHERE id = 't-pub') = 1, 'removing a source keeps the key';
END $$;

SET LOCAL ROLE app_user;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['trusted_publishers', 'package_sources', 'packages', 'installations', 'package_events'] LOOP
    BEGIN EXECUTE format('SELECT 1 FROM api.%I', t); ASSERT false, 'app_user reads ' || t;
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  BEGIN PERFORM api.append_package_event('{}'); ASSERT false, 'app_user execute';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM api.verify_package_ledger(); ASSERT false, 'app_user verify';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- Owner level: triggers block UPDATE/DELETE/TRUNCATE; tampering breaks the chain.
RESET ROLE;
DO $$ DECLARE v jsonb; BEGIN
  BEGIN UPDATE api.package_events SET reason = 'x'; ASSERT false, 'update must fail';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN DELETE FROM api.package_events; ASSERT false, 'delete must fail';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN TRUNCATE api.package_events; ASSERT false, 'truncate must fail';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  ALTER TABLE api.package_events DISABLE TRIGGER USER;
  UPDATE api.package_events SET reason = 'gia mao' WHERE seq = (SELECT max(seq) FROM api.package_events);
  ALTER TABLE api.package_events ENABLE TRIGGER USER;
  v := api.verify_package_ledger();
  ASSERT NOT (v->>'ok')::bool AND (v->>'first_broken_seq')::bigint = (SELECT max(seq) FROM api.package_events), v::text;
END $$;
ROLLBACK;
