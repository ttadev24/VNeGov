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
DO $$ BEGIN
  INSERT INTO api.agent_runs (id, service_code, agent, created_by, status)
  VALUES ('00000000-0000-4000-8000-000000000d01', 't.agent', 'dung-thu-tuc', 'chuyen.vien', 'chay');
  ASSERT (SELECT files FROM api.agent_runs WHERE id = '00000000-0000-4000-8000-000000000d01') = '[]'::jsonb, 'files start empty';
  INSERT INTO api.agent_events (run_id, seq, type) VALUES ('00000000-0000-4000-8000-000000000d01', 1, 'run.start'), ('00000000-0000-4000-8000-000000000d01', 2, 'step.start');
  ASSERT (SELECT count(*) FROM api.agent_events WHERE run_id = '00000000-0000-4000-8000-000000000d01') = 2, 'the BFF may add events';
  ASSERT (SELECT data FROM api.agent_events WHERE run_id = '00000000-0000-4000-8000-000000000d01' AND seq = 1) = '{}'::jsonb, 'event data starts empty';

  UPDATE api.agent_runs SET status = 'xong', ended_at = now(), bundle = '00000000-0000-4000-8000-000000000db1' WHERE id = '00000000-0000-4000-8000-000000000d01';
  ASSERT (SELECT bundle FROM api.agent_runs WHERE id = '00000000-0000-4000-8000-000000000d01') = '00000000-0000-4000-8000-000000000db1', 'the BFF may update a run';

  BEGIN INSERT INTO api.agent_events (run_id, seq, type) VALUES ('00000000-0000-4000-8000-000000000d01', 1, 'run.start');
    ASSERT false, 'seq is unique within a run';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN INSERT INTO api.agent_runs (service_code, agent, created_by, status) VALUES ('t.agent', 'dung-thu-tuc', 'chuyen.vien', 'la');
    ASSERT false, 'status must be one of chay, cho, xong, loi, huy';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- The trace is append-only for the BFF; runs leave only through api.prune_agent_runs.
  BEGIN UPDATE api.agent_events SET type = 'khac'; ASSERT false, 'events cannot be rewritten';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM api.agent_events; ASSERT false, 'events cannot be deleted directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM api.agent_runs; ASSERT false, 'runs cannot be deleted directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

DO $$ BEGIN
  PERFORM api.prune_agent_runs(90); -- clears old runs a used database may hold, so the count below is exact
  INSERT INTO api.agent_runs (id, service_code, agent, created_by, status, bundle, started_at) VALUES
    ('00000000-0000-4000-8000-000000000d02', 't.agent', 'dung-thu-tuc', 'chuyen.vien', 'xong', NULL, now() - interval '100 days'),
    ('00000000-0000-4000-8000-000000000d03', 't.agent', 'dung-thu-tuc', 'chuyen.vien', 'xong', '00000000-0000-4000-8000-000000000db1', now() - interval '100 days'),
    ('00000000-0000-4000-8000-000000000d04', 't.agent', 'dung-thu-tuc', 'chuyen.vien', 'xong', NULL, now() - interval '1 day');
  INSERT INTO api.agent_events (run_id, seq, type) VALUES ('00000000-0000-4000-8000-000000000d02', 1, 'run.start');

  ASSERT api.prune_agent_runs(90) = 1, 'only the old run without a bundle is pruned';
  ASSERT NOT EXISTS (SELECT 1 FROM api.agent_runs WHERE id = '00000000-0000-4000-8000-000000000d02'), 'the old run without a bundle is gone';
  ASSERT NOT EXISTS (SELECT 1 FROM api.agent_events WHERE run_id = '00000000-0000-4000-8000-000000000d02'), 'its events are gone with it';
  ASSERT EXISTS (SELECT 1 FROM api.agent_runs WHERE id = '00000000-0000-4000-8000-000000000d03'), 'a run tied to a bundle is kept';
  ASSERT EXISTS (SELECT 1 FROM api.agent_runs WHERE id = '00000000-0000-4000-8000-000000000d04'), 'a recent run is kept';
END $$;

DO $$ BEGIN
  BEGIN PERFORM api.prune_agent_runs(0); ASSERT false, 'a retention of 0 days is refused';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN PERFORM api.prune_agent_runs(NULL); ASSERT false, 'a missing retention is refused';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.agent_runs; ASSERT false, 'agent runs are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.agent_events; ASSERT false, 'agent events are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM api.prune_agent_runs(90); ASSERT false, 'only the BFF prunes';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.agent_runs; ASSERT false, 'anon cannot read agent runs';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.agent_events; ASSERT false, 'anon cannot read agent events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM api.prune_agent_runs(90); ASSERT false, 'anon cannot prune';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
