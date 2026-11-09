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
DO $$ DECLARE a uuid; b uuid; v jsonb; BEGIN
  a := api.issue_document('{"process_instance_id":"t1","service_code":"xac-nhan-hon-nhan","holder_name":"Nguyễn Văn An","holder_birth_date":"1990-05-01","ward_code":"26740","expires_at":"2099-01-01T00:00:00Z","pdf_sha256":"ab","approved_by":"lanhdao.saigon","owner":"dan.an"}');
  b := api.issue_document('{"process_instance_id":"t1","service_code":"xac-nhan-hon-nhan","holder_name":"Nguyễn Văn An","holder_birth_date":"1990-05-01","ward_code":"26740","expires_at":"2099-01-01T00:00:00Z","pdf_sha256":"ab","approved_by":"lanhdao.saigon","owner":"dan.an"}');
  ASSERT a = b, 'idempotent per process';
  v := api.verify_document(jsonb_build_object('id', a));
  ASSERT v->>'status' = 'hop-le', v::text;
  ASSERT v->>'holder' = 'Nguyễn V. A.', v->>'holder';
  ASSERT v ? 'service_name' AND v ? 'ward_name' AND v ? 'issued_at' AND v ? 'expires_at' AND v->'revoked_at' = 'null'::jsonb, v::text;
  ASSERT v->>'ward_name' = 'Phường Sài Gòn', v->>'ward_name';
  ASSERT v->>'service_name' = 'xac-nhan-hon-nhan', 'an unknown service falls back to its code';
  INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by) VALUES ('xac-nhan-hon-nhan', 'Cấp Giấy xác nhận thử', '{}', 'noi-cu-tru', 'xuat-ban', 'test');
  ASSERT api.verify_document(jsonb_build_object('id', a))->>'service_name' = 'Cấp Giấy xác nhận thử', 'service name comes from api.services';
  ASSERT v->'trial' = 'false'::jsonb, 'a citizen document is not trial data';
  b := api.issue_document('{"process_instance_id":"t-guest","service_code":"xac-nhan-hon-nhan","holder_name":"Khách CD34","holder_birth_date":"1990-01-01","ward_code":"26740","expires_at":"2099-01-01T00:00:00Z","pdf_sha256":"cd","approved_by":"lanhdao.saigon","owner":"khach-ab12cd34"}');
  ASSERT api.verify_document(jsonb_build_object('id', b)) -> 'trial' = 'true'::jsonb, 'a guest document is trial data';
  ASSERT position('khach-' IN api.verify_document(jsonb_build_object('id', b))::text) = 0, 'the guest name must not leak';
  ASSERT position('dan.an' IN v::text) = 0, 'the owner must not leak';
  ASSERT position('Nguyễn Văn An' IN v::text) = 0 AND position('1990' IN v::text) = 0, 'full name and birth date must not leak';
  ASSERT api.verify_document(jsonb_build_object('id', a, 'at', '2100-01-01T00:00:00Z'::timestamptz))->>'status' = 'het-han';
  PERFORM api.revoke_document(jsonb_build_object('id', a, 'reason', 'test', 'actor', 'lanhdao.saigon'));
  v := api.verify_document(jsonb_build_object('id', a));
  ASSERT v->>'status' = 'da-thu-hoi' AND (v->>'revoked_at')::timestamptz <= clock_timestamp(), v::text;
  ASSERT api.verify_document(jsonb_build_object('id', gen_random_uuid()))->>'status' = 'khong-ton-tai';
  ASSERT api.verify_document('{"id":"not-a-uuid"}')->>'status' = 'khong-ton-tai';
  ASSERT (api.verify_ledger()->>'ok')::bool;
  BEGIN PERFORM api.revoke_document(jsonb_build_object('id', a, 'reason', 'r', 'actor', 'x')); ASSERT false, 'double revoke';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN PERFORM api.revoke_document(jsonb_build_object('id', gen_random_uuid(), 'reason', 'r', 'actor', 'x')); ASSERT false, 'unknown';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  -- A BFF-supplied id is kept.
  ASSERT api.issue_document('{"id":"b6a1c0de-0000-4000-8000-000000000001","process_instance_id":"t2","service_code":"khai-sinh","holder_name":"Trần Thị Bình","ward_code":"26740","expires_at":"2099-01-01T00:00:00Z","pdf_sha256":"cd","approved_by":"lanhdao.saigon"}')
    = 'b6a1c0de-0000-4000-8000-000000000001';
  -- Required fields are enforced.
  BEGIN PERFORM api.issue_document('{"process_instance_id":"t3","service_code":"khai-sinh","ward_code":"26740","expires_at":"2099-01-01T00:00:00Z","pdf_sha256":"cd","approved_by":"x"}');
    ASSERT false, 'holder_name is required';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
  PERFORM set_config('test.ward_docs', (SELECT count(*) FROM api.documents WHERE ward_code = '26740')::text, true);
END $$;

-- app_user reads through the view: the filer sees own documents, a ward role sees own ward; nobody writes.
SET LOCAL ROLE app_user;
SELECT set_config('request.jwt.claims', '{"preferred_username":"dan.an"}', true);
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.document_list) = 1;
  ASSERT (SELECT status FROM api.document_list) = 'da-thu-hoi';
  BEGIN PERFORM count(*) FROM api.document_events; ASSERT false, 'app_user reads raw events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.documents (process_instance_id, service_code, holder_name, ward_code, issued_at, expires_at, pdf_sha256, approved_by)
    VALUES ('x', 'x', 'x', 'x', now(), now(), 'x', 'x'); ASSERT false, 'app_user insert';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM api.issue_document('{}'); ASSERT false, 'app_user execute';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims', '{"preferred_username":"dan.binh"}', true);
DO $$ BEGIN ASSERT (SELECT count(*) FROM api.document_list) = 0; END $$;
-- Citizens write api.requests: a forged row for someone else's process must not open the document.
INSERT INTO api.requests (process_instance_id, process_key, service_code, ward_code, title) VALUES ('t1', 'xac-nhan-hon-nhan', '1.001193', '26740', 'Giả');
DO $$ BEGIN ASSERT (SELECT count(*) FROM api.document_list) = 0, 'forged request row must not grant access'; END $$;
DO $$ DECLARE r text; BEGIN
  -- the three ward roles see the documents of their own ward and no other ward's
  FOREACH r IN ARRAY ARRAY['mot-cua', 'cong-chuc', 'lanh-dao'] LOOP
    PERFORM set_config('request.jwt.claims', jsonb_build_object('preferred_username', r || '.saigon', 'realm_access', jsonb_build_object('roles', jsonb_build_array(r)), 'ward_code', '26740')::text, true);
    ASSERT (SELECT count(*) FROM api.document_list) = current_setting('test.ward_docs')::int, r || ' sees exactly the ward''s documents';
    PERFORM set_config('request.jwt.claims', jsonb_build_object('preferred_username', r || '.phucuong', 'realm_access', jsonb_build_object('roles', jsonb_build_array(r)), 'ward_code', '25747')::text, true);
    ASSERT (SELECT count(*) FROM api.document_list) = 0, r || ' of another ward sees nothing';
  END LOOP;
  -- a role outside the three sees no ward documents, even with the ward's code
  FOREACH r IN ARRAY ARRAY['citizen', 'designer', 'officer'] LOOP
    PERFORM set_config('request.jwt.claims', jsonb_build_object('preferred_username', 'x.' || r, 'realm_access', jsonb_build_object('roles', jsonb_build_array(r)), 'ward_code', '26740')::text, true);
    ASSERT (SELECT count(*) FROM api.document_list) = 0, r || ' sees no ward documents';
  END LOOP;
END $$;

-- Owner level: triggers block UPDATE/DELETE/TRUNCATE; tampering breaks the chain.
RESET ROLE;
DO $$ DECLARE v jsonb; target bigint; BEGIN
  SELECT e.seq INTO target FROM api.document_events e JOIN api.documents d ON d.id = e.document_id
  WHERE d.process_instance_id = 't2' AND e.kind = 'cap';
  ASSERT (api.verify_ledger()->>'ok')::bool;
  BEGIN
    SET LOCAL session_replication_role = replica;
    UPDATE api.documents SET holder_name = 'Giả mạo' WHERE process_instance_id = 't2';
    SET LOCAL session_replication_role = origin;
    v := api.verify_ledger();
    ASSERT NOT (v->>'ok')::bool AND (v->>'first_broken_seq')::bigint = target, v::text;
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'undo', SQLERRM; END;
  ASSERT (api.verify_ledger()->>'ok')::bool, 'undone';
END $$;
DO $$ DECLARE v jsonb; BEGIN
  BEGIN UPDATE api.documents SET holder_name = 'x'; ASSERT false, 'update must fail';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN DELETE FROM api.documents; ASSERT false, 'delete must fail';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN UPDATE api.document_events SET reason = 'x'; ASSERT false, 'update must fail';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  ALTER TABLE api.document_events DISABLE TRIGGER USER;
  UPDATE api.document_events SET reason = 'gia mao' WHERE seq = (SELECT max(seq) FROM api.document_events);
  ALTER TABLE api.document_events ENABLE TRIGGER USER;
  v := api.verify_ledger();
  ASSERT NOT (v->>'ok')::bool AND (v->>'first_broken_seq')::bigint = (SELECT max(seq) FROM api.document_events), v::text;
END $$;
ROLLBACK;
