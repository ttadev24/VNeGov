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
import Fields from '../../../components/Fields.js'
import { CertificateSample } from './CertificateSample.js'
import { domainOf } from '../../../lib/helpers.js'
import { deadlineText, fieldsAsForm, offerFeeText } from '../../../lib/workshop.js'

const noop = () => {}

/**
 * What a citizen will see of the draft: the same Fields component the citizen form uses, fed by the draft alone. It is
 * built from the state it is given, calls no API and keeps no state. The scroller is outside the inert part so the
 * wheel still scrolls it (a pointer does not hit an inert node); both are hidden from screen readers, because the same
 * content is in the Thủ tục column.
 */
export function PreviewColumn({ s }) {
  const { form, fileFields } = fieldsAsForm(s['x:fields'])
  const name = typeof s.name === 'string' ? s.name.trim() : ''
  const code = typeof s.identifier === 'string' ? s.identifier.trim() : ''
  const documents = (Array.isArray(s.documentsRequired) ? s.documentsRequired : []).filter((d) => typeof d?.name === 'string' && d.name.trim() !== '')
  return (
    <>
      <div className="phone-frame" data-domain={domainOf(s.identifier, s.name)} aria-hidden="true" tabIndex={-1}>
        <div inert>
          <h4 className={name ? undefined : 'is-empty'}>{name || 'Tên thủ tục'}</h4>
          <p className="doc-meta">{code ? `Mã ${code}` : 'Chưa có mã'} · {offerFeeText(s.offers)} · {deadlineText(s.processingTime)}</p>
          <p className="phone-label">Giấy tờ phải nộp</p>
          {documents.length === 0 ? (
            <p className="is-empty">Chưa có giấy tờ nào</p>
          ) : (
            <ul className="phone-docs">
              {documents.map((d, i) => <li key={i}>{d.name.trim()}{d.required === true && <span className="req">*</span>}</li>)}
            </ul>
          )}
          <p className="phone-label">Thông tin cần khai</p>
          {form.length === 0 ? (
            <p className="is-empty">Tờ khai chưa có ô nào</p>
          ) : (
            <fieldset className="phone-fields" disabled>
              <Fields fields={form} fileFields={fileFields} values={{}} setValues={noop} />
            </fieldset>
          )}
        </div>
      </div>
      <p className="doc-meta">Bản xem trước tĩnh; nhập ở phần Thủ tục.</p>
      {s['x:issuesCertificate'] === true && <CertificateSample s={s} hint="Giấy người dân nhận khi thủ tục xong, ghi rõ BẢN XEM TRƯỚC." />}
    </>
  )
}
