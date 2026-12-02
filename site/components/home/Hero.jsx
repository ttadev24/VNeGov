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
'use client';
import { ArrowRight, Check, Copy, Files, MapPin, Scales, SealCheck, Warning } from '@phosphor-icons/react';
import { useState } from 'react';
import { SealCanvas } from './SealCanvas';

const SETUP_COMMAND = './scripts/init-env.sh';

const COPY_STATES = {
  idle: { label: 'Chép lệnh', Icon: Copy },
  done: { label: 'Đã chép lệnh', Icon: Check },
  failed: { label: 'Không chép được', Icon: Warning },
};

// A headline word with its place in the entrance order.
function Word({ i, children }) {
  return (
    <span className="fx-w" style={{ '--i': i }}>
      {children}
    </span>
  );
}

export function Hero({ law, ward, serviceCode }) {
  const [copy, setCopy] = useState('idle');
  const { label, Icon } = COPY_STATES[copy];

  // navigator.clipboard is missing outside a secure context, so that case fails like a refused write.
  const copyCommand = () => {
    if (!navigator.clipboard) {
      setCopy('failed');
      return;
    }
    navigator.clipboard.writeText(SETUP_COMMAND).then(
      () => setCopy('done'),
      () => setCopy('failed'),
    );
  };

  return (
    <section className="hero" id="top">
      <div className="fx-hero-bg" aria-hidden="true">
        <span className="fx-aurora" />
        <span className="fx-floor" />
        <span className="fx-streak" />
        <span className="fx-streak" />
        <span className="fx-streak" />
      </div>
      <div className="copy">
        <span className="pill">
          <b>OLP 2026</b>
          <span>
            Phần mềm Nguồn mở, <span className="nw">HUTECH-FOSS</span>
          </span>
        </span>
        <h1>
          <Word i={0}>Hỏi</Word> <Word i={1}>một</Word> <Word i={2}>câu.</Word>
          <br />
          <Word i={3}>Có</Word>{' '}
          <em>
            <Word i={4}>
              <span className="fx-shine">căn cứ</span>
            </Word>
            <svg viewBox="0 0 260 18" preserveAspectRatio="none" aria-hidden="true">
              <path d="M3 12 C 60 4, 140 4, 257 10" />
            </svg>
          </em>{' '}
          <Word i={5}>từng</Word> <Word i={6}>con</Word> <Word i={7}>số.</Word>
        </h1>
        <p className="lede">
          Trợ lý nguồn mở giúp người dân TP.HCM chuẩn bị hồ sơ một cửa sau sáp nhập, kèm điều luật
          cho mọi câu trả lời.
        </p>
        <div className="cta">
          <a className="btn p" href="#cai-dat">
            Bắt đầu <ArrowRight size={16} aria-hidden="true" />
          </a>
          <div className="cmd">
            <b>$</b>
            <span>{SETUP_COMMAND}</span>
            <button type="button" aria-label={label} title={label} onClick={copyCommand}>
              <Icon size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="copy-note" role="status">
          {copy === 'failed' ? 'Không chép được. Hãy chọn lệnh và chép tay.' : ''}
        </p>
      </div>
      <SealCanvas>
        <div className="tag">
          <Scales size={14} aria-hidden="true" />
          {law}
        </div>
        <div className="tag">
          <MapPin size={14} aria-hidden="true" />
          {ward}
        </div>
        <div className="tag">
          <SealCheck size={14} aria-hidden="true" />
          Tri thức đã duyệt
        </div>
        <div className="tag">
          <Files size={14} aria-hidden="true" />
          Thủ tục {serviceCode}
        </div>
      </SealCanvas>
      <div className="ruler" aria-hidden="true" />
    </section>
  );
}
