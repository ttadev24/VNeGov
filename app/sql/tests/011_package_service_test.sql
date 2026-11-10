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
-- Run twice: the migration runs at every start-up, so running it again must change nothing and not fail.
ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS service jsonb;
ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS service jsonb;
DO $$ BEGIN
  ASSERT (SELECT data_type FROM information_schema.columns WHERE table_schema = 'api' AND table_name = 'packages' AND column_name = 'service') = 'jsonb', 'service is jsonb';
  ASSERT (SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'api' AND table_name = 'packages' AND column_name = 'service') = 'YES', 'a row kept before the column has no service';
  -- One privilege per call: a list passes when any one of them is held.
  ASSERT has_column_privilege('app_service', 'api.packages', 'service', 'SELECT'), 'the BFF reads service';
  ASSERT has_column_privilege('app_service', 'api.packages', 'service', 'INSERT'), 'the BFF writes service on a new row';
  ASSERT has_column_privilege('app_service', 'api.packages', 'service', 'UPDATE'), 'the BFF writes service on a held row';
  ASSERT NOT has_column_privilege('app_user', 'api.packages', 'service', 'SELECT'), 'users never read packages';
END $$;
ROLLBACK;
