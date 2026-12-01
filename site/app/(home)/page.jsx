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
import { AskDemo } from '@/components/home/AskDemo';
import { Dock } from '@/components/home/Dock';
import { Hero } from '@/components/home/Hero';
import { HomeNav } from '@/components/home/HomeNav';
import { LoopStory } from '@/components/home/LoopStory';
import { TechStrip } from '@/components/home/TechStrip';

function lawLabel(quoteId, clause) {
  const match = /^nd-(\d+)-(\d{4})\/dieu-(\d+)$/.exec(quoteId);
  if (!match) throw new Error(`home.json: unexpected ask.quoteId "${quoteId}"`);
  const [, number, year, article] = match;
  return `Điều ${article}${clause ? ` khoản ${clause}` : ''} NĐ ${number}/${year}`;
}

function clauseOf(quote) {
  const match = /^(\d+)\. /.exec(quote);
  if (!match) throw new Error(`home.json: quote "${quote.slice(0, 40)}" does not start with a clause number`);
  return match[1];
}

function feeLabel(feeNote) {
  const match = /Nghị quyết (\d+\/\d{4})\/NQ-HĐND.*Phụ lục, mục ([\w.]+)\)/.exec(feeNote);
  if (!match) throw new Error(`home.json: unexpected ask.feeNote "${feeNote}"`);
  return `NQ ${match[1]}, Phụ lục ${match[2]}`;
}

// The hero shows the ward that the "Hỏi thử" example settles on: the first new ward of Hiệp Thành.
// Matched by code, because Quận 12 also had a Phường Hiệp Thành.
const HIEP_THANH_THU_DAU_MOT = '25741';

function hiepThanh({ olds, news }) {
  const old = olds.find((entry) => entry[4] === HIEP_THANH_THU_DAU_MOT);
  if (!old) throw new Error(`home.json: ward code ${HIEP_THANH_THU_DAU_MOT} is missing from wards.olds`);
  const [name, district, , newIdxs] = old;
  return { name, district, newWards: newIdxs.map((i) => news[i]) };
}

const shortName = (name) => name.replace(/^(Phường|Xã|Thành phố|Quận|Huyện|Thị xã) /, '');

// A long clause is shown up to a word break, marked as cut; the full sentence stays in home.json.
function excerpt(text, max) {
  if (text.length <= max) return text;
  return `${text.slice(0, text.lastIndexOf(' ', max))} ...`;
}

// Only the few values the "Hỏi thử" frame shows go to the client, not the whole ward list.
function askProps(ask, ward) {
  return {
    oldWard: shortName(ward.name),
    district: shortName(ward.district),
    newWards: ward.newWards,
    newWardsShort: ward.newWards.map(shortName),
    serviceCode: ask.serviceCode,
    fee: ask.fee.toLocaleString('vi-VN'),
    feeRaw: ask.fee,
    feeLabel: feeLabel(ask.feeNote),
    feeNote: ask.feeNote,
    days: String(ask.processingDays).padStart(2, '0'),
    processingDays: ask.processingDays,
    deadlineLabel: lawLabel(ask.quoteId, clauseOf(ask.quoteDeadline)),
    quoteDeadline: ask.quoteDeadline,
    quoteId: ask.quoteId,
    docs: ask.docs,
    docsLabel: lawLabel(ask.docsQuoteId, clauseOf(ask.quoteDocs)),
    quoteDocs: excerpt(ask.quoteDocs, 260),
    feeLawId: ask.feeLawId,
  };
}

export default function HomePage() {
  const ward = hiepThanh(home.wards);
  return (
    <>
      <Ambient />
      <div className="wrap">
        <HomeNav />
        <Hero
          law={lawLabel(home.ask.quoteId)}
          ward={ward.newWards[0]}
          serviceCode={home.ask.serviceCode}
        />
        <TechStrip />
        <AskDemo ask={askProps(home.ask, ward)} />
        <LoopStory quoteId={home.ask.quoteId} />
      </div>
      <Dock />
    </>
  );
}
