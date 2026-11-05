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
-- Knowledge base: laws in force, ward procedures (JSON-LD) and RAG chunks. Safe to run many times.
-- Rows are loaded by the app at start (app/server/seed.js) from app/data; the vector extension comes from Tier 1 (platform/postgres/init.sh).

CREATE TABLE IF NOT EXISTS api.laws (
  slug text PRIMARY KEY,
  number text NOT NULL,
  title text NOT NULL,
  issuer text NOT NULL,
  effective_from date NOT NULL,
  checked_at date NOT NULL,
  source_url text NOT NULL
);
COMMENT ON TABLE api.laws IS 'Văn bản pháp luật đang có hiệu lực, kèm nguồn và ngày kiểm tra hiệu lực';

CREATE TABLE IF NOT EXISTS api.law_articles (
  id text PRIMARY KEY, -- '<slug>/dieu-<n>', or '<slug>/phu-luc[-<part>]' for an annex
  law_slug text NOT NULL REFERENCES api.laws,
  number int, -- null for an annex
  title text NOT NULL,
  text text NOT NULL,
  replaced_by text,
  UNIQUE (law_slug, number)
);
-- Databases created before annexes were stored had number NOT NULL.
ALTER TABLE api.law_articles ALTER COLUMN number DROP NOT NULL;
COMMENT ON TABLE api.law_articles IS 'Từng Điều (hoặc Phụ lục) của văn bản; replaced_by trỏ tới Điều thay thế (không dùng để trả lời)';

CREATE TABLE IF NOT EXISTS api.services (
  code text PRIMARY KEY,
  name text NOT NULL,
  jsonld jsonb NOT NULL,
  jurisdiction text NOT NULL CHECK (jurisdiction IN ('noi-cu-tru', 'bat-ky')),
  status text NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap', 'xuat-ban')),
  process_key text,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- A designer's unpublished edit; the live version stays in jsonld until the draft is published.
ALTER TABLE api.services ADD COLUMN IF NOT EXISTS draft jsonb;
COMMENT ON TABLE api.services IS 'Thủ tục hành chính cấp xã (JSON-LD GovernmentService); chỉ bản xuất bản hiển thị cho người dùng';

CREATE TABLE IF NOT EXISTS api.chunks (
  id bigserial PRIMARY KEY,
  source_kind text NOT NULL CHECK (source_kind IN ('article', 'service', 'area')),
  source_id text NOT NULL,
  text text NOT NULL,
  embedding vector(1024),
  UNIQUE (source_kind, source_id)
);
COMMENT ON TABLE api.chunks IS 'Đoạn tri thức và embedding cho trợ lý hỏi đáp';
CREATE INDEX IF NOT EXISTS chunks_embedding_idx ON api.chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS api.referred_questions (
  id bigserial PRIMARY KEY,
  question text NOT NULL,
  asked_at timestamptz NOT NULL DEFAULT now(),
  answered boolean NOT NULL DEFAULT false
);
COMMENT ON TABLE api.referred_questions IS 'Câu hỏi trợ lý chưa có căn cứ trả lời, chuyển cho cán bộ';

-- Default privileges give app_user full access to new tables; reference data is read-only for users
-- and written only by the BFF (app_service). Chunks and referred questions are BFF-only.
REVOKE ALL ON api.laws, api.law_articles, api.services, api.chunks, api.referred_questions FROM app_user;
GRANT SELECT ON api.laws, api.law_articles TO app_user;
GRANT SELECT, INSERT, UPDATE ON api.laws, api.law_articles, api.services, api.chunks TO app_service;
GRANT DELETE ON api.law_articles, api.chunks TO app_service; -- seed removes articles dropped from the data
GRANT SELECT, INSERT, UPDATE ON api.referred_questions TO app_service;
GRANT USAGE ON SEQUENCE api.chunks_id_seq, api.referred_questions_id_seq TO app_service;

-- Users see only published procedures and never a pending draft; the BFF sees all of them.
GRANT SELECT (code, name, jsonld, jurisdiction, status, process_key, updated_by, updated_at) ON api.services TO app_user;
ALTER TABLE api.services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS published ON api.services;
CREATE POLICY published ON api.services FOR SELECT TO app_user USING (status = 'xuat-ban');
DROP POLICY IF EXISTS service_all ON api.services;
CREATE POLICY service_all ON api.services TO app_service USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
