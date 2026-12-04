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
-- Mức quyền MCP: «level» ghi việc đổi mức (Chỉ đọc hay Sửa thủ tục), «draft» ghi một bản nháp do MCP soạn; ref là mã thủ tục của bản nháp.
ALTER TABLE api.mcp_events DROP CONSTRAINT IF EXISTS mcp_events_kind_check;
ALTER TABLE api.mcp_events ADD CONSTRAINT mcp_events_kind_check CHECK (kind IN ('call', 'grant', 'revoke', 'create', 'level', 'draft'));
ALTER TABLE api.mcp_events ADD COLUMN IF NOT EXISTS ref text;

-- Quyền của bảng đã có từ 013_mcp.sql và phủ cả cột mới: BFF-only, chỉ thêm, không sửa hay xoá.
NOTIFY pgrst, 'reload schema';
