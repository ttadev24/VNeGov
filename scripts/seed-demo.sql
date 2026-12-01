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

-- Illustrative data for scripts/seed-demo.py; run through
--   docker compose exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -v overdue=HD-xxxx-xxxx,HD-yyyy-yyyy
-- api.usage_events has no write API, so these counts go in here. They hold only counts: no question text and no asker.
-- Running it twice doubles the counts; the seed script refuses to run on a stack that already has data.
BEGIN;

-- Questions that missed their date: the due date (and the day they were asked) moves back, the status stays.
UPDATE api.questions
SET due_at = now() - make_interval(days => 1 + (abs(hashtext(code)) % 3)),
    created_at = now() - make_interval(days => 3 + (abs(hashtext(code)) % 3))
WHERE code = ANY (string_to_array(:'overdue', ','))
  AND status IN ('moi', 'lam-ro', 'dang-soan', 'cho-dan', 'cho-duyet');

-- 30 Vietnam days, today included. Per day each kind gets base + (day * step) % spread events, so the chart moves
-- without a random source and the same run always gives the same shape.
WITH plan(kind, base, spread, step) AS (VALUES
  ('hoi', 8, 7, 5),
  ('tra-loi-ngay', 5, 5, 3),
  ('khong-can-cu', 1, 3, 4),
  ('hoi-lai', 1, 3, 2),
  ('doc-giay', 2, 3, 4),
  ('lap-phieu', 2, 3, 5),
  ('gui-can-bo', 1, 2, 3)
),
days AS (
  SELECT d, date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - make_interval(days => d) AS day
  FROM generate_series(0, 29) AS d
),
events AS (
  SELECT p.kind, d.d, d.day, n
  FROM plan p
  CROSS JOIN days d
  CROSS JOIN LATERAL generate_series(1, p.base + (d.d * p.step) % p.spread) AS n
)
INSERT INTO api.usage_events (kind, service_code, ward_code, at)
SELECT kind,
       (ARRAY['1.000894', '1.001193', '1.004873', '2.000815'])[1 + (n + d) % 4],
       (ARRAY['26740', '25747'])[1 + (n + d) % 2],
       (day + make_interval(mins => 420 + (n * 53 + d * 29) % 660)) AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM events
WHERE (day + make_interval(mins => 420 + (n * 53 + d * 29) % 660)) AT TIME ZONE 'Asia/Ho_Chi_Minh' <= now();

COMMIT;
