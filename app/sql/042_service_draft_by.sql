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
ALTER TABLE api.services ADD COLUMN IF NOT EXISTS draft_by text;
COMMENT ON COLUMN api.services.draft_by IS 'Tài khoản lưu bản nháp (draft) gần nhất; khác updated_by, cột mà việc xuất bản ghi tên người duyệt';

-- Không cần cấp quyền mới: 004_knowledge.sql cấp cả bảng cho app_service, còn app_user chỉ đọc các cột được liệt kê, không có cột này.
NOTIFY pgrst, 'reload schema';
