// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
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
import { ArchDiagram } from '@/components/home/ArchDiagram';
import { AskDemo } from '@/components/home/AskDemo';
import { ContributeBento } from '@/components/home/ContributeBento';
import { Dock } from '@/components/home/Dock';
import { Effects } from '@/components/home/Effects';
import { Hero } from '@/components/home/Hero';
import { HomeNav } from '@/components/home/HomeNav';
import { InstallTerminal } from '@/components/home/InstallTerminal';
import { LoopStory } from '@/components/home/LoopStory';
import { SiteFooter } from '@/components/home/SiteFooter';
import { TechStrip } from '@/components/home/TechStrip';
import { WardMerge } from '@/components/home/WardMerge';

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

// The lookup's example buttons, by code: Bến Nghé, Hiệp Thành (Thủ Dầu Một), Linh Đông, Tam Lập.
const PRESET_CODES = ['26740', HIEP_THANH_THU_DAU_MOT, '26821', '25876'];

const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

function mergeProps({ olds, news, provinces, counts }) {
  const presets = PRESET_CODES.map((code) => {
    const index = olds.findIndex((entry) => entry[4] === code);
    if (index < 0) throw new Error(`home.json: ward code ${code} is missing from wards.olds`);
    return { index, label: shortName(olds[index][0]) };
  });
  // The one old unit with no ward code is the island district, counted in the grid but not in the ward figure.
  const uncounted = olds.filter((entry) => !entry[4]);
  if (uncounted.length !== 1 || counts.oldUnits - counts.old !== 1) {
    throw new Error('home.json: expected exactly one old unit outside the ward count (Côn Đảo)');
  }
  const [name, , , [newIdx]] = uncounted[0];
  const note = `Kể cả ${lowerFirst(name)}, nay là ${lowerFirst(news[newIdx])}.`;
  return { olds, news, provinces, counts, presets, note };
}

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

// The contribute card fans out these decisions, newest first.
const FAN_ADRS = ['0041', '0029', '0027', '0001'];

function fanAdrs(adrs) {
  return FAN_ADRS.map((num) => {
    const adr = adrs.find((entry) => entry.num === num);
    if (!adr) throw new Error(`home.json: ADR ${num} is missing from adrs`);
    return { num, title: adr.title };
  });
}

export default function HomePage() {
  const ward = hiepThanh(home.wards);
  return (
    <>
      <Ambient />
      <div className="wrap">
        <HomeNav />
        <main>
          <Hero
            law={lawLabel(home.ask.quoteId)}
            ward={ward.newWards[0]}
            serviceCode={home.ask.serviceCode}
          />
          <TechStrip />
          <AskDemo ask={askProps(home.ask, ward)} />
          <LoopStory quoteId={home.ask.quoteId} />
          <WardMerge {...mergeProps(home.wards)} />
          <ArchDiagram adrs={home.adrs.map(({ num, title }) => ({ num, title }))} />
          <InstallTerminal />
          <ContributeBento
            adrs={fanAdrs(home.adrs)}
            adrCount={home.adrs.length}
            issueTemplates={home.issueTemplates}
            workflows={home.workflows}
          />
        </main>
        <SiteFooter />
      </div>
      <Dock />
      <Effects />
    </>
  );
}