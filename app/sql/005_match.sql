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
-- Nearest chunks to a query embedding (cosine). Called by the BFF as app_service through PostgREST /rpc.
-- A long article is stored as parts '<id>#p<n>'. Articles replaced by a newer one are never returned: the assistant must not cite them.

CREATE OR REPLACE FUNCTION api.match_chunks(query_embedding vector(1024), k int)
RETURNS TABLE (source_kind text, source_id text, text text, score float8)
LANGUAGE sql STABLE AS $$
  SELECT c.source_kind, c.source_id, c.text, 1 - (c.embedding <=> query_embedding) AS score
  FROM api.chunks c
  WHERE c.embedding IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM api.law_articles a
                    WHERE c.source_kind = 'article' AND a.id = regexp_replace(c.source_id, '#p\d+$', '') AND a.replaced_by IS NOT NULL)
  ORDER BY c.embedding <=> query_embedding
  LIMIT k
$$;

REVOKE ALL ON FUNCTION api.match_chunks(vector, int) FROM PUBLIC, app_user;
GRANT EXECUTE ON FUNCTION api.match_chunks(vector, int) TO app_service;

NOTIFY pgrst, 'reload schema';
