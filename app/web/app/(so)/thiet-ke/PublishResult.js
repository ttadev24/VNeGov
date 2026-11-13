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
/**
 * What a publish produced: the code of the procedure. It is no live region: the page's notice already says «Đã xuất bản»
 * once, and focus lands on the heading.
 */
export function PublishResult({ code, heading, onClose }) {
  return (
    <section className="publish-result" aria-labelledby="h-publish-result">
      <h3 id="h-publish-result" ref={heading} tabIndex={-1}><span aria-hidden="true">✓ </span>Đã xuất bản {code}</h3>
      <button id="d-publish-result-close" type="button" className="secondary" onClick={onClose}>Đóng</button>
    </section>
  )
}
