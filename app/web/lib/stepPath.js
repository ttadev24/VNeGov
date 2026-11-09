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
export const STATE_LABEL = { done: 'Đã xong', now: 'Đang ở đây', todo: 'Chưa tới', stop: 'Không được duyệt' }
export const STATE_ICON = { done: '✓', now: '●', todo: '○', stop: '✕' }

const NOTES = { 'cho-bo-sung': 'Đang chờ bạn bổ sung', 'tu-choi': 'Hồ sơ không được duyệt' }

/** The words for what a case waits for or why it stopped; null when there is nothing to add. */
export const noteText = (note) => NOTES[note] ?? null
