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
INSERT INTO api.usage_events (kind, service_code, ward_code) VALUES ('hoi', '1.004873', 'x');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.usage_events) = 1, 'the BFF writes and reads usage events';
  ASSERT (SELECT at IS NOT NULL FROM api.usage_events), 'at has a default';
  BEGIN INSERT INTO api.usage_events (kind) VALUES ('la'); ASSERT false, 'an unknown kind is rejected';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.usage_events (service_code) VALUES ('x'); ASSERT false, 'kind is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
  BEGIN DELETE FROM api.usage_events; ASSERT false, 'events are never deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE api.usage_events SET kind = 'hoi'; ASSERT false, 'events are never changed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- No content column exists: only these columns.
  ASSERT (SELECT array_agg(column_name::text ORDER BY column_name) FROM information_schema.columns
          WHERE table_schema = 'api' AND table_name = 'usage_events') = ARRAY['at', 'id', 'kind', 'service_code', 'ward_code'], 'usage events hold no content';
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.usage_events; ASSERT false, 'usage events are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.usage_events; ASSERT false, 'anonymous callers never read usage events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.usage_events (kind) VALUES ('hoi'); ASSERT false, 'anonymous callers never write usage events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
