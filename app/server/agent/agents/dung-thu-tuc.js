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
const step = (id, after = [], skills = [], tool = id) => ({ step: id, tool, skills, after })

const steps = [
  step('tra_ma_thu_tuc'),
  step('doc_to_khai', ['tra_ma_thu_tuc'], ['doc-mau-to-khai']),
  step('trich_giay_to', ['tra_ma_thu_tuc'], ['trich-giay-to']),
  step('trich_can_cu', ['tra_ma_thu_tuc'], ['trich-can-cu']),
  step('tra_dieu_luat', ['trich_can_cu']),
  step('phac_quy_trinh', ['tra_ma_thu_tuc'], ['phac-quy-trinh-qd3424']),
  step('kiem_cau_truc', ['phac_quy_trinh']),
  step('tu_sua_cau_truc', ['kiem_cau_truc'], ['tu-sua-cau-truc']),
  step('kiem_lai_cau_truc', ['tu_sua_cau_truc'], [], 'kiem_cau_truc'),
  step('phac_buoc_nguoi_dan', ['kiem_lai_cau_truc'], ['phac-buoc-nguoi-dan']),
  step('de_xuat_quy_tac', ['tra_dieu_luat'], ['dat-quy-tac-neu-thi']),
]

export default {
  name: 'dung-thu-tuc',
  title: 'Trợ lý dựng thủ tục',
  mission: 'Dựng bản nháp một thủ tục từ mã và tài liệu bạn gửi, để bạn rà rồi trình duyệt.',
  // sua_quy_trinh is in no step: it serves the officer's chat sentences after the run.
  tools: ['tra_ma_thu_tuc', 'doc_to_khai', 'trich_giay_to', 'trich_can_cu', 'tra_dieu_luat', 'phac_quy_trinh', 'sua_quy_trinh', 'kiem_cau_truc', 'tu_sua_cau_truc', 'phac_buoc_nguoi_dan', 'de_xuat_quy_tac', 'kiem_goi'],
  skills: ['doc-mau-to-khai', 'phac-quy-trinh-qd3424', 'dat-quy-tac-neu-thi', 'tu-sua-cau-truc', 'trich-can-cu', 'trich-giay-to', 'phac-buoc-nguoi-dan', 'noi-cho-nguoi-lon-tuoi'],
  // `always`: the bundle check sums up the run, so a failed step before it never skips it.
  script: [...steps, { ...step('kiem_goi', steps.map((s) => s.step)), always: true }],
}
