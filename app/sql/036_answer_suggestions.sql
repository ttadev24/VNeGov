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
ALTER TABLE api.rule_suggestions ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT '';
ALTER TABLE api.rule_suggestions ADD COLUMN IF NOT EXISTS option jsonb;
ALTER TABLE api.questions ADD COLUMN IF NOT EXISTS rule_suggested boolean;

-- Every compose start runs this file again: the key is rebuilt only while it lacks `source`, a second run changes nothing.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.key_column_usage
    WHERE table_schema = 'api' AND table_name = 'rule_suggestions' AND constraint_name = 'rule_suggestions_pkey' AND column_name = 'source'
  ) THEN
    ALTER TABLE api.rule_suggestions DROP CONSTRAINT IF EXISTS rule_suggestions_pkey;
    ALTER TABLE api.rule_suggestions ADD PRIMARY KEY (service_code, created_by, article, source);
  END IF;
  ALTER TABLE api.rule_suggestions DROP CONSTRAINT IF EXISTS rule_suggestions_option_check;
  ALTER TABLE api.rule_suggestions ADD CONSTRAINT rule_suggestions_option_check CHECK (option IS NULL OR jsonb_typeof(option) = 'object');
END $$;

COMMENT ON COLUMN api.rule_suggestions.source IS 'Mã câu hỏi (HD-…) của câu trả lời sinh ra đề xuất; rỗng khi đề xuất do người làm yêu cầu từ một điều luật';
COMMENT ON COLUMN api.rule_suggestions.option IS 'Lựa chọn hoàn cảnh mới đề xuất kèm các quy tắc ({fact, value, label, from}); null khi không có hoặc đã giữ';
COMMENT ON COLUMN api.questions.rule_suggested IS 'Sau khi một câu trả lời cho câu hỏi tiền kiểm được duyệt: true nếu đã đề xuất được quy tắc, false nếu không; null khi chưa thử';

NOTIFY pgrst, 'reload schema';
