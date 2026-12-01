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
BEGIN;
SET LOCAL ROLE app_service;
CREATE TEMP TABLE before_stats ON COMMIT DROP AS SELECT api.dashboard_stats(7) AS s;
INSERT INTO api.questions (id, code, question, status, due_at) VALUES
  ('00000000-0000-4000-8000-0000000000c1', 'HD-WAIT-0001', 'Câu hỏi chờ người dân trả lời', 'cho-dan', now() - interval '1 day'),
  ('00000000-0000-4000-8000-0000000000c2', 'HD-WAIT-0002', 'Câu hỏi đang soạn quá hạn', 'dang-soan', now() - interval '1 day');
DO $$ DECLARE b jsonb; s jsonb; BEGIN
  SELECT x.s INTO b FROM before_stats x;
  s := api.dashboard_stats(7);
  ASSERT (s -> 'pending' ->> 'count')::int = (b -> 'pending' ->> 'count')::int + 2, 'a question waiting for the citizen is still pending';
  ASSERT (s -> 'pending' ->> 'overdue')::int = (b -> 'pending' ->> 'overdue')::int + 1, 'the clock stops while waiting for the citizen: only the one being drafted is overdue';
END $$;
ROLLBACK;
