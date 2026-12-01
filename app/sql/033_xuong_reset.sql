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
-- Lets the BFF throw away what an officer was drafting for a procedure without holding DELETE on api.drafts or api.services.
-- Errors: P0404 the procedure does not exist (BFF answers 404); P0409 a part waits for the Lãnh đạo Sở (BFF answers 409).
CREATE OR REPLACE FUNCTION api.reset_service_draft(p_code text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  s api.services;
BEGIN
  -- This lock only makes two resets of one procedure wait for each other (and approve_draft, through its FK key-share lock).
  SELECT * INTO s FROM api.services x WHERE x.code = p_code FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy thủ tục %', p_code USING ERRCODE = 'P0404';
  END IF;
  -- A submission only moves drafts to cho-duyet. Locking them first makes a reset wait for a submission in flight and
  -- see its parts as cho-duyet, so it never deletes the rest of a bundle that is already in review.
  PERFORM 1 FROM api.drafts d WHERE d.ref = p_code AND d.kind IN ('thu-tuc', 'quy-tac', 'quy-trinh')
    AND d.status IN ('nhap', 'tra-ve', 'cho-duyet') FOR UPDATE;
  IF EXISTS (SELECT 1 FROM api.drafts d WHERE d.ref = p_code AND d.kind IN ('thu-tuc', 'quy-tac', 'quy-trinh') AND d.status = 'cho-duyet') THEN
    RAISE EXCEPTION 'Thủ tục % có phần đang chờ duyệt', p_code USING ERRCODE = 'P0409';
  END IF;
  DELETE FROM api.drafts d WHERE d.ref = p_code AND d.kind IN ('thu-tuc', 'quy-tac', 'quy-trinh') AND d.status IN ('nhap', 'tra-ve');
  -- AI output nobody has reviewed belongs to the thrown-away work. A reading is a record, so it is only marked dismissed.
  DELETE FROM api.rule_suggestions WHERE service_code = p_code;
  UPDATE api.service_readings SET dismissed_at = now() WHERE service_code = p_code AND applied_at IS NULL AND dismissed_at IS NULL;
  IF s.status <> 'nhap' THEN
    UPDATE api.services x SET draft = NULL WHERE x.code = p_code;
    RETURN;
  END IF;
  -- A never-published procedure may already have an approved version, rule set or workflow waiting for its day; those
  -- rows reference it, so it stays and only loses its draft.
  BEGIN
    DELETE FROM api.services x WHERE x.code = p_code;
  EXCEPTION WHEN foreign_key_violation THEN
    UPDATE api.services x SET draft = NULL WHERE x.code = p_code;
  END;
END $$;
COMMENT ON FUNCTION api.reset_service_draft(text) IS 'Bỏ bản đang soạn của một thủ tục (bản nháp thủ tục, các bản thảo nhap và tra-ve, đề xuất quy tắc của AI; lần đọc chưa áp dụng được đánh dấu bỏ); thủ tục chưa xuất bản và chưa có gì tham chiếu thì xoá luôn';

REVOKE EXECUTE ON FUNCTION api.reset_service_draft(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.reset_service_draft(text) TO app_service;

NOTIFY pgrst, 'reload schema';
