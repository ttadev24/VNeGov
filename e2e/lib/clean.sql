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
-- Flowable instances of the deleted drafts stay; nothing lists them once the rows are gone. The approval ledger is append-only and keeps its rows.
-- Real procedure codes start with 1. or 2.; e2e- and 9. are only used for trials.
-- Questions of a trial run, and the knowledge items to delete: the ones approved from them or filed under a trial procedure, unless a question
-- that is not a trial one points at the item too (a trial question merged into a real one shares the real question's item).
CREATE TEMP TABLE clean_questions ON COMMIT DROP AS
  SELECT id, knowledge_id FROM api.questions WHERE question LIKE '%(đợt thử %' OR question LIKE '%(kiểm thử%';
CREATE TEMP TABLE clean_items ON COMMIT DROP AS
  SELECT i.id FROM api.knowledge_items i
  WHERE (i.id IN (SELECT knowledge_id FROM clean_questions) OR i.service_code LIKE 'e2e-%' OR i.service_code LIKE '9.%')
    AND NOT EXISTS (SELECT 1 FROM api.questions q WHERE q.knowledge_id = i.id AND q.id NOT IN (SELECT id FROM clean_questions));
UPDATE api.questions SET merged_into = NULL WHERE merged_into IN (SELECT id FROM clean_questions);
UPDATE api.knowledge_items SET replaced_by = NULL WHERE replaced_by IN (SELECT id FROM clean_items);
DELETE FROM api.drafts WHERE kind = 'tri-thuc' AND ref IN (SELECT id FROM clean_items);
DELETE FROM api.chunks WHERE source_kind = 'hoi-dap' AND source_id IN (SELECT id FROM clean_items);
DELETE FROM api.knowledge_items WHERE id IN (SELECT id FROM clean_items);
DELETE FROM api.questions WHERE id IN (SELECT id FROM clean_questions);

DELETE FROM api.trial_runs WHERE ref LIKE 'e2e-%' OR ref LIKE '9.%';
DELETE FROM api.drafts WHERE ref LIKE 'e2e-%' OR ref LIKE '9.%';
DELETE FROM api.service_rule_versions WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
DELETE FROM api.service_workflow_versions WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
DELETE FROM api.service_versions WHERE code LIKE 'e2e-%' OR code LIKE '9.%';
DELETE FROM api.service_rules WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
DELETE FROM api.service_workflows WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
DELETE FROM api.rule_suggestions WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
DELETE FROM api.service_readings WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
-- An item a real question shares stays, but no longer names the trial procedure.
UPDATE api.knowledge_items SET service_code = NULL WHERE service_code LIKE 'e2e-%' OR service_code LIKE '9.%';
DELETE FROM api.services WHERE code LIKE 'e2e-%' OR code LIKE '9.%';
-- A workflow approved on a real procedure by an older e2e run, which stamped its prompt as 'e2e'.
DELETE FROM api.service_workflow_versions WHERE body ->> 'prompt' = 'e2e';
DELETE FROM api.service_workflows WHERE body ->> 'prompt' = 'e2e';
DELETE FROM api.drafts WHERE kind = 'quy-trinh' AND body ->> 'prompt' = 'e2e';
COMMIT;
