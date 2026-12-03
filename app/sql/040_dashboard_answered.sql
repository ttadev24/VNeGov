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
-- What the Department answered, and how each count moved: dashboard_stats (027) gains 'answered' (questions answered in the
-- window, how many on time, the rate), the answers of each day in 'by_day', and 'previous', the counts of the window before of the
-- same length. The rest of its body is the one of 027.
CREATE OR REPLACE FUNCTION api.dashboard_stats(days int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  since timestamptz;
  earlier timestamptz;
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
  -- The window before this one, of the same length: the dashboard says how each count moved.
  earlier := since - make_interval(days => days);

  SELECT jsonb_build_object(
    'days', days,
    'since', since,
    'asked', asked,
    'by_day', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'asked', coalesce(c.asked, 0), 'forwarded', coalesce(c.forwarded, 0), 'answered', coalesce(a.answered, 0)) ORDER BY d.day), '[]'::jsonb)
      FROM generate_series((since AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, interval '1 day') AS d(day)
      LEFT JOIN (
        SELECT (e.at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
               count(*) FILTER (WHERE e.kind = 'hoi') AS asked,
               count(*) FILTER (WHERE e.kind = 'gui-can-bo') AS forwarded
        FROM api.usage_events e WHERE e.at >= since GROUP BY 1
      ) c ON c.day = d.day::date
      LEFT JOIN (
        SELECT (q.answered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS answered
        FROM api.questions q WHERE q.answered_at >= since GROUP BY 1
      ) a ON a.day = d.day::date
    ),
    'outcomes', (
      SELECT jsonb_build_object(
        'tra-loi-ngay', jsonb_build_object('count', count(*) FILTER (WHERE e.kind = 'tra-loi-ngay'), 'rate', round(count(*) FILTER (WHERE e.kind = 'tra-loi-ngay')::numeric / nullif(asked, 0), 4)),
        'khong-can-cu', jsonb_build_object('count', count(*) FILTER (WHERE e.kind = 'khong-can-cu'), 'rate', round(count(*) FILTER (WHERE e.kind = 'khong-can-cu')::numeric / nullif(asked, 0), 4)),
        'gui-can-bo', jsonb_build_object('count', count(*) FILTER (WHERE e.kind = 'gui-can-bo'), 'rate', round(count(*) FILTER (WHERE e.kind = 'gui-can-bo')::numeric / nullif(asked, 0), 4)))
      FROM api.usage_events e WHERE e.at >= since
    ),
    'pending', (
      -- The clock stops while the department waits for the citizen (spec 7.2): a cho-dan question is pending, never overdue. A lam-ro question is pending and can be overdue; da-dong is not pending.
      SELECT jsonb_build_object('count', count(*), 'overdue', count(*) FILTER (WHERE q.due_at < now() AND q.status <> 'cho-dan'))
      FROM api.questions q WHERE q.status IN ('moi', 'dang-soan', 'lam-ro', 'cho-dan', 'cho-duyet')
    ),
    -- What the Department answered in the window: a question is answered once a leader approves its answer (020, answered_at), and
    -- on time when that is no later than its due date. A merged or closed question has no answer of its own and is not counted.
    'answered', (
      SELECT jsonb_build_object('count', count(*), 'on_time', count(*) FILTER (WHERE q.answered_at <= q.due_at),
                                'rate', round(count(*) FILTER (WHERE q.answered_at <= q.due_at)::numeric / nullif(count(*), 0), 4))
      FROM api.questions q WHERE q.answered_at >= since
    ),
    -- The same counts over the window before: no rate when nothing was answered then, so no change is shown against nothing.
    'previous', (
      SELECT jsonb_build_object(
        'since', earlier,
        'asked', count(*) FILTER (WHERE e.kind = 'hoi'),
        'forwarded', count(*) FILTER (WHERE e.kind = 'gui-can-bo'),
        'tra-loi-ngay', count(*) FILTER (WHERE e.kind = 'tra-loi-ngay'),
        'sheets', count(*) FILTER (WHERE e.kind = 'lap-phieu'),
        'answered', (SELECT count(*) FROM api.questions q WHERE q.answered_at >= earlier AND q.answered_at < since),
        'on_time_rate', (SELECT round(count(*) FILTER (WHERE q.answered_at <= q.due_at)::numeric / nullif(count(*), 0), 4)
                         FROM api.questions q WHERE q.answered_at >= earlier AND q.answered_at < since))
      FROM api.usage_events e WHERE e.at >= earlier AND e.at < since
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
