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
import {
  ArrowCounterClockwise,
  ArrowRight,
  Check,
  Database,
  Graph,
  LinkSimple,
  MapTrifold,
  ShieldCheck,
} from '@phosphor-icons/react';

function Step({ index, activeStep, Icon, title, children, mini }) {
  const state = index === activeStep ? 'step on' : index < activeStep ? 'step done' : 'step';
  return (
    <li className={state}>
      <div className="in">
        <div className="ic">
          <Icon size={19} aria-hidden="true" />
        </div>
        <div>
          <h4>{title}</h4>
          <p>{children}</p>
          <div className="mini">
            <div>{mini}</div>
          </div>
        </div>
      </div>
    </li>
  );
}

// activeStep: the running step, -1 before the first, 4 once all four are done.
export function Pipeline({ activeStep, onReplay, ask }) {
  return (
    <div className="pipe">
      <ol>
        <Step
          index={0}
          activeStep={activeStep}
          Icon={MapTrifold}
          title="Tra địa giới trước"
          mini={
            <div className="row">
              <span>{ask.oldWard} (cũ)</span>
              <ArrowRight size={12} role="img" aria-label="thành" />
              {ask.newWardsShort.map((name) => (
                <span key={name} className="r">
                  {name}
                </span>
              ))}
              <span>api.legacy_areas</span>
            </div>
          }
        >
          Phường cũ bị chia thì liệt kê phường mới để người dân tự chọn.
        </Step>
        <Step
          index={1}
          activeStep={activeStep}
          Icon={Graph}
          title="Truy xuất theo liên kết"
          mini={
            <div className="row">
              <span>
                <LinkSimple size={12} aria-hidden="true" />
                /id/service/{ask.serviceCode}
              </span>
              <span>
                <LinkSimple size={12} aria-hidden="true" />
                /id/law/{ask.quoteId}
              </span>
              <span>
                <LinkSimple size={12} aria-hidden="true" />
                /id/law/{ask.feeLawId}
              </span>
            </div>
          }
        >
          pgvector, <code>bge-m3</code>, đi theo liên kết JSON-LD một bước, lọc luật theo ngày hiệu lực.
        </Step>
        <Step
          index={2}
          activeStep={activeStep}
          Icon={Database}
          title="Máy chủ đổ số liệu"
          mini={
            <pre>
              <span className="c">// services/{ask.serviceCode}.jsonld</span>
              {'\n'}
              <span className="k">"price"</span>: <span className="n">{ask.feeRaw}</span>,{' '}
              <span className="k">"processingTime"</span>:{' '}
              <span className="n">"P{ask.processingDays}D"</span>
            </pre>
          }
        >
          AI chỉ chọn loại khối. Lệ phí và thời hạn lấy từ tệp thủ tục.
        </Step>
        <Step
          index={3}
          activeStep={activeStep}
          Icon={ShieldCheck}
          title="Kiểm trích dẫn và con số"
          mini={
            <div className="row">
              <span className="g">
                <Check size={12} aria-hidden="true" />
                Trích dẫn
              </span>
              <span className="g">
                <Check size={12} aria-hidden="true" />
                Con số
              </span>
              <span className="g">
                <Check size={12} aria-hidden="true" />
                Còn hiệu lực
              </span>
            </div>
          }
        >
          Không đạt thì không hiện câu trả lời, người dân được mời «Hỏi cán bộ».
        </Step>
      </ol>
      <button type="button" className="replay" onClick={onReplay}>
        <ArrowCounterClockwise size={15} aria-hidden="true" />
        Chạy lại
      </button>
    </div>
  );
}
