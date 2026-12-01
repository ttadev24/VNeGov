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
-- Needs api.question_messages (018). The column is added with IF NOT EXISTS and no row is touched, so a re-run on every start ends in the same state.
ALTER TABLE api.question_messages ADD COLUMN IF NOT EXISTS choice text;
COMMENT ON COLUMN api.question_messages.choice IS 'Giá trị lựa chọn người dân bấm; NULL khi gõ tay hoặc tin của Sở';

NOTIFY pgrst, 'reload schema';
