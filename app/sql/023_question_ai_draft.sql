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
ALTER TABLE api.questions ADD COLUMN IF NOT EXISTS ai_draft text CHECK (length(ai_draft) <= 2000);
-- Needs api.questions (018). No new grant: 018 grants app_service the whole table and app_user none, which covers this column.
COMMENT ON COLUMN api.questions.ai_draft IS 'Nháp AI soạn gần nhất cho câu hỏi, để Lãnh đạo Sở so với câu trả lời được trình; NULL khi chuyên viên tự soạn';

NOTIFY pgrst, 'reload schema';
