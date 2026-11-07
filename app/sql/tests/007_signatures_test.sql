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
  VALUES ('t.ky', 'chua-gap', '1.0.0', 'tinh', '2026-01-01', false, '{}', '{}', 's', 'h', 'packages/t.ky', 't.ky', 'Thử');
  INSERT INTO api.package_sources (name, url, publisher_id) VALUES ('Thử', 'http://t-ky.test', 'chua-gap');
  ASSERT (SELECT revocation FROM api.packages WHERE code = 't.ky') IS NULL;

  INSERT INTO api.trusted_publishers (id, name, public_key, fingerprint, added_by, last_seen_at) VALUES ('t-ky', 'Thử', NULL, 'f', 'quantri', now());
  ASSERT (SELECT public_key FROM api.trusted_publishers WHERE id = 't-ky') IS NULL;

  UPDATE api.packages SET revocation = 'chua-kiem', signer = '{"name":"Sở Thử"}' WHERE code = 't.ky';
  BEGIN UPDATE api.packages SET revocation = 'x' WHERE code = 't.ky'; ASSERT false, 'unknown revocation state';
  EXCEPTION WHEN check_violation THEN NULL; END;

  ASSERT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'api' AND indexname = 'documents_pdf_sha256_idx'), 'documents.pdf_sha256 has no index';
END $$;
ROLLBACK;
