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
-- Manual ticks, warnings and the last update of a checklist (015), and the 'gui-phieu-email' usage kind (016).
-- Ticks and warnings are line keys and rule ids only; nothing read from a paper and no address is stored.
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS ticked jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(ticked) = 'array');
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS issues jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(issues) = 'array');
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 016 declares the kind list inline, so the constraint name is generated. Drop whatever CHECK covers `kind`, then add it back by a fixed name
-- with the old list plus 'gui-phieu-email'. No row is touched, and a re-run on every start ends in the same state.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname FROM pg_constraint con
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
    WHERE con.conrelid = 'api.usage_events'::regclass AND con.contype = 'c' AND att.attname = 'kind'
  LOOP
    EXECUTE format('ALTER TABLE api.usage_events DROP CONSTRAINT %I', c.conname);
  END LOOP;
  ALTER TABLE api.usage_events ADD CONSTRAINT usage_events_kind_check
    CHECK (kind IN ('hoi', 'tra-loi-ngay', 'khong-can-cu', 'hoi-lai', 'doc-giay', 'lap-phieu', 'gui-can-bo', 'gui-phieu-email'));
END $$;

NOTIFY pgrst, 'reload schema';
