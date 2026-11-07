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
DO $$ DECLARE c record; BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
    WHERE contype = 'f' AND confrelid = 'api.trusted_publishers'::regclass
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
  END LOOP;
END $$;

ALTER TABLE api.trusted_publishers ALTER COLUMN public_key DROP NOT NULL;
ALTER TABLE api.trusted_publishers ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
COMMENT ON TABLE api.trusted_publishers IS 'Sổ nhà phát hành đã từng thấy, để hiển thị; không dùng để quyết định tin';

ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS signer jsonb;
ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS revocation text CHECK (revocation IN ('ok', 'chua-kiem'));

-- lay-ve records a pull whose revocation could not be checked (spec section 10).
ALTER TABLE api.package_events DROP CONSTRAINT IF EXISTS package_events_kind_check;
ALTER TABLE api.package_events ADD CONSTRAINT package_events_kind_check CHECK (kind IN ('cai','hen','nang-cap','go','quay-lai','tu-choi','lay-ve'));

-- /public/verify-pdf looks a file up by its hash.
CREATE INDEX IF NOT EXISTS documents_pdf_sha256_idx ON api.documents (pdf_sha256);

CREATE TABLE IF NOT EXISTS api.crl_cache (
  url text PRIMARY KEY,
  issuer_sha256 text NOT NULL,
  der_base64 text NOT NULL,
  this_update timestamptz NOT NULL,
  next_update timestamptz,
  fetched_at timestamptz NOT NULL
);
ALTER TABLE api.crl_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_all ON api.crl_cache;
CREATE POLICY service_all ON api.crl_cache TO app_service USING (true) WITH CHECK (true);
-- Default privileges give app_user CRUD on new api tables; the cache is the app's own.
REVOKE ALL ON api.crl_cache FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.crl_cache TO app_service;

NOTIFY pgrst, 'reload schema';
