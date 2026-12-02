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
ALTER TABLE api.service_readings ADD COLUMN IF NOT EXISTS decisions jsonb NOT NULL DEFAULT '{}';
COMMENT ON COLUMN api.service_readings.decisions IS 'Quyết định của cán bộ trên từng mục khi chưa áp dụng: {key: {action, value?}}; giữ lại để tải lại trang không mất';

-- Errors: P0002 no such open-or-closed reading of this officer, P0409 it is already applied or dismissed, 22023 the key is not one of its items.
CREATE OR REPLACE FUNCTION api.decide_reading_item(p_id uuid, p_user text, p_key text, p_decision jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  r api.service_readings%ROWTYPE;
  d jsonb;
BEGIN
  SELECT * INTO r FROM api.service_readings WHERE id = p_id AND created_by = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy lần đọc này' USING ERRCODE = 'P0002';
  END IF;
  IF r.applied_at IS NOT NULL OR r.dismissed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Lần đọc này đã được áp dụng hoặc đã bỏ' USING ERRCODE = 'P0409';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r.items) it WHERE it->>'key' = p_key) THEN
    RAISE EXCEPTION 'Mục % không có trong lần đọc này', p_key USING ERRCODE = '22023';
  END IF;
  IF p_decision IS NULL OR p_decision = 'null'::jsonb THEN
    d := r.decisions - p_key;
  ELSE
    d := jsonb_set(r.decisions, ARRAY[p_key], p_decision);
  END IF;
  UPDATE api.service_readings SET decisions = d WHERE id = p_id;
  RETURN d;
END $$;
COMMENT ON FUNCTION api.decide_reading_item(uuid, text, text, jsonb) IS 'Ghi (hoặc xoá, khi p_decision là null) quyết định trên một mục của lần đọc chưa áp dụng; trả decisions mới';

REVOKE EXECUTE ON FUNCTION api.decide_reading_item(uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.decide_reading_item(uuid, text, text, jsonb) TO app_service;

NOTIFY pgrst, 'reload schema';
