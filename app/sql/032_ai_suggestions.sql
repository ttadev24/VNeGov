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
-- One-time backfill: readings made before this column existed were never reviewed through the pending-suggestions flow, so they must not block a submit.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'api' AND table_name = 'service_readings' AND column_name = 'dismissed_at') THEN
    ALTER TABLE api.service_readings ADD COLUMN dismissed_at timestamptz;
    UPDATE api.service_readings SET dismissed_at = now() WHERE kind = 'form' AND applied_at IS NULL;
  END IF;
END $$;
ALTER TABLE api.service_readings ADD COLUMN IF NOT EXISTS dismissed_at timestamptz;
COMMENT ON COLUMN api.service_readings.dismissed_at IS 'Lúc cán bộ bỏ lần đọc chưa áp dụng; null khi chưa bỏ. Lần đọc không bao giờ bị xoá, chỉ được đánh dấu bỏ';

CREATE TABLE IF NOT EXISTS api.rule_suggestions (
  service_code text NOT NULL, -- no foreign key: a new service has no row in api.services yet, like api.service_readings
  article text NOT NULL,
  created_by text NOT NULL,
  rules jsonb NOT NULL CHECK (jsonb_typeof(rules) = 'array' AND jsonb_array_length(rules) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (service_code, created_by, article)
);
COMMENT ON TABLE api.rule_suggestions IS 'Đề xuất quy tắc AI chưa dùng và chưa bỏ, riêng từng người làm: mỗi người một dòng cho mỗi điều luật; đề xuất mới thay đề xuất cũ; dùng hoặc bỏ một phần thì cập nhật dòng, hết quy tắc thì xoá dòng';
COMMENT ON COLUMN api.rule_suggestions.article IS 'Điều luật mà các quy tắc đề xuất dựa vào';
COMMENT ON COLUMN api.rule_suggestions.created_by IS 'Người làm đã yêu cầu AI đề xuất; chỉ người đó thấy và rà';
COMMENT ON COLUMN api.rule_suggestions.rules IS 'Mảng quy tắc đề xuất, không rỗng';

-- BFF-only, like api.service_readings.
REVOKE ALL ON api.rule_suggestions FROM app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.rule_suggestions TO app_service;

NOTIFY pgrst, 'reload schema';
