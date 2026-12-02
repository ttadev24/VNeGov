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
/**
 * The bar that keeps the main buttons of a long screen in view (DESIGN.md section 5, Action bar): fixed above the phone bar and
 * the safe area below 1024px; `always` keeps it at the bottom at every width, as the Department's drafting screens need. The
 * page leaves room for it under its content (components.css, :has(.action-bar)).
 */
export default function ActionBar({ always = false, children }) {
  return <div className="action-bar" data-always={always ? '' : undefined}>{children}</div>
}
