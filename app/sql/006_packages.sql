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
CREATE TABLE IF NOT EXISTS api.trusted_publishers (
  id text PRIMARY KEY,
  name text NOT NULL,
  public_key text NOT NULL,
  fingerprint text NOT NULL,
  added_by text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE api.trusted_publishers IS 'Khoá công khai của nhà phát hành được tin cậy; tắt hoặc xoá nguồn không xoá khoá';

CREATE TABLE IF NOT EXISTS api.package_sources (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  url text NOT NULL UNIQUE,
  publisher_id text NOT NULL REFERENCES api.trusted_publishers,
  enabled boolean NOT NULL DEFAULT true,
  catalog jsonb,
  last_ok_at timestamptz,
  last_error text
);
COMMENT ON TABLE api.package_sources IS 'Nguồn gói: địa chỉ gốc có danh mục; catalog là bản đệm của lần đọc tốt gần nhất';

CREATE TABLE IF NOT EXISTS api.packages (
  code text NOT NULL,
  publisher_id text NOT NULL REFERENCES api.trusted_publishers,
  version text NOT NULL,
  layer text NOT NULL CHECK (layer IN ('quoc-gia', 'tinh')),
  name text NOT NULL,
  effective_from date NOT NULL,
  reviewed boolean NOT NULL,
  based_on jsonb NOT NULL,
  legislation jsonb NOT NULL DEFAULT '[]',
  manifest jsonb NOT NULL,
  signature text NOT NULL,
  sha256 text NOT NULL,
  file text UNIQUE NOT NULL,
  storage_key text NOT NULL,
  origin_url text,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code, publisher_id, version)
);
COMMENT ON TABLE api.packages IS 'Gói đang giữ trong kho; tệp gói nằm ở kho tệp theo storage_key';

CREATE TABLE IF NOT EXISTS api.installations (
  service_code text PRIMARY KEY REFERENCES api.services,
  package_ref text NOT NULL,
  national_ref text,
  previous text,
  scheduled text,
  scheduled_from date,
  installed_at timestamptz NOT NULL DEFAULT now(),
  installed_by text NOT NULL
);
COMMENT ON TABLE api.installations IS 'Gói đang chạy của từng thủ tục; thủ tục không có dòng ở đây là thủ tục chưa đóng gói';

CREATE TABLE IF NOT EXISTS api.package_events (
  seq bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('cai','hen','nang-cap','go','quay-lai','tu-choi')),
  package_ref text NOT NULL,
  reason text,
  actor text NOT NULL,
  at timestamptz NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL
);
COMMENT ON TABLE api.package_events IS 'Sổ cài gói, chỉ thêm, nối chuỗi băm SHA-256';

CREATE OR REPLACE FUNCTION api.forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only: % on api.% is not allowed', TG_OP, TG_TABLE_NAME;
END $$;
DROP TRIGGER IF EXISTS append_only ON api.package_events;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON api.package_events FOR EACH ROW EXECUTE FUNCTION api.forbid_change();
DROP TRIGGER IF EXISTS append_only_truncate ON api.package_events;
CREATE TRIGGER append_only_truncate BEFORE TRUNCATE ON api.package_events FOR EACH STATEMENT EXECUTE FUNCTION api.forbid_change();

CREATE OR REPLACE FUNCTION api.package_event_hash(prev_hash text, kind text, package_ref text, reason text, actor text, at timestamptz)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', prev_hash, kind, package_ref, coalesce(reason, ''), actor,
    to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')), 'UTF8')), 'hex')
$$;

CREATE OR REPLACE FUNCTION api.append_package_event(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  prev text;
  ts timestamptz;
BEGIN
  -- Serialises writers so seq order equals chain order.
  PERFORM pg_advisory_xact_lock(hashtext('package_events'));
  SELECT e.hash INTO prev FROM api.package_events e ORDER BY e.seq DESC LIMIT 1;
  prev := coalesce(prev, repeat('0', 64));
  ts := clock_timestamp();
  INSERT INTO api.package_events (kind, package_ref, reason, actor, at, prev_hash, hash)
  VALUES (p ->> 'kind', p ->> 'package_ref', p ->> 'reason', p ->> 'actor', ts, prev,
          api.package_event_hash(prev, p ->> 'kind', p ->> 'package_ref', p ->> 'reason', p ->> 'actor', ts));
END $$;

CREATE OR REPLACE FUNCTION api.verify_package_ledger() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  e api.package_events;
  prev text := repeat('0', 64);
  n bigint := 0;
BEGIN
  FOR e IN SELECT * FROM api.package_events ORDER BY seq LOOP
    n := n + 1;
    IF e.prev_hash <> prev OR e.hash <> api.package_event_hash(e.prev_hash, e.kind, e.package_ref, e.reason, e.actor, e.at) THEN
      RETURN jsonb_build_object('ok', false, 'events', n, 'first_broken_seq', e.seq);
    END IF;
    prev := e.hash;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'events', n, 'first_broken_seq', NULL);
END $$;

-- Only the BFF touches packages: users see procedures through api.services, never through these tables.
ALTER TABLE api.trusted_publishers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_all ON api.trusted_publishers;
CREATE POLICY service_all ON api.trusted_publishers TO app_service USING (true) WITH CHECK (true);
ALTER TABLE api.package_sources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_all ON api.package_sources;
CREATE POLICY service_all ON api.package_sources TO app_service USING (true) WITH CHECK (true);
ALTER TABLE api.packages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_all ON api.packages;
CREATE POLICY service_all ON api.packages TO app_service USING (true) WITH CHECK (true);
ALTER TABLE api.installations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_all ON api.installations;
CREATE POLICY service_all ON api.installations TO app_service USING (true) WITH CHECK (true);
ALTER TABLE api.package_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_read ON api.package_events;
CREATE POLICY service_read ON api.package_events FOR SELECT TO app_service USING (true);

-- Default privileges give app_user CRUD on new api tables.
REVOKE ALL ON api.trusted_publishers, api.package_sources, api.packages, api.installations, api.package_events FROM app_user;
REVOKE ALL ON SEQUENCE api.package_sources_id_seq, api.package_events_seq_seq FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.trusted_publishers, api.package_sources, api.packages, api.installations TO app_service;
GRANT DELETE ON api.installations, api.package_sources, api.trusted_publishers TO app_service;
GRANT SELECT ON api.package_events TO app_service;
GRANT USAGE ON SEQUENCE api.package_sources_id_seq TO app_service;

REVOKE EXECUTE ON FUNCTION api.package_event_hash(text, text, text, text, text, timestamptz),
  api.append_package_event(jsonb), api.verify_package_ledger() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.append_package_event(jsonb), api.verify_package_ledger() TO app_service;

NOTIFY pgrst, 'reload schema';
