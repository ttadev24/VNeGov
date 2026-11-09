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
-- Guests (CONTEXT.md "Khách") are swept by the BFF a day after they are made. The service role has no grant on
-- api.requests and RLS matches only the owner, so these two functions are its only way in, and only for guests.
CREATE OR REPLACE FUNCTION api.guest_requests(p jsonb) RETURNS SETOF text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF coalesce(p ->> 'owner', '') NOT LIKE 'khach-%' THEN
    RAISE EXCEPTION 'Chỉ dọn được hồ sơ của khách';
  END IF;
  RETURN QUERY SELECT r.process_instance_id FROM api.requests r WHERE r.owner = p ->> 'owner';
END $$;

CREATE OR REPLACE FUNCTION api.purge_guest_requests(p jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  n integer;
BEGIN
  IF coalesce(p ->> 'owner', '') NOT LIKE 'khach-%' THEN
    RAISE EXCEPTION 'Chỉ dọn được hồ sơ của khách';
  END IF;
  DELETE FROM api.requests r WHERE r.owner = p ->> 'owner';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- Users file through INSERT and read their own rows; nothing in the app updates or deletes them. Without this a guest could
-- delete its rows to lift the case cap, or point a row at another process for the sweep to delete.
REVOKE UPDATE, DELETE ON api.requests FROM app_user;

REVOKE EXECUTE ON FUNCTION api.guest_requests(jsonb), api.purge_guest_requests(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.guest_requests(jsonb), api.purge_guest_requests(jsonb) TO app_service;

NOTIFY pgrst, 'reload schema';
