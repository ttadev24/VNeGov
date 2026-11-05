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
-- Tier 2 data, exposed by PostgREST through the gateway. Safe to run many times.

CREATE TABLE IF NOT EXISTS api.requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner text NOT NULL DEFAULT (current_setting('request.jwt.claims', true)::json ->> 'preferred_username'),
  process_instance_id text NOT NULL UNIQUE,
  process_key text NOT NULL,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE api.requests IS 'Đề nghị đã gửi; mỗi người chỉ thấy đề nghị của chính mình';

-- Row-level security: the user name comes from the verified Keycloak token.
ALTER TABLE api.requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_rows ON api.requests;
CREATE POLICY own_rows ON api.requests
  USING (owner = current_setting('request.jwt.claims', true)::json ->> 'preferred_username')
  WITH CHECK (owner = current_setting('request.jwt.claims', true)::json ->> 'preferred_username');

-- Where a request was filed. Older databases may hold rows without them: add with a default, then drop it.
ALTER TABLE api.requests ADD COLUMN IF NOT EXISTS service_code text NOT NULL DEFAULT '';
ALTER TABLE api.requests ADD COLUMN IF NOT EXISTS ward_code text NOT NULL DEFAULT '';
ALTER TABLE api.requests ALTER COLUMN service_code DROP DEFAULT, ALTER COLUMN ward_code DROP DEFAULT;

-- The purchase flow is gone; drop its budget table from databases created earlier.
DROP TABLE IF EXISTS api.budgets;

NOTIFY pgrst, 'reload schema';
