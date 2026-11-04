-- SPDX-License-Identifier: Apache-2.0
BEGIN;
SET LOCAL ROLE app_service;
INSERT INTO api.services (code, name, jsonld, jurisdiction, status, updated_by, draft)
VALUES ('t.draft', 'Nháp', '{}', 'bat-ky', 'nhap', 'seed', NULL), ('t.pub', 'Xuất bản', '{}', 'bat-ky', 'xuat-ban', 'seed', '{"name":"Đang soạn"}');
INSERT INTO api.chunks (source_kind, source_id, text, embedding) VALUES ('service', 't.pub', 'x', array_fill(0.1, ARRAY[1024])::vector);
SET LOCAL ROLE app_user;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.services WHERE code LIKE 't.%') = 1, 'users see only published services';
  PERFORM 1 FROM api.laws, api.law_articles; -- users may read laws
  BEGIN INSERT INTO api.laws VALUES ('x', 'x', 'x', 'x', '2020-01-01', '2020-01-01', 'x'); ASSERT false, 'users must not write laws';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE api.services SET name = 'x'; ASSERT false, 'users must not edit services';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM code, name, jsonld, jurisdiction, status, process_key, updated_by, updated_at FROM api.services;
  BEGIN PERFORM draft FROM api.services; ASSERT false, 'an unpublished draft is BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM api.chunks; ASSERT false, 'chunks are BFF-only';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
