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
import {
  ArrowUp,
  Camera,
  CheckCircle,
  Coins,
  Files,
  LockSimpleOpen,
  MapPin,
  Microphone,
  PlayCircle,
  Scales,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { Pipeline } from './Pipeline';

// The server-rendered HTML is the end of the script, so the answer reads before JavaScript runs.
const END = 6;
const STEP_OF_STAGE = { 2: 0, 3: 1, 4: 2, 5: 3 };
const COUNT_WORDS = ['không', 'một', 'hai', 'ba', 'bốn'];

function Cite({ label, title, children }) {
  return (
    <button type="button" className="chipc">
      <Scales size={12} aria-hidden="true" />
      {label}
      <span className="pop">
        <strong>{title}</strong>
        {children}
      </span>
    </button>
  );
}

export function AskDemo({ ask }) {
  const [stage, setStageState] = useState(END);
  const [ward, setWardState] = useState(0);
  const [played, setPlayed] = useState(false);
  const stageRef = useRef(END);
  const wardRef = useRef(0);
  const timers = useRef([]);
  const phoneRef = useRef(null);
  const feedRef = useRef(null);

  const setStage = (value) => {
    stageRef.current = value;
    setStageState(value);
  };
  const setWard = (value) => {
    wardRef.current = value;
    setWardState(value);
  };
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const answer = (index) => {
    setWard(index);
    later(() => setStage(3), 300);
    later(() => setStage(4), 1700);
    later(() => setStage(5), 2700);
    later(() => {
      feedRef.current.style.minHeight = '';
      setStage(END);
    }, 4600);
  };

  const pick = (index) => {
    if (stageRef.current === END) setWard(index);
    else if (stageRef.current === 2 && wardRef.current === null) answer(index);
  };

  const run = () => {
    clearTimers();
    // Holding the end state's height while the chat refills keeps the page below from jumping.
    if (stageRef.current === END) feedRef.current.style.minHeight = `${feedRef.current.offsetHeight}px`;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWard(0);
      setStage(END);
      return;
    }
    setPlayed(true);
    setWard(null);
    setStage(0);
    later(() => setStage(1), 300);
    later(() => {
      setStage(2);
      later(() => pick(0), 2800);
    }, 1300);
  };

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return clearTimers;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        run();
      },
      { threshold: 0.35 },
    );
    // The phone, not the section: on a narrow screen the section is too tall to ever be 35% in view.
    observer.observe(phoneRef.current);
    return () => {
      observer.disconnect();
      clearTimers();
    };
    // run and clearTimers only touch refs and state setters, so the observer is set up once.
  }, []);

  const enter = played ? ' enter' : '';
  const chosen = ward === null ? null : ask.newWards[ward];
  const activeStep = stage === END ? 4 : (STEP_OF_STAGE[stage] ?? -1);

  return (
    <section id="hoi-thu">
      <div className="sh">
        <h2>
          Trợ lý hỏi lại, <em>không đoán</em>.
        </h2>
        <p>
          Bấm thử. Địa danh cũ được tra trước khi gọi AI, con số do máy chủ lấy từ dữ liệu thủ tục
          đã duyệt.
        </p>
      </div>
      <div className="ask">
        <div className="chat">
          <p className="demo-note">
            <PlayCircle size={14} aria-hidden="true" />
            Kịch bản minh hoạ, không phải câu trả lời thật của trợ lý
          </p>
          <div className="phone" ref={phoneRef}>
            <div className="top">
              <svg width="22" height="22" viewBox="0 0 40 40" aria-hidden="true">
                <circle cx="20" cy="20" r="17" fill="none" stroke="#c81e1e" strokeWidth="3" />
                <circle cx="20" cy="20" r="12" fill="#c81e1e" />
                <path
                  d="M14 20.5l4 4 8-9"
                  stroke="#fff"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Hỏi đáp
              <small>
                <LockSimpleOpen size={12} aria-hidden="true" />
                không cần đăng nhập
              </small>
            </div>
            <div className="feed" ref={feedRef} aria-live="polite">
              {stage >= 1 && (
                <div className={'bub' + enter}>
                  Xin giấy xác nhận tình trạng hôn nhân, tôi ở phường {ask.oldWard} cũ, {ask.district}.
                </div>
              )}
              {stage >= 2 && (
                <div className={'blk' + enter}>
                  <h6>
                    <MapPin size={14} aria-hidden="true" />
                    Nơi nộp
                  </h6>
                  Phường {ask.oldWard} cũ nay thuộc {COUNT_WORDS[ask.newWards.length] ?? ask.newWards.length}{' '}
                  phường mới. Bạn ở phường nào?
                  <div className="choices">
                    {ask.newWards.map((name, index) => (
                      <button
                        key={name}
                        type="button"
                        className={ward === index ? 'choice on' : 'choice'}
                        aria-pressed={ward === index}
                        onClick={() => pick(index)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {stage === 3 && (
                <div className={'typing' + enter} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </div>
              )}
              {stage >= 4 && (
                <div className={'blk' + enter}>
                  <h6>
                    <Coins size={14} aria-hidden="true" />
                    Lệ phí và thời hạn, nộp tại UBND {chosen}
                  </h6>
                  <div className="facts">
                    <div className="fact">
                      <b>{ask.fee} đ/bản</b>
                      <Cite label={ask.feeLabel} title={`services/${ask.serviceCode}.jsonld`}>
                        {ask.feeNote}
                      </Cite>
                    </div>
                    <div className="fact">
                      <b>{ask.days} ngày làm việc</b>
                      <Cite label={ask.deadlineLabel} title="Trích nguyên văn">
                        {ask.quoteDeadline}
                      </Cite>
                    </div>
                  </div>
                </div>
              )}
              {stage >= 5 && (
                <div className={'blk' + enter}>
                  <h6>
                    <Files size={14} aria-hidden="true" />
                    Giấy tờ cần mang
                  </h6>
                  <ul className="docs">
                    {ask.docs.map((doc) => (
                      <li key={doc}>
                        <CheckCircle size={15} aria-hidden="true" />
                        {doc}
                      </li>
                    ))}
                  </ul>
                  <Cite label={ask.docsLabel} title="Trích nguyên văn">
                    {ask.quoteDocs}
                  </Cite>
                </div>
              )}
            </div>
            <div className="inputbar" aria-hidden="true">
              Hỏi về thủ tục, phường...
              <span className="ib">
                <Camera size={18} />
              </span>
              <span className="ib">
                <Microphone size={18} />
              </span>
              <span className="ib send">
                <ArrowUp size={18} />
              </span>
            </div>
          </div>
        </div>
        <Pipeline activeStep={activeStep} onReplay={run} ask={ask} />
      </div>
    </section>
  );
}
