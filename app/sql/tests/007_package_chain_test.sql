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
DO $$ BEGIN
  INSERT INTO api.packages (code, publisher_id, version, layer, effective_from, reviewed, based_on, manifest, signature, sha256, storage_key, file, name)
  VALUES ('t.chain', 'khong-co-trong-bang', '1.0.0', 'tinh', '2026-01-01', false, '{}', '{}', 's', 'h', 'packages/c', 'c', 'Thử');
  ASSERT (SELECT manifest_sha256 IS NULL AND chain IS NULL AND signer IS NULL FROM api.packages WHERE code = 't.chain');
  UPDATE api.packages SET manifest_sha256 = 'abc', chain = 'PEM', signer = '{"path":"chung-thu","cn":"Sở"}' WHERE code = 't.chain';
  ASSERT (SELECT signer->>'cn' FROM api.packages WHERE code = 't.chain') = 'Sở';

  INSERT INTO api.package_sources (name, url, publisher_id) VALUES ('Thử', 'http://t7.test', 'khong-co-trong-bang');
  ASSERT (SELECT NOT catalog_signed AND catalog_modified IS NULL AND catalog_signer IS NULL FROM api.package_sources WHERE url = 'http://t7.test');
  UPDATE api.package_sources SET catalog_signed = true, catalog_modified = now(), catalog_signer = '{"path":"ngoai","fingerprint":"f"}' WHERE url = 'http://t7.test';
  BEGIN UPDATE api.package_sources SET catalog_signed = NULL; ASSERT false, 'catalog_signed is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'api' AND table_name = 'packages'
    AND (column_name, data_type) IN (('manifest_sha256', 'text'), ('chain', 'text'), ('signer', 'jsonb'))) = 3, 'packages columns';
  ASSERT (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'api' AND table_name = 'package_sources'
    AND (column_name, data_type) IN (('catalog_modified', 'timestamp with time zone'), ('catalog_signed', 'boolean'), ('catalog_signer', 'jsonb'))) = 3, 'sources columns';
  ASSERT (SELECT count(*) FROM pg_constraint WHERE conname IN ('packages_publisher_id_fkey', 'package_sources_publisher_id_fkey')) = 0, 'publisher FKs dropped';
  ASSERT obj_description('api.trusted_publishers'::regclass) LIKE '%ngoài gốc%';
END $$;
ROLLBACK;
