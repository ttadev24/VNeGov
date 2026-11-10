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
CREATE TABLE IF NOT EXISTS api.law_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_law text NOT NULL,
  to_law text NOT NULL,
  effective_from date NOT NULL,
  status text NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap', 'da-duyet', 'da-phat-hanh')),
  source text NOT NULL CHECK (source IN ('ai', 'bang-doi-chieu')),
  model text,
  -- An AI draft inserts its lines one by one: fewer lines than this means it is still being drafted.
  expected_items int NOT NULL DEFAULT 0 CHECK (expected_items >= 0),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_by text,
  approved_at timestamptz,
  published jsonb NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS law_updates_laws_idx ON api.law_updates (from_law, to_law, created_at DESC);
COMMENT ON TABLE api.law_updates IS 'Bản cập nhật căn cứ khi luật cũ được thay bằng luật mới: bản nháp do AI hay bảng đối chiếu soạn, Bộ duyệt rồi phát hành';
COMMENT ON COLUMN api.law_updates.expected_items IS 'Số điều cũ bản nháp sẽ có; số dòng ít hơn nghĩa là AI còn đang soạn';
COMMENT ON COLUMN api.law_updates.published IS 'Các lần phát hành: [{code, ref, version, at, by}]';

CREATE TABLE IF NOT EXISTS api.law_update_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  update_id uuid NOT NULL REFERENCES api.law_updates,
  old_article text NOT NULL,
  proposal jsonb NOT NULL,
  decision text NOT NULL DEFAULT 'chua' CHECK (decision IN ('chua', 'chap-nhan', 'sua', 'bac')),
  final jsonb,
  review jsonb NOT NULL DEFAULT '[]',
  UNIQUE (update_id, old_article)
);
COMMENT ON TABLE api.law_update_items IS 'Mỗi điều cũ đang được trích là một dòng, dùng chung cho mọi thủ tục trích nó';
COMMENT ON COLUMN api.law_update_items.proposal IS 'Đề xuất đã qua máy kiểm nguyên văn; không sửa được sau khi chèn';
COMMENT ON COLUMN api.law_update_items.review IS 'Vết quyết định, mới nhất trước: [{action, before, after, by, at}]';

CREATE TABLE IF NOT EXISTS api.law_update_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  update_id uuid NOT NULL REFERENCES api.law_updates,
  code text NOT NULL,
  note_old text,
  note_final text,
  desc_old text,
  desc_final text,
  check_result jsonb,
  UNIQUE (update_id, code)
);
COMMENT ON TABLE api.law_update_notes IS 'Lời ghi chú thời hạn và lệ phí của từng thủ tục trong bản cập nhật, kèm kết quả kiểm số';

-- What the checker or the model proposed stays as it was, on the update and old article it was made for, so the trail
-- can always show what the reviewer changed.
CREATE OR REPLACE FUNCTION api.forbid_proposal_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'proposal, update_id and old_article of api.law_update_items cannot change after insert';
END $$;
DROP TRIGGER IF EXISTS proposal_fixed ON api.law_update_items;
CREATE TRIGGER proposal_fixed BEFORE UPDATE ON api.law_update_items FOR EACH ROW
  WHEN (OLD.proposal IS DISTINCT FROM NEW.proposal OR OLD.update_id IS DISTINCT FROM NEW.update_id
        OR OLD.old_article IS DISTINCT FROM NEW.old_article)
  EXECUTE FUNCTION api.forbid_proposal_change();
REVOKE EXECUTE ON FUNCTION api.forbid_proposal_change() FROM PUBLIC;

-- BFF-only, like api.service_readings: users never reach these through PostgREST, and rows are never deleted.
REVOKE ALL ON api.law_updates, api.law_update_items, api.law_update_notes FROM app_user;
GRANT SELECT, INSERT, UPDATE ON api.law_updates, api.law_update_items, api.law_update_notes TO app_service;

NOTIFY pgrst, 'reload schema';
