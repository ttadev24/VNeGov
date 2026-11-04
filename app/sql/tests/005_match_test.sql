-- SPDX-License-Identifier: Apache-2.0
BEGIN;
INSERT INTO api.laws VALUES ('t-law', 'T/1', 'T', 'T', '2020-01-01', '2020-01-01', 'https://x');
INSERT INTO api.law_articles (id, law_slug, number, title, text, replaced_by) VALUES
  ('t-law/dieu-1', 't-law', 1, 'a', 'a', NULL), ('t-law/dieu-2', 't-law', 2, 'b', 'b', 't-law/dieu-1');
INSERT INTO api.chunks (source_kind, source_id, text, embedding) VALUES
  ('article', 't-law/dieu-1', 'near', (SELECT array_fill(0.1, ARRAY[1023]) || 1.0)::vector),
  ('article', 't-law/dieu-2', 'replaced', (SELECT array_fill(0.1, ARRAY[1023]) || 1.0)::vector),
  ('article', 't-law/dieu-2#p2', 'replaced part', (SELECT array_fill(0.1, ARRAY[1023]) || 1.0)::vector),
  ('service', 't.far', 'far', (SELECT 1.0 || array_fill(-0.1, ARRAY[1023]))::vector),
  ('service', 't.unembedded', 'none', NULL);
SET LOCAL ROLE app_service;
DO $$
DECLARE q vector := (SELECT array_fill(0.1, ARRAY[1023]) || 1.0)::vector; r record;
BEGIN
  SELECT * INTO r FROM api.match_chunks(q, 10) WHERE source_id ~ '^t[-.]' ORDER BY score DESC LIMIT 1;
  ASSERT r.source_id = 't-law/dieu-1' AND r.score > 0.99, 'nearest chunk first';
  ASSERT (SELECT count(*) FROM api.match_chunks(q, 1000) WHERE source_id ~ '^t[-.]') = 2, 'replaced article (and its parts) and unembedded chunk are excluded';
  ASSERT (SELECT count(*) FROM api.match_chunks(q, 1)) = 1, 'k limits the result';
END $$;
SET LOCAL ROLE app_user;
DO $$ BEGIN
  BEGIN PERFORM api.match_chunks(array_fill(0.1, ARRAY[1024])::vector, 1); ASSERT false, 'users must not search chunks';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
