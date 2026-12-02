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
DO $$ DECLARE a text; b text; BEGIN
  a := api.next_knowledge_id();
  b := api.next_knowledge_id();
  ASSERT a ~ '^KT-[0-9]{4,6}$' AND b ~ '^KT-[0-9]{4,6}$' AND a < b, 'ids are KT- plus a padded counter, increasing: ' || a || ' ' || b;
END $$;

INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at)
VALUES ('KT-9001', 'Hỏi', 'Đáp', '[{"kind":"law","id":"luat-ho-tich-2014/dieu-16"}]', 'chuyen.vien', 'lanh.dao', now());
DO $$ BEGIN
  BEGIN INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at)
    VALUES ('KT-9002', 'x', 'x', '[]', 'cung.nguoi', 'cung.nguoi', now()); ASSERT false, 'drafter and approver must differ';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at)
    VALUES ('KT-12', 'x', 'x', '[]', 'a', 'b', now()); ASSERT false, 'id format';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at)
    VALUES ('KT-9003', 'x', 'x', '{}', 'a', 'b', now()); ASSERT false, 'citations must be an array';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO api.knowledge_items (id, title, answer, citations, drafted_by, approved_by, approved_at, replaced_by)
    VALUES ('KT-9004', 'x', 'x', '[]', 'a', 'b', now(), 'KT-0000'); ASSERT false, 'replaced_by must exist';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  INSERT INTO api.chunks (source_kind, source_id, text) VALUES ('hoi-dap', 'KT-9001', 'x');
  BEGIN INSERT INTO api.chunks (source_kind, source_id, text) VALUES ('khac', 'KT-9001', 'x'); ASSERT false, 'unknown chunk kind';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM api.knowledge_items; ASSERT false, 'knowledge items are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE app_service;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.knowledge_items WHERE id = 'KT-9001') = 1, 'the BFF reads items';
  UPDATE api.knowledge_items SET replaced_by = NULL WHERE id = 'KT-9001';
  BEGIN UPDATE api.knowledge_items SET answer = 'sửa' WHERE id = 'KT-9001'; ASSERT false, 'only replaced_by is writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
