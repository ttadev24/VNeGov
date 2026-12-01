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
INSERT INTO api.questions (id, code, question, status, drafted_by, draft, due_at) VALUES
  ('00000000-0000-4000-8000-000000000001', 'HD-TEST-0001', 'Làm khai sinh cần gì?', 'cho-duyet', 'chuyen.vien', '{}', now() + interval '2 days'),
  ('00000000-0000-4000-8000-000000000003', 'HD-TEST-0003', 'Khai sinh cần giấy tờ gì?', 'moi', NULL, NULL, now() + interval '2 days'),
  ('00000000-0000-4000-8000-000000000004', 'HD-TEST-0004', 'Câu hỏi còn mới', 'moi', NULL, NULL, now() + interval '2 days'),
  ('00000000-0000-4000-8000-000000000002', 'HD-TEST-0002', 'Câu hỏi tự duyệt', 'cho-duyet', 'chuyen.vien', '{}', now() + interval '2 days');
UPDATE api.questions SET merged_into = '00000000-0000-4000-8000-000000000001', status = 'da-gop' WHERE code = 'HD-TEST-0003';

SET LOCAL ROLE app_service;
DO $$ DECLARE a text; b text; n bigint; BEGIN
  n := (SELECT count(*) FROM api.approval_events);
  a := api.approve_answer(jsonb_build_object('question_id', '00000000-0000-4000-8000-000000000001', 'approved_by', 'lanh.dao',
    'title', 'Làm khai sinh cần gì?', 'answer', 'Cần giấy chứng sinh.', 'citations', '[{"kind":"law","id":"luat-ho-tich-2014/dieu-16"}]'::jsonb,
    'content_hash', repeat('a', 64)));
  b := api.approve_answer(jsonb_build_object('question_id', '00000000-0000-4000-8000-000000000001', 'approved_by', 'lanh.dao.khac',
    'title', 'x', 'answer', 'x', 'citations', '[]'::jsonb, 'content_hash', repeat('b', 64)));
  ASSERT a ~ '^KT-[0-9]{4,6}$', a;
  ASSERT a = b, 'approve twice returns the same KT id';
  ASSERT (SELECT count(*) FROM api.approval_events) = n + 1, 'approve twice leaves one ledger row';
  ASSERT (SELECT count(*) FROM api.knowledge_items WHERE id = a) = 1, 'one knowledge item';
  ASSERT (SELECT count(*) FROM api.questions WHERE knowledge_id = a AND status = 'da-tra-loi') = 2, 'the question and the one merged into it are answered';
  ASSERT (SELECT answer FROM api.knowledge_items WHERE id = a) = 'Cần giấy chứng sinh.', 'the second call did not replace the answer';
  ASSERT (SELECT drafted_by || '/' || approved_by FROM api.approval_events ORDER BY seq DESC LIMIT 1) = 'chuyen.vien/lanh.dao';
  ASSERT (api.verify_ledger()->>'ok')::bool, 'chain is intact';
  BEGIN PERFORM api.approve_answer(jsonb_build_object('question_id', '00000000-0000-4000-8000-000000000002', 'approved_by', 'chuyen.vien',
      'title', 'x', 'answer', 'x', 'citations', '[]'::jsonb, 'content_hash', repeat('c', 64)));
    ASSERT false, 'self approval raises P0403';
  EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
  BEGIN PERFORM api.approve_answer(jsonb_build_object('question_id', '00000000-0000-4000-8000-000000000004', 'approved_by', 'lanh.dao',
      'title', 'x', 'answer', 'x', 'citations', '[]'::jsonb, 'content_hash', repeat('d', 64)));
    ASSERT false, 'a question that was never awaiting approval raises';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  ASSERT (SELECT status FROM api.questions WHERE code = 'HD-TEST-0002') = 'cho-duyet', 'a refused approval changes nothing';
  ASSERT (SELECT count(*) FROM api.approval_events) = n + 1, 'a refused approval writes no event';
END $$;
SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.approve_answer('{}'); ASSERT false, 'app_user must not approve';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM count(*) FROM api.approval_events; ASSERT false, 'app_user must not read the ledger';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- Owner level: the triggers refuse changes; tampering is found by verify_ledger.
RESET ROLE;
DO $$ BEGIN
  BEGIN UPDATE api.approval_events SET ref = 'x'; ASSERT false, 'UPDATE on approval_events is refused';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN DELETE FROM api.approval_events; ASSERT false, 'DELETE on approval_events is refused';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN TRUNCATE api.approval_events; ASSERT false, 'TRUNCATE on approval_events is refused';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE '%append-only%', SQLERRM; END;
  BEGIN INSERT INTO api.approval_events (kind, ref, content_hash, drafted_by, approved_by, at, prev_hash, hash)
    VALUES ('tra-loi', 'KT-9', repeat('a', 64), 'x', 'x', now(), repeat('0', 64), repeat('0', 64)); ASSERT false, 'four eyes in the table';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
DO $$ DECLARE v jsonb; BEGIN
  ALTER TABLE api.approval_events DISABLE TRIGGER USER;
  UPDATE api.approval_events SET content_hash = repeat('f', 64) WHERE seq = (SELECT max(seq) FROM api.approval_events);
  ALTER TABLE api.approval_events ENABLE TRIGGER USER;
  v := api.verify_ledger();
  ASSERT NOT (v->>'ok')::bool AND (v->>'first_broken_seq')::bigint = (SELECT max(seq) FROM api.approval_events), 'verify_ledger detects a tampered hash: ' || v::text;
END $$;
ROLLBACK;
