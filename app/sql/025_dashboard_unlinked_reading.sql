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
-- Numbers for the department dashboard over the last `days` days (1 to 90, today included). Needs api.questions (018).
-- Counts only: usage_events holds no question text. 'lap-phieu' with 'doc-giay' of the same procedure within one hour is an
-- approximation (an event carries no session), and the screen says so. A paper read before the citizen picked its procedure
-- (Hỏi đáp's "Tải giấy tờ") is logged with no code; it counts for a sheet made within the hour after it.
CREATE OR REPLACE FUNCTION api.dashboard_stats(days int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  since timestamptz;
  asked bigint;
  sheets bigint;
  result jsonb;
BEGIN
  IF days IS NULL OR days < 1 OR days > 90 THEN
    RAISE EXCEPTION 'days phải từ 1 đến 90';
  END IF;
  -- Days are Vietnam days, so a question at 23:30 counts for the day the person asked it.
  since := (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - make_interval(days => days - 1)) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  SELECT count(*) INTO asked FROM api.usage_events e WHERE e.kind = 'hoi' AND e.at >= since;
  SELECT count(*) INTO sheets FROM api.usage_events e WHERE e.kind = 'lap-phieu' AND e.at >= since;

  SELECT jsonb_build_object(
    'days', days,
    'since', since,
    'asked', asked,
    'by_day', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'asked', coalesce(c.asked, 0), 'forwarded', coalesce(c.forwarded, 0)) ORDER BY d.day), '[]'::jsonb)
      FROM generate_series((since AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, interval '1 day') AS d(day)
      LEFT JOIN (
        SELECT (e.at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
               count(*) FILTER (WHERE e.kind = 'hoi') AS asked,
               count(*) FILTER (WHERE e.kind = 'gui-can-bo') AS forwarded
        FROM api.usage_events e WHERE e.at >= since GROUP BY 1
      ) c ON c.day = d.day::date
    ),
    'outcomes', (
      SELECT jsonb_build_object(
        'tra-loi-ngay', jsonb_build_object('count', count(*) FILTER (WHERE e.kind = 'tra-loi-ngay'), 'rate', round(count(*) FILTER (WHERE e.kind = 'tra-loi-ngay')::numeric / nullif(asked, 0), 4)),
        'khong-can-cu', jsonb_build_object('count', count(*) FILTER (WHERE e.kind = 'khong-can-cu'), 'rate', round(count(*) FILTER (WHERE e.kind = 'khong-can-cu')::numeric / nullif(asked, 0), 4)),
        'gui-can-bo', jsonb_build_object('count', count(*) FILTER (WHERE e.kind = 'gui-can-bo'), 'rate', round(count(*) FILTER (WHERE e.kind = 'gui-can-bo')::numeric / nullif(asked, 0), 4)))
      FROM api.usage_events e WHERE e.at >= since
    ),
    'pending', (
      -- The clock stops while the department waits for the citizen (spec 7.2): a cho-dan question is pending, never overdue.
      SELECT jsonb_build_object('count', count(*), 'overdue', count(*) FILTER (WHERE q.due_at < now() AND q.status <> 'cho-dan'))
      FROM api.questions q WHERE q.status IN ('moi', 'dang-soan', 'cho-dan', 'cho-duyet')
    ),
    'checklists', (
      SELECT jsonb_build_object('count', sheets, 'with_reading', count(*) FILTER (WHERE r.hit), 'rate', round(count(*) FILTER (WHERE r.hit)::numeric / nullif(sheets, 0), 4))
      FROM (
        SELECT EXISTS (
          SELECT 1 FROM api.usage_events g
          WHERE g.kind = 'doc-giay' AND (
            (g.service_code = p.service_code AND g.at BETWEEN p.at - interval '1 hour' AND p.at + interval '1 hour')
            OR (g.service_code IS NULL AND g.at BETWEEN p.at - interval '1 hour' AND p.at)
          )
        ) AS hit
        FROM api.usage_events p WHERE p.kind = 'lap-phieu' AND p.at >= since
      ) r
    ),
    'top_services', (
      SELECT coalesce(jsonb_agg(t ORDER BY t.count DESC, t.code), '[]'::jsonb) FROM (
        SELECT e.service_code AS code, s.name, count(*) AS count
        FROM api.usage_events e LEFT JOIN api.services s ON s.code = e.service_code
        WHERE e.kind = 'hoi' AND e.at >= since AND e.service_code IS NOT NULL
        GROUP BY e.service_code, s.name ORDER BY count(*) DESC, e.service_code LIMIT 5
      ) t
    ),
    'top_wards', (
      SELECT coalesce(jsonb_agg(t ORDER BY t.count DESC, t.code), '[]'::jsonb) FROM (
        SELECT e.ward_code AS code, a.name, count(*) AS count
        FROM api.usage_events e LEFT JOIN api.areas a ON a.code = e.ward_code
        WHERE e.kind = 'hoi' AND e.at >= since AND e.ward_code IS NOT NULL
        GROUP BY e.ward_code, a.name ORDER BY count(*) DESC, e.ward_code LIMIT 5
      ) t
    )
  ) INTO result;
  RETURN result;
END $$;

REVOKE EXECUTE ON FUNCTION api.dashboard_stats(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.dashboard_stats(int) TO app_service;

NOTIFY pgrst, 'reload schema';
