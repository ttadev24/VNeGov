// ============================================================================
// VNeGov — Chính Quyền Số
// Copyright (C) 2026  HUTECH-FOSS 2026
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
import home from '@/.generated/home.json';
import { Ambient } from '@/components/home/Ambient';
import { Dock } from '@/components/home/Dock';
import { Hero } from '@/components/home/Hero';
import { HomeNav } from '@/components/home/HomeNav';
import { TechStrip } from '@/components/home/TechStrip';

function lawLabel(quoteId) {
  const match = /^nd-(\d+)-(\d{4})\/dieu-(\d+)$/.exec(quoteId);
  if (!match) throw new Error(`home.json: unexpected ask.quoteId "${quoteId}"`);
  const [, number, year, article] = match;
  return `Điều ${article} NĐ ${number}/${year}`;
}

// The hero shows the ward that the "Hỏi thử" example settles on: the first new ward of Hiệp Thành.
// Matched by code, because Quận 12 also had a Phường Hiệp Thành.
const HIEP_THANH_THU_DAU_MOT = '25741';

function answeredWard({ olds, news }) {
  const old = olds.find((entry) => entry[4] === HIEP_THANH_THU_DAU_MOT);
  if (!old) throw new Error(`home.json: ward code ${HIEP_THANH_THU_DAU_MOT} is missing from wards.olds`);
  return news[old[3][0]];
}

export default function HomePage() {
  return (
    <>
      <Ambient />
      <div className="wrap">
        <HomeNav />
        <Hero
          law={lawLabel(home.ask.quoteId)}
          ward={answeredWard(home.wards)}
          serviceCode={home.ask.serviceCode}
        />
        <TechStrip />
      </div>
      <Dock />
    </>
  );
}
