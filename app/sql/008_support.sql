-- ============================================================================
-- VNeGov — Chính Quyền Số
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
CREATE TABLE IF NOT EXISTS api.support_requests (
  id bigserial PRIMARY KEY,
  track_code text NOT NULL UNIQUE,
  owner text,
  ward_code text,
  conversation text NOT NULL,
  phone text,
  request_id bigint,
  status text NOT NULL DEFAULT 'moi' CHECK (status IN ('moi', 'da-nhan', 'xong')),
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  accepted_by text,
  done_at timestamptz
);
COMMENT ON TABLE api.support_requests IS 'Yêu cầu hỗ trợ: người dân nhờ cán bộ Một cửa giúp trực tiếp (CONTEXT.md "Yêu cầu hỗ trợ")';
COMMENT ON COLUMN api.support_requests.track_code IS 'Mã theo dõi: người chưa đăng nhập dùng nó để xem trạng thái';
COMMENT ON COLUMN api.support_requests.phone IS 'Số gọi lại; bị xóa khi xong hoặc sau 24 giờ';

-- Only the BFF reads and writes these rows: "same ward" and "the person who sent it" are checked there, as for referred questions.
REVOKE ALL ON api.support_requests FROM app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.support_requests TO app_service;
GRANT USAGE ON SEQUENCE api.support_requests_id_seq TO app_service;

NOTIFY pgrst, 'reload schema';
