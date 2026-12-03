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
-- dashboard_stats (040): what the Department answered, on time or late, by day, and the counts of the window before.
BEGIN;
SET LOCAL ROLE app_service;
CREATE TEMP TABLE before_stats ON COMMIT DROP AS SELECT api.dashboard_stats(7) AS s;
INSERT INTO api.questions (id, code, question, status, due_at, answered_at) VALUES
  ('00000000-0000-4000-8000-0000000000e1', 'HD-ANS-0001', 'Câu trả lời đúng hạn hôm nay', 'da-tra-loi', now() + interval '1 day', now()),
  ('00000000-0000-4000-8000-0000000000e2', 'HD-ANS-0002', 'Câu trả lời trễ hạn hôm nay', 'da-tra-loi', now() - interval '1 day', now()),
  ('00000000-0000-4000-8000-0000000000e3', 'HD-ANS-0003', 'Câu trả lời đúng hạn tuần trước', 'da-tra-loi', now(), now() - interval '9 days'),
  ('00000000-0000-4000-8000-0000000000e4', 'HD-ANS-0004', 'Câu trả lời quá xa, ngoài cả hai khoảng', 'da-tra-loi', now(), now() - interval '20 days');
INSERT INTO api.usage_events (kind, service_code, ward_code, at) VALUES
  ('hoi', NULL, NULL, now() - interval '9 days'), ('hoi', NULL, NULL, now() - interval '10 days'),
  ('gui-can-bo', NULL, NULL, now() - interval '9 days'), ('tra-loi-ngay', NULL, NULL, now() - interval '10 days'),
  ('lap-phieu', NULL, NULL, now() - interval '9 days');
DO $$ DECLARE b jsonb; s jsonb; BEGIN
  SELECT x.s INTO b FROM before_stats x;
  s := api.dashboard_stats(7);
  ASSERT (s -> 'answered' ->> 'count')::int = (b -> 'answered' ->> 'count')::int + 2, 'two questions answered in the window';
  ASSERT (s -> 'answered' ->> 'on_time')::int = (b -> 'answered' ->> 'on_time')::int + 1, 'one of them by its due date';
  ASSERT (s -> 'by_day' -> 6 ->> 'answered')::int = (b -> 'by_day' -> 6 ->> 'answered')::int + 2, 'today is the day both were answered';
  ASSERT (s -> 'previous' ->> 'answered')::int = (b -> 'previous' ->> 'answered')::int + 1, 'the answer of nine days ago is in the window before, the one of twenty days is in neither';
  ASSERT (s -> 'previous' ->> 'asked')::int = (b -> 'previous' ->> 'asked')::int + 2, 'questions of the window before';
  ASSERT (s -> 'previous' ->> 'forwarded')::int = (b -> 'previous' ->> 'forwarded')::int + 1
     AND (s -> 'previous' ->> 'tra-loi-ngay')::int = (b -> 'previous' ->> 'tra-loi-ngay')::int + 1
     AND (s -> 'previous' ->> 'sheets')::int = (b -> 'previous' ->> 'sheets')::int + 1, 'each count of the window before';
  ASSERT (s ->> 'asked')::int = (b ->> 'asked')::int, 'the window before does not count in this one';
  ASSERT (s -> 'previous' ->> 'since')::timestamptz = (s ->> 'since')::timestamptz - interval '7 days', 'the window before is as long';
END $$;
ROLLBACK;

-- With nothing answered, the rate is null rather than a division by zero: the answers of the last days move far back, for this
-- transaction only.
BEGIN;
UPDATE api.questions SET answered_at = now() - interval '400 days' WHERE answered_at >= now() - interval '3 days';
SET LOCAL ROLE app_service;
DO $$ DECLARE s jsonb; BEGIN
  s := api.dashboard_stats(1);
  ASSERT (s -> 'answered' ->> 'count')::int = 0 AND s -> 'answered' -> 'rate' = 'null'::jsonb, 'no rate without an answer';
  ASSERT s -> 'previous' -> 'on_time_rate' = 'null'::jsonb, 'nor in the window before';
  ASSERT jsonb_typeof(s -> 'by_day' -> 0 -> 'answered') = 'number', 'every day has its answers, zero included';
END $$;
ROLLBACK;
