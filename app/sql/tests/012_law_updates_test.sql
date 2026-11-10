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
BEGIN;
-- Run twice: the migration runs at every start-up, so its trigger statements must replace what is there and not fail.
CREATE OR REPLACE FUNCTION api.forbid_proposal_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'proposal, update_id and old_article of api.law_update_items cannot change after insert';
END $$;
DROP TRIGGER IF EXISTS proposal_fixed ON api.law_update_items;
CREATE TRIGGER proposal_fixed BEFORE UPDATE ON api.law_update_items FOR EACH ROW
  WHEN (OLD.proposal IS DISTINCT FROM NEW.proposal OR OLD.update_id IS DISTINCT FROM NEW.update_id
        OR OLD.old_article IS DISTINCT FROM NEW.old_article)
  EXECUTE FUNCTION api.forbid_proposal_change();
CREATE OR REPLACE FUNCTION api.forbid_proposal_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'proposal, update_id and old_article of api.law_update_items cannot change after insert';
END $$;
DROP TRIGGER IF EXISTS proposal_fixed ON api.law_update_items;
CREATE TRIGGER proposal_fixed BEFORE UPDATE ON api.law_update_items FOR EACH ROW
  WHEN (OLD.proposal IS DISTINCT FROM NEW.proposal OR OLD.update_id IS DISTINCT FROM NEW.update_id
        OR OLD.old_article IS DISTINCT FROM NEW.old_article)
  EXECUTE FUNCTION api.forbid_proposal_change();
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM pg_trigger WHERE tgrelid = 'api.law_update_items'::regclass AND NOT tgisinternal) = 1, 'one trigger after two runs';
END $$;

SET LOCAL ROLE app_service;
INSERT INTO api.law_updates (id, from_law, to_law, effective_from, source, model, expected_items, created_by)
VALUES ('00000000-0000-4000-8000-000000000012', 't-luat-cu', 't-luat-moi', '2027-03-01', 'ai', 'm', 2, 'tester');
INSERT INTO api.law_updates (from_law, to_law, effective_from, source, created_by)
VALUES ('t-luat-khac', 't-luat-moi', '2027-03-01', 'bang-doi-chieu', 'tester');
INSERT INTO api.law_update_items (update_id, old_article, proposal)
VALUES ('00000000-0000-4000-8000-000000000012', 't-luat-cu/dieu-5', '{"source":"ai","to":[{"article":3,"quote_new":"x"}],"checks":{"old":true,"new":[true]}}');
INSERT INTO api.law_update_notes (update_id, code, note_old, note_final, check_result)
VALUES ('00000000-0000-4000-8000-000000000012', 't.thu-tuc', 'cũ', 'mới', '{"ok":true,"problems":[]}');
-- The reviewer's decision and trail are written to the same row; only the proposal and what the line is about are fixed.
UPDATE api.law_update_items SET decision = 'chap-nhan', final = '{"to":[]}',
  review = '[{"action":"chap-nhan","before":{"decision":"chua","final":null},"after":{"decision":"chap-nhan","final":{"to":[]}},"by":"tester","at":"2026-11-10T00:00:00Z"}]'
WHERE old_article = 't-luat-cu/dieu-5';
UPDATE api.law_updates SET status = 'da-duyet', approved_by = 'tester', approved_at = now(), published = '[{"code":"t.thu-tuc"}]'
WHERE id = '00000000-0000-4000-8000-000000000012';
UPDATE api.law_update_items SET proposal = proposal WHERE old_article = 't-luat-cu/dieu-5';
DO $$ BEGIN
  ASSERT (SELECT status FROM api.law_updates WHERE id = '00000000-0000-4000-8000-000000000012') = 'da-duyet', 'the BFF approves an update';
  ASSERT (SELECT decision FROM api.law_update_items WHERE old_article = 't-luat-cu/dieu-5') = 'chap-nhan', 'the BFF records a decision';
  ASSERT (SELECT jsonb_array_length(review) FROM api.law_update_items WHERE old_article = 't-luat-cu/dieu-5') = 1, 'the BFF records the trail';
  ASSERT (SELECT expected_items FROM api.law_updates WHERE id = '00000000-0000-4000-8000-000000000012') = 2, 'the draft knows how many lines it will have';
  ASSERT (SELECT decision FROM api.law_update_items WHERE old_article = 't-luat-cu/dieu-5') IS NOT NULL, 'decision has a default';
  BEGIN UPDATE api.law_update_items SET proposal = '{"to":[]}' WHERE old_article = 't-luat-cu/dieu-5'; ASSERT false, 'the proposal cannot change';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  -- A line moved to another update or another article would carry its proposal and trail where they were never made.
  BEGIN UPDATE api.law_update_items SET old_article = 't-luat-cu/dieu-6' WHERE old_article = 't-luat-cu/dieu-5'; ASSERT false, 'the old article of a line cannot change';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN UPDATE api.law_update_items SET update_id = (SELECT id FROM api.law_updates WHERE from_law = 't-luat-khac')
    WHERE old_article = 't-luat-cu/dieu-5'; ASSERT false, 'a line cannot move to another update';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN INSERT INTO api.law_update_items (update_id, old_article, proposal)
    VALUES ('00000000-0000-4000-8000-000000000012', 't-luat-cu/dieu-5', '{}'); ASSERT false, 'one line per old article in an update';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN INSERT INTO api.law_update_notes (update_id, code) VALUES ('00000000-0000-4000-8000-000000000012', 't.thu-tuc'); ASSERT false, 'one note per procedure in an update';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN INSERT INTO api.law_update_items (update_id, old_article, proposal) VALUES ('00000000-0000-4000-8000-000000000012', 't-luat-cu/dieu-6', NULL); ASSERT false, 'a line needs a proposal';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
  BEGIN INSERT INTO api.law_update_items (update_id, old_article, proposal) VALUES (gen_random_uuid(), 't-luat-cu/dieu-6', '{}'); ASSERT false, 'a line belongs to an update';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN UPDATE api.law_update_items SET decision = 'giu' WHERE old_article = 't-luat-cu/dieu-5'; ASSERT false, 'decision is chua, chap-nhan, sua or bac';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN UPDATE api.law_updates SET status = 'xong'; ASSERT false, 'status is nhap, da-duyet or da-phat-hanh';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.law_updates (from_law, to_law, effective_from, source, created_by) VALUES ('a', 'b', '2027-03-01', 'tay', 'tester'); ASSERT false, 'source is ai or bang-doi-chieu';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN UPDATE api.law_updates SET expected_items = -1; ASSERT false, 'expected_items is not negative';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN DELETE FROM api.law_update_items; ASSERT false, 'lines are never deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM api.law_updates; ASSERT false, 'updates are never deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM api.law_update_notes; ASSERT false, 'notes are never deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.law_updates; ASSERT false, 'updates are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.law_update_items; ASSERT false, 'lines are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.law_update_notes; ASSERT false, 'notes are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO api.law_updates (from_law, to_law, effective_from, source, created_by) VALUES ('a', 'b', '2027-03-01', 'ai', 'user'); ASSERT false, 'users must not write updates';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.law_update_items; ASSERT false, 'anonymous callers never read lines';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
