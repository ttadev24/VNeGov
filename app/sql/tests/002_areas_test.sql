-- SPDX-License-Identifier: Apache-2.0
BEGIN;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM api.areas) = 168, 'new wards';
  ASSERT (SELECT count(*) FROM api.legacy_areas) = 492, 'legacy rows (Côn Đảo has no old ward)';
  ASSERT NOT EXISTS (SELECT 1 FROM api.legacy_areas GROUP BY code HAVING count(*) FILTER (WHERE is_default) <> 1),
    'each old ward has exactly one default new ward';
  ASSERT (SELECT new_code FROM api.legacy_areas WHERE name = 'Phường Bến Nghé' AND district = 'Quận 1') = '26740';
  ASSERT (SELECT name FROM api.areas WHERE code = '26740') = 'Phường Sài Gòn';
END $$;
ROLLBACK;
