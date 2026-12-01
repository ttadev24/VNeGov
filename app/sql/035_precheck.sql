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
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS form jsonb NOT NULL DEFAULT '{}';
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS others jsonb NOT NULL DEFAULT '{}';
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS unknown_papers jsonb NOT NULL DEFAULT '[]';
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS outcome text;
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS checked_at timestamptz;
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS rechecked_at timestamptz;
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS question_code text;
ALTER TABLE api.checklists ADD COLUMN IF NOT EXISTS notify_email text;

DO $$
BEGIN
  ALTER TABLE api.checklists DROP CONSTRAINT IF EXISTS checklists_form_check;
  ALTER TABLE api.checklists ADD CONSTRAINT checklists_form_check CHECK (jsonb_typeof(form) = 'object');
  ALTER TABLE api.checklists DROP CONSTRAINT IF EXISTS checklists_others_check;
  ALTER TABLE api.checklists ADD CONSTRAINT checklists_others_check CHECK (jsonb_typeof(others) = 'object');
  ALTER TABLE api.checklists DROP CONSTRAINT IF EXISTS checklists_unknown_papers_check;
  ALTER TABLE api.checklists ADD CONSTRAINT checklists_unknown_papers_check CHECK (jsonb_typeof(unknown_papers) = 'array');
  ALTER TABLE api.checklists DROP CONSTRAINT IF EXISTS checklists_outcome_check;
  ALTER TABLE api.checklists ADD CONSTRAINT checklists_outcome_check CHECK (outcome IS NULL OR outcome IN ('du', 'thieu', 'chua-du-can-cu'));
END $$;

CREATE INDEX IF NOT EXISTS checklists_question_code_idx ON api.checklists (question_code);
CREATE INDEX IF NOT EXISTS checklists_recheck_idx ON api.checklists (service_code, outcome);

COMMENT ON TABLE api.checklists IS 'Phiếu chuẩn bị và hồ sơ tiền kiểm: câu trả lời, giấy đã xác nhận; hồ sơ tiền kiểm đã lưu giữ thêm ô tờ khai người dân xác nhận, dòng «Trường hợp khác», tên giấy chưa biết loại và địa chỉ email, đến khi hết hạn; không lưu ảnh hay giá trị đọc từ ảnh';
COMMENT ON COLUMN api.checklists.notify_email IS 'Địa chỉ email người dân nhập cho hồ sơ này; giữ đến khi hồ sơ hết hạn, chỉ dùng cho thư của hồ sơ (và thư trả lời khi hỏi cán bộ)';

NOTIFY pgrst, 'reload schema';
