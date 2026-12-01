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
INSERT INTO api.questions (id, code, question, status, drafted_by, draft, due_at) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'HD-DASH-0001', 'Câu hỏi quá hạn', 'moi', NULL, NULL, now() - interval '1 day'),
  ('00000000-0000-4000-8000-0000000000a2', 'HD-DASH-0002', 'Câu hỏi còn hạn', 'cho-duyet', 'chuyen.vien', '{}', now() + interval '2 days'),
  ('00000000-0000-4000-8000-0000000000a3', 'HD-DASH-0003', 'Câu hỏi đã gộp', 'da-gop', NULL, NULL, now() - interval '3 days');
INSERT INTO api.usage_events (kind, service_code, ward_code, at)
SELECT 'hoi', NULL, NULL, now() FROM generate_series(1, 10);
INSERT INTO api.usage_events (kind, service_code, ward_code, at) VALUES
  ('tra-loi-ngay', NULL, NULL, now()), ('tra-loi-ngay', NULL, NULL, now()), ('tra-loi-ngay', NULL, NULL, now()), ('tra-loi-ngay', NULL, NULL, now()),
  ('khong-can-cu', NULL, NULL, now()), ('gui-can-bo', NULL, NULL, now()), ('gui-can-bo', NULL, NULL, now() - interval '1 day'),
  ('hoi', NULL, NULL, now() - interval '40 days'),
  ('lap-phieu', '1.004873', NULL, now() - interval '10 hours'), ('doc-giay', '1.004873', NULL, now() - interval '10 hours' + interval '30 minutes'),
  ('lap-phieu', '1.004873', NULL, now() - interval '8 hours'), ('doc-giay', '1.001193', NULL, now() - interval '8 hours' + interval '10 minutes'),
  ('lap-phieu', '1.001193', NULL, now() - interval '6 hours'), ('doc-giay', '1.001193', NULL, now() - interval '3 hours');

SET LOCAL ROLE app_service;
DO $$ DECLARE s jsonb; BEGIN
  s := api.dashboard_stats(7);
  ASSERT (s ->> 'days')::int = 7, 'days are echoed';
  ASSERT (s ->> 'asked')::int = 10, 'an event older than the window is not counted';
  ASSERT jsonb_array_length(s -> 'by_day') = 7, 'one entry per day, empty days included';
  ASSERT (s -> 'by_day' -> 6 ->> 'asked')::int = 10 AND (s -> 'by_day' -> 6 ->> 'forwarded')::int = 1, 'today is the last entry';
  ASSERT (s -> 'by_day' -> 5 ->> 'forwarded')::int = 1, 'yesterday forwarded one';
  ASSERT (s -> 'outcomes' -> 'tra-loi-ngay' ->> 'count')::int = 4 AND (s -> 'outcomes' -> 'tra-loi-ngay' ->> 'rate')::numeric = 0.4, 'instant answers are 4 of 10';
  ASSERT (s -> 'outcomes' -> 'khong-can-cu' ->> 'count')::int = 1, 'one question without a basis';
  ASSERT (s -> 'outcomes' -> 'gui-can-bo' ->> 'count')::int = 2, 'two sent to staff';
  ASSERT (s -> 'pending' ->> 'count')::int = 2 AND (s -> 'pending' ->> 'overdue')::int = 1, 'pending counts open questions, overdue the late ones; a merged one is neither';
  ASSERT (s -> 'checklists' ->> 'count')::int = 3 AND (s -> 'checklists' ->> 'with_reading')::int = 1, 'only the sheet with a reading of its procedure within an hour counts';
  ASSERT (s -> 'checklists' ->> 'rate')::numeric = 0.3333, 'rate is rounded to four places';
  ASSERT s -> 'top_services' = '[]'::jsonb AND s -> 'top_wards' = '[]'::jsonb, 'events without a code have no top entry';
  ASSERT (api.dashboard_stats(30) ->> 'asked')::int = 10 AND (api.dashboard_stats(60) ->> 'asked')::int = 11, 'a longer window reaches older events';
  BEGIN PERFORM api.dashboard_stats(0); ASSERT false, 'days must be at least 1';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN PERFORM api.dashboard_stats(91); ASSERT false, 'days must be at most 90';
  EXCEPTION WHEN raise_exception THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.dashboard_stats(7); ASSERT false, 'users never call the dashboard directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
