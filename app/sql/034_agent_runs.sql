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
CREATE TABLE IF NOT EXISTS api.agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_code text NOT NULL, -- no foreign key: a run keeps its trace after "Làm lại từ đầu" deletes a never-published procedure
  agent text NOT NULL,
  created_by text NOT NULL,
  status text NOT NULL CHECK (status IN ('chay', 'cho', 'xong', 'loi', 'huy')),
  model text,
  provider text,
  files jsonb NOT NULL DEFAULT '[]',
  prompt text,
  bundle uuid,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS agent_runs_service_idx ON api.agent_runs (service_code, started_at DESC);
COMMENT ON TABLE api.agent_runs IS 'Mỗi lượt trợ lý chạy cho một thủ tục: ai chạy, mô hình nào, trạng thái. files chỉ ghi tên, mã băm và nhãn của tệp, không chứa nội dung';
COMMENT ON COLUMN api.agent_runs.status IS 'chay: đang chạy; cho: chờ người trả lời; xong; loi; huy';
COMMENT ON COLUMN api.agent_runs.bundle IS 'Gói đã trình gắn với lượt này, ghi lúc trình; lượt có gói không bị xoá theo thời hạn';

CREATE TABLE IF NOT EXISTS api.agent_events (
  run_id uuid REFERENCES api.agent_runs ON DELETE CASCADE,
  seq int NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  type text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (run_id, seq)
);
COMMENT ON TABLE api.agent_events IS 'Dấu vết của một lượt chạy, theo thứ tự seq; chỉ thêm, xoá cùng lượt chạy';

-- BFF-only. The trace is append-only: app_service holds no DELETE, and no UPDATE on events.
REVOKE ALL ON api.agent_runs, api.agent_events FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.agent_runs TO app_service;
GRANT SELECT, INSERT ON api.agent_events TO app_service;

-- Retention: runs older than p_days go away with their events, except those tied to a submitted bundle.
-- Errors: 22023 p_days is missing or below 1, which would otherwise delete every run without a bundle or silently nothing.
CREATE OR REPLACE FUNCTION api.prune_agent_runs(p_days int) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  n int;
BEGIN
  IF p_days IS NULL OR p_days < 1 THEN
    RAISE EXCEPTION 'Số ngày giữ lượt chạy phải từ 1 trở lên' USING ERRCODE = '22023';
  END IF;
  DELETE FROM api.agent_runs r WHERE r.bundle IS NULL AND r.started_at < now() - make_interval(days => p_days);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
COMMENT ON FUNCTION api.prune_agent_runs(int) IS 'Xoá lượt chạy cũ hơn p_days ngày không gắn gói đã trình, kèm sự kiện; trả số lượt đã xoá';

REVOKE EXECUTE ON FUNCTION api.prune_agent_runs(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION api.prune_agent_runs(int) TO app_service;

NOTIFY pgrst, 'reload schema';
