# ============================================================================
# VNeGov — Trợ Lý Thủ Tục Số
# Copyright (C) 2026  HUTECH-FOSS 2026
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0
# For more information, visit: https://github.com/ttadev24/VNeGov
# ============================================================================
import json
import re
import unicodedata
from datetime import date
from typing import Annotated
from urllib.parse import quote

from fastmcp.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from auth import current_identity
from bff import Refused

ASK = 'hoi_tro_ly'
NAMES = ('tra_phuong', 'tim_thu_tuc', 'xem_thu_tuc', 'tra_dieu_luat', ASK,
         'xem_dieu_hanh', 'xem_hang_viec', 'xem_cho_duyet', 'xem_thu_tuc_day_du', 'soan_thu_tuc', 'gui_duyet_thu_tuc')
READ_ONLY = {'readOnlyHint': True}
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
# The size of a draft the Xưởng accepts is 256 KB; the MCP gate (64 KB at APISIX) is the tighter one.
MAX_SERVICE_BYTES = 60_000
DASHBOARD_DAYS = (7, 30)
READ_REFUSED = 'Tài khoản này chỉ được đọc.'
MAX_RESULTS = 10
NOTE_LABEL = 'Tham khảo, chưa có căn cứ pháp lý'

SERVICE_CODE = re.compile(r'^[0-9A-Za-z]+(\.[0-9A-Za-z]+)*$')
WARD_CODE = re.compile(r'^\d{5}$')
LAW_SLUG = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
DAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')


class InvalidInput(ToolError):
    status = 400


def service_code(value):
    if not isinstance(value, str) or len(value) > 20 or not SERVICE_CODE.match(value):
        raise InvalidInput('Mã thủ tục không hợp lệ (ví dụ đúng: 1.000894).')
    return value


def ward_code(value):
    if not isinstance(value, str) or not WARD_CODE.match(value):
        raise InvalidInput('Mã phường/xã phải gồm đúng 5 chữ số.')
    return value


def law_slug(value):
    if not isinstance(value, str) or len(value) > 80 or not LAW_SLUG.match(value):
        raise InvalidInput('Số hiệu luật không hợp lệ: dùng dạng viết thường có gạch nối, ví dụ luat-ho-tich-2014.')
    return value


def article_number(value):
    if not isinstance(value, int) or isinstance(value, bool) or not 1 <= value <= 9999:
        raise InvalidInput('Số điều phải là số nguyên từ 1 đến 9999.')
    return value


def day(value):
    message = 'Ngày phải có dạng YYYY-MM-DD, từ năm 2020 đến 2040.'
    if not isinstance(value, str) or not DAY.match(value):
        raise InvalidInput(message)
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        raise InvalidInput(message) from None
    if not 2020 <= parsed.year <= 2040:
        raise InvalidInput(message)
    return value


def text(value, what, max_length):
    value = value.strip() if isinstance(value, str) else ''
    if not value or len(value) > max_length:
        raise InvalidInput(f'Hãy nhập {what} (tối đa {max_length} ký tự).')
    return value


def fold(value):
    """Lower case without Vietnamese marks, so 'ben thanh' finds 'Phường Bến Thành'."""
    value = unicodedata.normalize('NFD', value.lower().replace('đ', 'd'))
    return ''.join(ch for ch in value if not unicodedata.combining(ch))


def matches(query, *fields):
    words = fold(query).split()
    haystack = fold(' '.join(f for f in fields if isinstance(f, str)))
    return all(w in haystack for w in words)


def _strings(values):
    return [v for v in values if isinstance(v, str)] if isinstance(values, list) else []


def _scalar(value):
    """Only plain values pass: a nested object in a field we expect to be plain could carry anything."""
    return value if isinstance(value, (str, int, float, bool)) else None


def _dict(value):
    return value if isinstance(value, dict) else {}


def _name(value):
    """A JSON-LD node or a plain string, reduced to its name."""
    return _scalar(value.get('name')) if isinstance(value, dict) else _scalar(value)


def _ref(value):
    """A JSON-LD reference or a plain URI, reduced to the URI."""
    value = value.get('@id') if isinstance(value, dict) else value
    return value if isinstance(value, str) else None


def _clean(out):
    return {k: v for k, v in out.items() if v is not None}


def _coded(items):
    """Rows the tools can cite: a dict with a string code; anything else from the BFF is skipped."""
    return [i for i in items if isinstance(i, dict) and isinstance(i.get('code'), str) and i['code']] \
        if isinstance(items, list) else []


def _place(item):
    return _clean({'ma': _scalar(item.get('code')), 'ten': _scalar(item.get('name'))})


def _is_note(d):
    """A documentsRequired entry marked "x:kind": "note" is a note to read, not a paper to bring."""
    return d.get('x:kind') == 'note'


def service_detail(ld):
    """The public facts of a procedure; internal workflow fields (form fields, verification roles) stay out."""
    ld, offers = _dict(ld), _dict(_dict(ld).get('offers'))
    docs = [d for d in ld.get('documentsRequired') or [] if isinstance(d, dict)]
    notes = [n for n in (_scalar(d.get('name')) for d in docs if _is_note(d)) if n is not None]
    return _clean({
        'ma': _scalar(ld.get('identifier')),
        'ten': _scalar(ld.get('name')),
        'linh_vuc': _scalar(ld.get('serviceType')),
        'co_quan': _name(ld.get('provider')),
        'le_phi': _clean({'so_tien': _scalar(offers.get('price')), 'don_vi': _scalar(offers.get('priceCurrency')),
                          'ghi_chu': _scalar(offers.get('description'))}),
        'thoi_han': _scalar(ld.get('processingTime')),
        'ghi_chu_thoi_han': _scalar(ld.get('x:processingTimeNote')),
        'thoi_gian_xac_minh': _scalar(ld.get('x:verificationTime')),
        'giay_to': [_clean({'ten': _scalar(d.get('name')), 'bat_buoc': _scalar(d.get('required'))})
                    for d in docs if not _is_note(d)],
        'luu_y': notes or None,
        'can_cu': _strings(ld.get('legislation')),
        'tham_quyen': _scalar(ld.get('x:jurisdiction')),
        'cap_giay': _scalar(ld.get('x:issuesCertificate')),
        'nguon_goc': _ref(ld.get('dcterms:source')),
        'nguon': _ref(ld.get('@id')),
    })


def article_detail(ld):
    ld = _dict(ld)
    part = _dict(ld.get('isPartOf'))
    return _clean({
        'ten': _scalar(ld.get('name')),
        'noi_dung': _scalar(ld.get('text')),
        'so_hieu': _scalar(ld.get('legislationIdentifier')),
        'van_ban': _scalar(part.get('name')),
        'so_hieu_van_ban': _scalar(part.get('legislationIdentifier')),
        'hieu_luc_tu': _scalar(ld.get('validFrom')),
        'hieu_luc_den': _scalar(ld.get('validThrough')),
        'tinh_trang': _scalar(ld.get('x:status')),
        'thay_bang': _ref(ld.get('isReplacedBy')),
        'nguon_goc': _ref(ld.get('source')),
        'nguon': _ref(ld.get('@id')),
    })


MAX_BLOCK_ITEMS = 20


def _items(block):
    items = block.get('items')
    return [i for i in items if isinstance(i, dict)][:MAX_BLOCK_ITEMS] if isinstance(items, list) else []


def _cite(n):
    return f' [{n}]' if isinstance(n, int) and not isinstance(n, bool) else ''


def _block_text(block):
    """One answer block as short plain text for an AI client; the buttons of the citizen page (actions) have no text."""
    kind = _scalar(block.get('type'))
    items = _items(block)
    if kind == 'place':
        old, now = _scalar(block.get('old')), _scalar(block.get('now'))
        return f'Phường/xã cũ {old} nay là {now}.' if old and now else None
    if kind == 'facts':
        lines = [f"{_scalar(i.get('label'))}: {_scalar(i.get('value'))}{_cite(i.get('cite'))}"
                 for i in items if _scalar(i.get('label')) and _scalar(i.get('value')) is not None]
        return '\n'.join(lines) or None
    if kind == 'docs':
        lines = []
        for i in items:
            name = _scalar(i.get('name'))
            if not name:
                continue
            note = _scalar(i.get('condition'))
            lines.append(f"- {name}{'' if i.get('required') else ' (không bắt buộc)'}{f' ({note})' if note else ''}")
        return 'Giấy tờ cần nộp:\n' + '\n'.join(lines) if lines else None
    if kind == 'steps':
        lines = []
        for i in items:
            title, note = _scalar(i.get('title')), _scalar(i.get('note'))
            if title:
                lines.append(f"{len(lines) + 1}. {title}{f': {note}' if note else ''}")
        return 'Các bước:\n' + '\n'.join(lines) if lines else None
    if kind == 'table':
        rows = block.get('rows')
        lines = [f'{_scalar(r[0])} thành {_scalar(r[1])}' for r in (rows if isinstance(rows, list) else [])[:MAX_BLOCK_ITEMS]
                 if isinstance(r, list) and len(r) == 2 and _scalar(r[0]) and _scalar(r[1])]
        return 'Phường/xã cũ thành phường/xã mới:\n' + '\n'.join(lines) if lines else None
    if kind == 'basis':
        lines = [f"[{i.get('n')}] {_scalar(i.get('label'))}" for i in items if isinstance(i.get('n'), int) and _scalar(i.get('label'))]
        return 'Căn cứ:\n' + '\n'.join(lines) if lines else None
    return None


def blocks_text(blocks):
    """The blocks of a BFF answer as a list of short texts, in order; the quote of a basis stays out, as does the speech."""
    texts = [_block_text(b) for b in blocks if isinstance(b, dict)] if isinstance(blocks, list) else []
    return [t for t in texts if t]


def answer(result):
    result = _dict(result)
    citations = [c for c in result.get('citations') or [] if isinstance(c, dict) and isinstance(c.get('uri'), str)]
    ward = result.get('ward')
    choices = result.get('candidates') or result.get('newCandidates')
    text = _scalar(result.get('text'))
    # A question back to the person is the question followed by its options, one per line.
    options = [_scalar(o.get('label')) for o in result.get('options') or [] if isinstance(o, dict)] if result.get('kind') == 'clarify' else []
    options = [o for o in options if o]
    suggestions = [_scalar(_dict(s).get('question')) for s in result.get('suggestions') or []] if isinstance(result.get('suggestions'), list) else []
    # The model's general note has no legal basis, so it never goes out without saying so.
    note = _scalar(result.get('note')) if result.get('kind') == 'no-basis' and isinstance(result.get('note'), str) else None
    if text and options:
        text = text + '\nLựa chọn:\n' + '\n'.join(f'- {o}' for o in options)
    return _clean({
        'loai': _scalar(result.get('kind')),
        'tra_loi': text,
        'blocks': blocks_text(result.get('blocks')) or None,
        'trich_dan': [_clean({'nhan': _scalar(c.get('label')), 'nguon': c['uri']}) for c in citations],
        'nguon': [c['uri'] for c in citations],
        'ngay': _scalar(result.get('asOf')),
        'phuong': _place(ward) if isinstance(ward, dict) else None,
        'ma_thu_tuc': _scalar(result.get('serviceCode')),
        'lua_chon': [_place(c) for c in choices if isinstance(c, dict)] if isinstance(choices, list) else None,
        'quan_huyen': _strings(result.get('districts')) or None,
        'goi_y': _strings(suggestions) or None,
        'tham_khao': f'{NOTE_LABEL}: {note}' if note else None,
    })


def queue_item(item):
    item = _dict(item)
    service = _dict(item.get('service'))
    return {
        'ma': _scalar(item.get('id')),
        'thu_tuc': _clean({'ma': _scalar(service.get('code')), 'ten': _scalar(service.get('name'))}) if service else None,
        'trang_thai': _scalar(item.get('status')),
        'han': _scalar(item.get('dueAt')),
        'nguoi_giu': _scalar(item.get('draftedBy')),
        'trich': _scalar(item.get('excerpt')),
    }


def approval_item(item):
    item = _dict(item)
    return _clean({
        'loai': _scalar(item.get('kind')), 'ma': _scalar(item.get('ref')), 'nguoi_soan': _scalar(item.get('draftedBy')),
        'goi': _scalar(item.get('bundle')), 'cap_nhat': _scalar(item.get('updatedAt')),
    })


def register(mcp, bff, site_url, identity=current_identity):
    def uri(kind, code):
        return f'{site_url}/id/{kind}/{quote(code, safe="")}'

    def editor():
        """The account that may change a draft. The BFF reads its level again at Keycloak; this only spares a call."""
        who = identity()
        if not who.get('can_write') or not who.get('username'):
            raise Refused(READ_REFUSED)
        return who['username']

    @mcp.tool(annotations=READ_ONLY)
    async def tra_phuong(
        ten: Annotated[str | None, Field(description='Tên hoặc một phần tên phường/xã, có dấu hay không dấu')] = None,
        ma: Annotated[str | None, Field(description='Mã phường/xã 5 chữ số')] = None,
    ) -> dict:
        """Tra phường/xã (sau sắp xếp 2025) của tỉnh/thành mà VNeGov phục vụ theo tên hoặc mã; trả mã, tên và địa chỉ nguồn để trích dẫn."""
        if ma is not None:
            ma = ward_code(ma)
        elif ten is not None:
            ten = text(ten, 'tên phường/xã', 100)
        else:
            raise InvalidInput('Hãy nhập tên hoặc mã phường/xã.')
        areas = await bff.get('/public/areas')
        found = [a for a in _coded(areas) if (a['code'] == ma if ma else matches(ten, a.get('name')))]
        return {'ket_qua': [{**_place(a), 'nguon': uri('area', a['code'])} for a in found[:MAX_RESULTS]]}

    @mcp.tool(annotations=READ_ONLY)
    async def tim_thu_tuc(
        tu_khoa: Annotated[str, Field(description='Từ khoá trong tên hoặc mã thủ tục, ví dụ "kết hôn"')],
    ) -> dict:
        """Tìm thủ tục hành chính đang công bố theo từ khoá; trả mã, tên, lệ phí, thời hạn và địa chỉ nguồn để trích dẫn."""
        tu_khoa = text(tu_khoa, 'từ khoá', 100)
        services = await bff.get('/public/services')
        found = [s for s in _coded(services) if matches(tu_khoa, s.get('name'), s['code'])]
        return {'ket_qua': [_clean({
            'ma': s['code'], 'ten': _scalar(s.get('name')), 'tham_quyen': _scalar(s.get('jurisdiction')),
            'le_phi': _scalar(s.get('price')), 'thoi_han': _scalar(s.get('processingTime')), 'nguon': uri('service', s['code']),
        }) for s in found[:MAX_RESULTS]]}

    @mcp.tool(annotations=READ_ONLY)
    async def xem_thu_tuc(
        ma: Annotated[str, Field(description='Mã thủ tục, ví dụ 1.000894')],
    ) -> dict:
        """Xem chi tiết một thủ tục: giấy tờ cần nộp, lệ phí, thời hạn, thẩm quyền và các điều luật làm căn cứ (địa chỉ /id/law/...)."""
        code = service_code(ma)
        return service_detail(await bff.get(f'/id/service/{quote(code, safe="")}', accept='application/ld+json'))

    @mcp.tool(annotations=READ_ONLY)
    async def tra_dieu_luat(
        so_hieu: Annotated[str, Field(description='Số hiệu văn bản dạng viết thường có gạch nối, ví dụ luat-ho-tich-2014 hoặc nd-123-2015')],
        dieu: Annotated[int, Field(description='Số điều, ví dụ 17')],
        ngay: Annotated[str | None, Field(description='Ngày xem hiệu lực, dạng YYYY-MM-DD; bỏ trống là hôm nay')] = None,
    ) -> dict:
        """Đọc nguyên văn một điều luật và tình trạng hiệu lực của nó vào một ngày; trả địa chỉ nguồn để trích dẫn."""
        slug, number = law_slug(so_hieu), article_number(dieu)
        params = {'asOf': day(ngay)} if ngay is not None else None
        return article_detail(await bff.get(f'/id/law/{slug}/dieu-{number}', params=params, accept='application/ld+json'))

    @mcp.tool(annotations=READ_ONLY)
    async def hoi_tro_ly(
        cau_hoi: Annotated[str, Field(description='Câu hỏi về thủ tục, phường/xã hoặc căn cứ pháp lý, tối đa 500 ký tự')],
        ma_phuong: Annotated[str | None, Field(description='Mã phường/xã 5 chữ số nếu đã biết')] = None,
        ngay: Annotated[str | None, Field(description='Ngày hỏi theo luật đang có hiệu lực, dạng YYYY-MM-DD')] = None,
    ) -> dict:
        """Hỏi trợ lý VNeGov: câu trả lời chỉ dựa trên dữ liệu đã công bố, mọi khẳng định có trích dẫn đã qua máy kiểm; kèm khối thông tin dạng văn bản ngắn (lệ phí, giấy tờ, các bước, căn cứ); không trả lời được thì nói rõ là chưa có căn cứ, kèm câu hỏi gợi ý (goi_y) và có thể một đoạn tham khảo chung (tham_khao) không có căn cứ pháp lý; cần hỏi lại thì trả câu hỏi và các lựa chọn."""
        body = {'question': text(cau_hoi, 'câu hỏi', 500)}
        if ma_phuong is not None:
            body['wardCode'] = ward_code(ma_phuong)
        if ngay is not None:
            body['asOf'] = day(ngay)
        return answer(await bff.ask(body))

    @mcp.tool(annotations=READ_ONLY)
    async def xem_dieu_hanh(
        so_ngay: Annotated[int, Field(description='Khoảng thống kê tính bằng ngày: 7 hoặc 30')] = 30,
    ) -> dict:
        """Xem số liệu điều hành của Sở (dành cho cán bộ): câu hỏi, chuyển cán bộ, trả lời ngay, tỷ lệ đúng hạn, so với khoảng trước, độ phủ bộ quy tắc và các luật sắp đổi hiệu lực kèm thủ tục bị ảnh hưởng."""
        if isinstance(so_ngay, bool) or so_ngay not in DASHBOARD_DAYS:
            raise InvalidInput(f"Số ngày phải là {' hoặc '.join(str(d) for d in DASHBOARD_DAYS)}.")
        return _dict(await bff.internal('GET', '/internal/mcp/dashboard', params={'days': so_ngay}))

    @mcp.tool(annotations=READ_ONLY)
    async def xem_hang_viec(
        trang_thai: Annotated[str | None, Field(description='Chỉ xem một trạng thái: moi, dang-soan, lam-ro, cho-dan hoặc cho-duyet; bỏ trống là mọi câu đang mở')] = None,
    ) -> dict:
        """Xem hàng việc của cán bộ: số câu hỏi đang mở theo trạng thái và danh sách ngắn (mã, thủ tục, trạng thái, hạn, người đang giữ, trích nội dung câu hỏi); không có thông tin liên hệ hay mã tra cứu của người dân."""
        params = {'status': text(trang_thai, 'trạng thái', 20)} if trang_thai is not None else None
        out = _dict(await bff.internal('GET', '/internal/mcp/queue', params=params))
        items = out.get('items')
        return {'so_luong': _dict(out.get('counts')), 'danh_sach': [queue_item(i) for i in items] if isinstance(items, list) else []}

    @mcp.tool(annotations=READ_ONLY)
    async def xem_cho_duyet() -> dict:
        """Xem các bản thảo (thủ tục, quy tắc, quy trình, tri thức) và số câu trả lời đang chờ Lãnh đạo Sở duyệt: loại, mã, người soạn, gói, lần cập nhật cuối."""
        out = _dict(await bff.internal('GET', '/internal/mcp/approvals'))
        drafts = out.get('drafts')
        return {'ban_thao': [approval_item(d) for d in drafts] if isinstance(drafts, list) else [],
                'cau_hoi_cho_duyet': _scalar(out.get('questions'))}

    @mcp.tool(annotations=READ_ONLY)
    async def xem_thu_tuc_day_du(
        ma: Annotated[str, Field(description='Mã thủ tục, ví dụ 1.000894')],
    ) -> dict:
        """Xem thủ tục đủ các trường Xưởng sửa được (khác xem_thu_tuc chỉ có phần công khai): bản đang dùng (dang_dung, rỗng nếu chưa công bố lần nào) và bản nháp đang soạn (ban_nhap) cùng người soạn."""
        code = service_code(ma)
        out = _dict(await bff.internal('GET', f'/internal/mcp/services/{quote(code, safe="")}'))
        full = {'ma': _scalar(out.get('code')), 'trang_thai': _scalar(out.get('status')),
                'dang_dung': out.get('live'), 'ban_nhap': out.get('draft'), 'nguoi_soan': _scalar(out.get('draftBy'))}
        return {k: v for k, v in full.items() if v is not None or k in ('dang_dung', 'ban_nhap')}

    @mcp.tool(annotations=WRITE)
    async def soan_thu_tuc(
        ma: Annotated[str, Field(description='Mã thủ tục đã có, ví dụ 1.000894')],
        thu_tuc: Annotated[dict, Field(description='Toàn bộ thủ tục dạng JSON-LD như Xưởng lưu (lấy từ xem_thu_tuc_day_du rồi sửa), trường identifier phải bằng ma')],
    ) -> dict:
        """Lưu bản nháp một thủ tục đã có đứng tên tài khoản này (chỉ tài khoản mức sửa). Chưa có hiệu lực: bản nháp phải được gửi duyệt (gui_duyet_thu_tuc) và Lãnh đạo Sở duyệt trên web. Không ghi đè bản nháp của người khác."""
        username = editor()
        code = service_code(ma)
        if len(json.dumps(thu_tuc, ensure_ascii=False).encode()) > MAX_SERVICE_BYTES:
            raise InvalidInput(f'Thủ tục quá lớn (tối đa {MAX_SERVICE_BYTES // 1000} KB).')
        await bff.internal('PUT', f'/internal/mcp/services/{quote(code, safe="")}', json={'username': username, 'service': thu_tuc})
        return {'ma': code, 'da_luu': True,
                'luu_y': 'Mới là bản nháp, chưa có hiệu lực. Gọi gui_duyet_thu_tuc để gửi Lãnh đạo Sở duyệt trên web.'}

    @mcp.tool(annotations=WRITE)
    async def gui_duyet_thu_tuc(
        ma: Annotated[str, Field(description='Mã thủ tục có bản nháp do tài khoản này soạn')],
    ) -> dict:
        """Gửi bản nháp thủ tục do tài khoản này soạn vào Chờ duyệt (chỉ tài khoản mức sửa). Lãnh đạo Sở duyệt trên web mới có hiệu lực; bị từ chối nếu thủ tục còn phần quy tắc, quy trình hay tri thức đang soạn ở Xưởng."""
        username = editor()
        code = service_code(ma)
        out = _dict(await bff.internal('POST', f'/internal/mcp/services/{quote(code, safe="")}/submit', json={'username': username}))
        sent = out.get('submitted')
        return _clean({'ma': code, 'goi': _scalar(out.get('bundle')), 'da_gui': _strings(sent)})
