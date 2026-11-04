<!-- SPDX-License-Identifier: Apache-2.0 -->
# Data files

## areas-hcm.csv

HCMC rows of the legacy-to-2025 ward mapping, one row per (old unit, new unit) pair: 493 rows, 168 distinct new wards.
Loaded into `api.areas` and `api.legacy_areas` by `app/sql/002_areas.sql`.

- Source: [tranngocminhhieu/vietnamadminunits](https://github.com/tranngocminhhieu/vietnamadminunits), file `data/processed/convert_legacy_2025_with_location_and_default_ward.csv`, pinned to commit `7fac8c45805aad9916b17237c54baf4502303b93`.
- Licence: MIT, copyright Tran Ngoc Minh Hieu and contributors (`LICENSES/MIT.txt`, declared in `REUSE.toml`).
- Filter: `newProvince = 'Thành phố Hồ Chí Minh'`. Old units come from HCMC, Bình Dương and Bà Rịa - Vũng Tàu.
- Columns: `old_code,old_name,old_district,old_province,new_code,new_name,new_type,is_default,new_lat,new_lon`. Codes have the upstream `.0` stripped; `new_type` is `phuong`, `xa` or `dac-khu`. `is_default` is true for the upstream default new ward, and for an old unit with a single candidate.

One row (Huyện Côn Đảo, which became Đặc khu Côn Đảo as a whole) has no old ward; it supplies the new area only and is skipped for `api.legacy_areas` (492 rows).

Regenerate (needs network, Node 22):

```sh
node scripts/build-areas.mjs
```

To move to a newer upstream, change `SHA` in `scripts/build-areas.mjs` and re-run. Existing databases pick up the data on the next `docker compose up` (the load is an upsert).
