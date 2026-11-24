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
-- Run by e2e/teardown.mjs after a browser run: removes what the flows made, never the demo data. The e2e procedures are named
-- e2e-<time>; the questions carry «(kiểm thử» in their text. api.approval_events is left alone: it is append-only (a trigger refuses
-- any delete).
-- ponytail: Flowable instances of the deleted drafts stay; nothing lists them once the rows are gone, clean Flowable too if they ever show.
BEGIN;

DELETE FROM api.trial_runs WHERE ref LIKE 'e2e-%';
DELETE FROM api.drafts WHERE ref LIKE 'e2e-%';
DELETE FROM api.service_rule_versions WHERE service_code LIKE 'e2e-%';
DELETE FROM api.service_workflow_versions WHERE service_code LIKE 'e2e-%';
DELETE FROM api.service_versions WHERE code LIKE 'e2e-%';
DELETE FROM api.service_rules WHERE service_code LIKE 'e2e-%';
DELETE FROM api.service_workflows WHERE service_code LIKE 'e2e-%';
DELETE FROM api.rule_suggestions WHERE service_code LIKE 'e2e-%';
DELETE FROM api.service_readings WHERE service_code LIKE 'e2e-%';
DELETE FROM api.knowledge_items WHERE service_code LIKE 'e2e-%';
DELETE FROM api.services WHERE code LIKE 'e2e-%';

UPDATE api.questions SET merged_into = NULL WHERE merged_into IN (SELECT id FROM api.questions WHERE question LIKE '%(kiểm thử%');
DELETE FROM api.questions WHERE question LIKE '%(kiểm thử%';

COMMIT;
