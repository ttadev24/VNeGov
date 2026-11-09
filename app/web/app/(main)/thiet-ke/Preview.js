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
import { useRef, useState } from 'react'
import Fields from '../../../components/Fields.js'
import StepPath from '../../../components/StepPath.js'
import { CertificateSample } from './CertificateSample.js'
import { domainOf } from '../../../lib/helpers.js'
import { fieldsAsForm } from '../../../lib/workshop.js'
import { listCard, previewProgress, zeroFeeWarning } from '../../../lib/phonePreview.js'

const noop = () => {}
const SCREENS = [{ id: 'danh-sach', label: 'Danh sách' }, { id: 'nop-ho-so', label: 'Nộp hồ sơ' }]
// Fields names its inputs f-<id>, so the frame's field ids become f-xem-truoc-<id> and repeat none of the trial run's.
const ID = 'xem-truoc-'

/**
 * What a citizen will see of the draft, on the two screens of the Thủ tục page: the list card and the filing sheet, in
 * the citizen's words and with the real Fields and StepPath. It is built from the state it is given and calls no API.
 * The scroller is outside the inert part so the wheel still scrolls it (a pointer does not hit an inert node); both are
 * hidden from screen readers, because the same content is in the Thủ tục column. The screen buttons take focus, so
 * they sit outside the aria-hidden part.
 */
export function PreviewColumn({ s, areas, readOnly }) {
  const [screen, setScreen] = useState('nop-ho-so')
  const frame = useRef(null)
  const pick = (id) => {
    setScreen(id)
    // Both screens share one scroller, so without this the other screen would open at the old screen's offset.
    if (frame.current) frame.current.scrollTop = 0
  }
  const warning = zeroFeeWarning(s)
  return (
    <>
      <div className="phone-screens" role="group" aria-label="Màn hình xem trước">
        {SCREENS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={screen === id} onClick={() => pick(id)}>{label}</button>
        ))}
      </div>
      <div ref={frame} className="phone-frame" aria-hidden="true" tabIndex={-1}>
        <div inert>
          {screen === 'danh-sach' ? <ListScreen s={s} /> : <FilingScreen s={s} areas={areas ?? []} readOnly={readOnly} />}
        </div>
      </div>
      {warning && <p className="doc-meta" data-tone="warn"><span aria-hidden="true">! </span>{warning}</p>}
      <p className="doc-meta">Bản xem trước tĩnh, đúng chữ người dân sẽ thấy; nhập ở phần Thủ tục.</p>
      {s['x:issuesCertificate'] === true && <CertificateSample s={s} hint="Giấy người dân nhận khi thủ tục xong, ghi rõ BẢN XEM TRƯỚC." />}
    </>
  )
}

// Same markup as thu-tuc/page.js service row: change both together.
function ListScreen({ s }) {
  const card = listCard(s)
  return (
    <article className="row" data-domain={domainOf(s.identifier, s.name)}>
      <div>
        <p className="doc-meta">{card.meta}</p>
        <h3 className={card.name ? undefined : 'is-empty'}>{card.name ?? 'Tên thủ tục'}</h3>
        {card.documents && <p className="ai">{card.documents}</p>}
      </div>
      <button type="button" className="primary">Tạo hồ sơ</button>
    </article>
  )
}

// The order of the citizen's form.sheet in thu-tuc/page.js. A div, not a form: the frame sits inside the workshop's form.
function FilingScreen({ s, areas, readOnly }) {
  const name = listCard(s).name
  const { form, fileFields } = fieldsAsForm(s['x:fields'])
  const documents = (Array.isArray(s.documentsRequired) ? s.documentsRequired : []).filter((d) => typeof d?.name === 'string' && d.name.trim() !== '')
  const { progress, problem } = previewProgress(s, { readOnly })
  return (
    <div className="sheet" data-domain={domainOf(s.identifier, s.name)}>
      <h3 className={name ? undefined : 'is-empty'}>{name ?? 'Tên thủ tục'}</h3>
      <div className="assist">
        <label htmlFor={`${ID}story`}>Kể ngắn gọn việc cần làm, trợ lý sẽ điền sẵn giúp bạn</label>
        <div className="assist-row">
          <textarea id={`${ID}story`} rows={2} readOnly value="" />
          <button type="button" disabled>Điền sẵn</button>
        </div>
      </div>
      {/* Disabled, so the required ward and fields never hold up the workshop's own form. */}
      <fieldset className="grid phone-fields" disabled>
        <div className="field wide">
          <label htmlFor={`${ID}ward`}>Phường/xã nộp hồ sơ<span className="req" aria-label="bắt buộc">*</span></label>
          <select id={`${ID}ward`} defaultValue="" required>
            <option value="" disabled>Chọn phường/xã…</option>
            {areas.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
          </select>
        </div>
        <Fields fields={form.map((f) => ({ ...f, id: ID + f.id }))} fileFields={fileFields.map((id) => ID + id)} values={{}} setValues={noop} />
      </fieldset>
      {form.length === 0 && <p className="is-empty">Tờ khai chưa có ô nào</p>}
      <p className="phone-label">Giấy tờ phải nộp</p>
      {documents.length === 0 ? (
        <p className="is-empty">Chưa có giấy tờ nào</p>
      ) : (
        <ul className="phone-docs">
          {documents.map((d, i) => <li key={i}>{d.name.trim()}{d.required === true && <span className="req">*</span>}</li>)}
        </ul>
      )}
      <p className="phone-label">Sau khi nộp, hồ sơ đi qua các bước</p>
      {progress ? <StepPath progress={progress} /> : <p className="is-empty">{problem}</p>}
      <div className="actions">
        <button type="button" className="link">Quay lại danh sách</button>
        <button type="button" className="primary">Gửi hồ sơ</button>
      </div>
    </div>
  )
}
