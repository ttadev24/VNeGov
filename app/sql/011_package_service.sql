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
-- The procedure a package runs, kept with it so the version in force on a past or future day can be told (null: kept
-- before this column existed). The table grants of 006 cover the column: only the BFF reads or writes it.
ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS service jsonb;
COMMENT ON COLUMN api.packages.service IS 'Thủ tục của gói: giá trị quốc gia với gói quốc gia, thủ tục đã ghép với gói tỉnh; null với hàng giữ trước khi có cột này';

NOTIFY pgrst, 'reload schema';
