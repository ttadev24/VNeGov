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
CREATE TABLE IF NOT EXISTS api.trial_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref text NOT NULL,
  luong_hash text NOT NULL CHECK (luong_hash ~ '^[0-9a-f]{64}$'),
  run_by text NOT NULL,
  process_instance_id text,
  sample text,
  own_files boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'dang-chay' CHECK (status IN ('dang-chay', 'xong', 'bo')),
  state jsonb NOT NULL DEFAULT '{}',
  result jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS trial_runs_ref_idx ON api.trial_runs (ref, finished_at DESC);
COMMENT ON TABLE api.trial_runs IS 'Các lượt chạy thử một quy trình trên Flowable: nhật ký và trạng thái ở state, tóm tắt ở result. Không chứa nội dung tệp; tệp cán bộ thả chỉ nằm trong bộ nhớ của BFF';

-- BFF-only, like api.service_workflows.
REVOKE ALL ON api.trial_runs FROM app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.trial_runs TO app_service;

NOTIFY pgrst, 'reload schema';
