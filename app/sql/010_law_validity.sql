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

-- The last day a law applies (null: no end day known). Nullable on purpose: only a source states an end, and the
-- seed writes null for a law file without one.
ALTER TABLE api.laws ADD COLUMN IF NOT EXISTS effective_to date;
COMMENT ON COLUMN api.laws.effective_to IS 'Ngày cuối cùng văn bản còn hiệu lực (gồm cả ngày đó); null nếu chưa có ngày hết hiệu lực';

NOTIFY pgrst, 'reload schema';
