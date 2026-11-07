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
ALTER TABLE api.package_sources DROP CONSTRAINT IF EXISTS package_sources_publisher_id_fkey;
ALTER TABLE api.packages DROP CONSTRAINT IF EXISTS packages_publisher_id_fkey;
COMMENT ON TABLE api.trusted_publishers IS 'Khoá công khai của nhà phát hành ngoài gốc (mã ngoai-); nhà phát hành thuộc cây chứng thư không nằm ở đây; tắt hoặc xoá nguồn không xoá khoá';

ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS manifest_sha256 text;
ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS chain text;
ALTER TABLE api.packages ADD COLUMN IF NOT EXISTS signer jsonb;
COMMENT ON COLUMN api.packages.manifest_sha256 IS 'SHA-256 của manifest.yaml dạng sha256:<hex>, danh tính manifest của gói';
COMMENT ON COLUMN api.packages.chain IS 'Chuỗi chứng thư PEM (lá rồi CA trung gian, không kèm gốc); null với đường ngoai-';
COMMENT ON COLUMN api.packages.signer IS 'Người ký: {path, cn, chain, notAfter} với đường chứng thư hoặc {path, fingerprint} với đường ngoai-';

ALTER TABLE api.package_sources ADD COLUMN IF NOT EXISTS catalog_modified timestamptz;
ALTER TABLE api.package_sources ADD COLUMN IF NOT EXISTS catalog_signed boolean NOT NULL DEFAULT false;
ALTER TABLE api.package_sources ADD COLUMN IF NOT EXISTS catalog_signer jsonb;
COMMENT ON COLUMN api.package_sources.catalog_modified IS 'Thời điểm ký của danh mục đã đệm; danh mục cũ hơn bị coi là phát lại';
COMMENT ON COLUMN api.package_sources.catalog_signed IS 'Nguồn từng ký danh mục; sau đó danh mục chưa ký bị bỏ';
COMMENT ON COLUMN api.package_sources.catalog_signer IS 'Người ký danh mục gần nhất, cùng dạng với api.packages.signer';

NOTIFY pgrst, 'reload schema';
