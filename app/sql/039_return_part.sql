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
ALTER TABLE api.drafts ADD COLUMN IF NOT EXISTS return_part text;
ALTER TABLE api.drafts DROP CONSTRAINT IF EXISTS drafts_return_part_check;
ALTER TABLE api.drafts ADD CONSTRAINT drafts_return_part_check CHECK (return_part IS NULL OR return_part IN ('to-khai', 'giay-to', 'quy-trinh', 'quy-tac'));
COMMENT ON COLUMN api.drafts.return_part IS 'Tab của trang gói mà Lãnh đạo yêu cầu sửa khi trả về; NULL khi không chọn';
GRANT UPDATE (return_part) ON api.drafts TO app_service;

NOTIFY pgrst, 'reload schema';
