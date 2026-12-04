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
'use client'
import Link from 'next/link'
import { House } from '@phosphor-icons/react'

/**
 * The hero of Hỏi đáp (DESIGN.md section 5, "Hỏi đáp in the design team's look"), in the shared hero of every page (section 4,
 * Hero): the path and the page's promise.
 */
export default function AskHero() {
  return (
    <section className="hero-band ask-hero" aria-label="Giới thiệu Hỏi đáp">
      <div className="page-in hero-in">
        <div className="hero-copy">
          <ol className="crumbs" aria-label="Vị trí"><li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li><li><span aria-current="page">Hỏi đáp</span></li></ol>
          <p className="hero-title"><span>Hỏi thủ tục.</span> <span>Chuẩn bị <em>đủ giấy tờ.</em></span></p>
          <p className="hero-lede">Trợ lý VNeGov đồng hành, giải đáp mọi vướng mắc về thủ tục hành chính và hướng dẫn chuẩn bị hồ sơ chính xác, nhanh chóng.</p>
        </div>
      </div>
    </section>
  )
}