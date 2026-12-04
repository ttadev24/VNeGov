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

import httpx2
import pytest
from fastmcp import Client, FastMCP
from fastmcp.exceptions import ToolError

import tools
from bff import Bff
from events import WRITE_TOOLS

pytestmark = pytest.mark.anyio

SITE = 'https://cong.example.test:8443'

AREAS = [
    {'code': '26734', 'name': 'Phường Bến Thành', 'lat': 10.77, 'lon': 106.69, 'population': 99},
    {'code': '26740', 'name': 'Phường Sài Gòn', 'lat': 10.78, 'lon': 106.70},
    {'code': '27100', 'name': 'Xã Bình Chánh', 'lat': 10.68, 'lon': 106.57},
]
SERVICES = [
    {'code': '1.000894', 'name': 'Đăng ký kết hôn', 'jurisdiction': 'noi-cu-tru', 'documentsRequired': [{'name': 'Tờ khai'}],
     'price': 0, 'processingTime': 'P1D', 'processKey': 'dang-ky-ket-hon', 'owner': 'can-bo-1'},
    {'code': '1.001193', 'name': 'Đăng ký khai sinh', 'jurisdiction': 'noi-cu-tru', 'documentsRequired': [],
     'price': 0, 'processingTime': 'P1D', 'processKey': 'khai-sinh'},
]
SERVICE_LD = {
    '@context': {}, '@id': f'{SITE}/id/service/1.000894', '@type': 'GovernmentService', 'identifier': '1.000894',
    'name': 'Đăng ký kết hôn', 'serviceType': 'Hộ tịch', 'provider': 'UBND cấp xã',
    'offers': {'@type': 'Offer', 'price': 0, 'priceCurrency': 'VND', 'description': 'Miễn lệ phí'},
    'processingTime': 'P1D', 'x:processingTimeNote': 'Giải quyết ngay', 'x:verificationTime': 'P5D',
    'x:xacMinh': {'vai': 'cong-chuc', 'so_gio': 30}, 'x:fields': [{'id': 'cccd'}],
    'documentsRequired': [{'name': 'Tờ khai', 'required': True, 'x:noiBo': 'bí mật'}],
    'legislation': [f'{SITE}/id/law/luat-ho-tich-2014/dieu-17'], 'x:jurisdiction': 'noi-cu-tru',
    'x:issuesCertificate': False, 'dcterms:source': 'https://vpcp.dichvucong.gov.vn/x', 'areaServed': {'@id': f'{SITE}/id/area/79'},
}
ARTICLE_LD = {
    '@context': {}, '@id': f'{SITE}/id/law/luat-ho-tich-2014/dieu-17', '@type': 'Legislation',
    'name': 'Điều 17. Thẩm quyền đăng ký kết hôn', 'text': 'Ủy ban nhân dân cấp xã...',
    'legislationIdentifier': '60/2014/QH13 - Điều 17',
    'isPartOf': {'@type': 'Legislation', 'name': 'Luật Hộ tịch', 'legislationIdentifier': '60/2014/QH13', 'url': 'https://vanban.chinhphu.vn/1'},
    'source': 'https://vanban.chinhphu.vn/1', 'validFrom': '2016-01-01', 'validThrough': '2027-02-28',
    'x:status': 'con-hieu-luc', 'isReplacedBy': f'{SITE}/id/law/luat-ho-tich-2026/dieu-17',
}
ANSWER = {
    'kind': 'answer', 'text': 'Đăng ký kết hôn tại UBND phường nơi cư trú.', 'asOf': '2026-11-11',
    'citations': [
        {'id': 'area:26734', 'uri': f'{SITE}/id/area/26734', 'label': 'Phường Bến Thành'},
        {'id': 'service:1.000894', 'uri': f'{SITE}/id/service/1.000894', 'label': 'Thủ tục Đăng ký kết hôn'},
    ],
    'ward': {'code': '26734', 'name': 'Phường Bến Thành'}, 'serviceCode': '1.000894',
    'speech': ['ký'], 'debug': {'prompt': 'hệ thống'},
    'blocks': [
        {'type': 'facts', 'items': [{'key': 'fee', 'label': 'Lệ phí', 'value': 'Miễn lệ phí', 'cite': 2},
                                    {'key': 'time', 'label': 'Thời hạn giải quyết', 'value': 'Giải quyết ngay'}]},
        {'type': 'docs', 'items': [{'name': 'Tờ khai', 'required': True},
                                   {'name': 'Giấy xác nhận cũ', 'required': False, 'condition': 'nếu xin cấp lại'}]},
        {'type': 'steps', 'items': [{'title': 'Nộp hồ sơ', 'note': 'tại UBND phường'}, {'title': 'Nhận kết quả'}]},
        {'type': 'basis', 'items': [
            {'n': 1, 'id': 'area:26734', 'uri': f'{SITE}/id/area/26734', 'label': 'Phường Bến Thành', 'quote': 'trích riêng'},
            {'n': 2, 'id': 'service:1.000894', 'uri': f'{SITE}/id/service/1.000894', 'label': 'Thủ tục Đăng ký kết hôn', 'quote': 'trích riêng'}]},
        {'type': 'actions', 'items': [{'kind': 'checklist'}, {'kind': 'ask-officer'}]},
    ],
}
CLARIFY = {
    'kind': 'clarify', 'source': 'rule', 'text': 'Trước đây bạn đã từng kết hôn chưa?', 'fact': 'tinh-trang-truoc',
    'options': [{'value': 'chua', 'label': 'Chưa từng'}, {'value': 'ly-hon', 'label': 'Đã ly hôn'}],
}


class FakeBff:
    def __init__(self):
        self.requests = []
        self.token_calls = 0
        self.ask_status = 200
        self.ask_body = ANSWER
        self.ask_headers = {}
        self.overrides = {}
        # (method, path) -> (status, body) for the staff routes under /internal/mcp.
        self.internal = {}

    def handler(self, request):
        path = request.url.path
        if path.endswith('/protocol/openid-connect/token'):
            self.token_calls += 1
            return httpx2.Response(200, json={'access_token': f'svc-{self.token_calls}', 'expires_in': 300})
        self.requests.append(request)
        if path in self.overrides:
            return httpx2.Response(200, json=self.overrides[path])
        if (request.method, path) in self.internal:
            status, body = self.internal[(request.method, path)]
            return httpx2.Response(status, json=body)
        if path == '/public/areas':
            return httpx2.Response(200, json=AREAS)
        if path == '/public/services':
            return httpx2.Response(200, json=SERVICES)
        if path == '/id/service/1.000894':
            return httpx2.Response(200, json=SERVICE_LD, headers={'content-type': 'application/ld+json'})
        if path == '/id/law/luat-ho-tich-2014/dieu-17':
            return httpx2.Response(200, json=ARTICLE_LD, headers={'content-type': 'application/ld+json'})
        if path.startswith('/id/'):
            return httpx2.Response(404, json={'message': 'Không tìm thấy'})
        if path == '/internal/mcp/ask':
            return httpx2.Response(self.ask_status, json=self.ask_body, headers=self.ask_headers)
        return httpx2.Response(404, json={'message': 'Không tìm thấy'})


@pytest.fixture
def fake():
    return FakeBff()


@pytest.fixture
def who():
    return {'sub': 'u-1', 'username': 'mcp.sua', 'client': 'mcp-claude', 'can_write': True}


@pytest.fixture
def server(config, fake, clock, who):
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(fake.handler))
    mcp = FastMCP('test')
    tools.register(mcp, Bff(http, config, clock=clock), config.site_url, identity=lambda: who)
    return mcp


async def call(server, name, args):
    async with Client(server) as client:
        result = await client.call_tool(name, args)
    return result.structured_content


async def test_tool_list(server):
    async with Client(server) as client:
        listed = {t.name: t for t in await client.list_tools()}
    assert {n for n, t in listed.items() if t.annotations.read_only_hint is False} == WRITE_TOOLS
    for name, t in listed.items():
        assert any(ch in t.description for ch in 'ăâđêôơưàáảãạ'), name
        if name in WRITE_TOOLS:
            assert t.annotations.destructive_hint is False
        else:
            assert t.annotations.read_only_hint is True
    old = ['tra_phuong', 'tim_thu_tuc', 'xem_thu_tuc', 'tra_dieu_luat', 'hoi_tro_ly']
    assert all(listed[n].annotations.read_only_hint is True for n in old)
    assert set(listed['xem_dieu_hanh'].input_schema['properties']) == {'so_ngay'}
    assert set(listed['xem_hang_viec'].input_schema['properties']) == {'trang_thai'}
    assert set(listed['soan_thu_tuc'].input_schema['properties']) == {'ma', 'thu_tuc'}
    assert listed['soan_thu_tuc'].input_schema['required'] == ['ma', 'thu_tuc']


async def test_tra_phuong_finds_by_name_without_accents_and_by_code(server, fake):
    out = await call(server, 'tra_phuong', {'ten': 'ben thanh'})
    assert out['ket_qua'] == [{'ma': '26734', 'ten': 'Phường Bến Thành', 'nguon': f'{SITE}/id/area/26734'}]
    out = await call(server, 'tra_phuong', {'ma': '27100'})
    assert out['ket_qua'][0]['nguon'] == f'{SITE}/id/area/27100'
    assert all(r.url.path == '/public/areas' for r in fake.requests)


async def test_tim_thu_tuc_searches_published_services(server, fake):
    out = await call(server, 'tim_thu_tuc', {'tu_khoa': 'kết hôn'})
    assert out['ket_qua'] == [{'ma': '1.000894', 'ten': 'Đăng ký kết hôn', 'tham_quyen': 'noi-cu-tru', 'le_phi': 0,
                               'thoi_han': 'P1D', 'nguon': f'{SITE}/id/service/1.000894'}]
    assert fake.requests[0].url.path == '/public/services'


async def test_xem_thu_tuc_reads_the_linked_data_page(server, fake):
    out = await call(server, 'xem_thu_tuc', {'ma': '1.000894'})
    req = fake.requests[0]
    assert req.url.path == '/id/service/1.000894'
    assert 'application/ld+json' in req.headers['accept']
    assert out['nguon'] == f'{SITE}/id/service/1.000894'
    assert out['ten'] == 'Đăng ký kết hôn'
    assert out['giay_to'] == [{'ten': 'Tờ khai', 'bat_buoc': True}]
    assert out['can_cu'] == [f'{SITE}/id/law/luat-ho-tich-2014/dieu-17']
    assert out['le_phi'] == {'so_tien': 0, 'don_vi': 'VND', 'ghi_chu': 'Miễn lệ phí'}


async def test_xem_thu_tuc_unknown_code_is_a_tool_error(server):
    async with Client(server) as client:
        with pytest.raises(ToolError, match='Không tìm thấy'):
            await client.call_tool('xem_thu_tuc', {'ma': '9.999999'})


async def test_tra_dieu_luat_reads_the_article_on_a_day(server, fake):
    out = await call(server, 'tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17, 'ngay': '2026-11-11'})
    req = fake.requests[0]
    assert req.url.path == '/id/law/luat-ho-tich-2014/dieu-17'
    assert req.url.params['asOf'] == '2026-11-11'
    assert out['nguon'] == f'{SITE}/id/law/luat-ho-tich-2014/dieu-17'
    assert out['tinh_trang'] == 'con-hieu-luc'
    assert out['thay_bang'] == f'{SITE}/id/law/luat-ho-tich-2026/dieu-17'
    await call(server, 'tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17})
    assert 'asOf' not in fake.requests[1].url.params


async def test_hoi_tro_ly_forwards_no_x_forwarded_for_header(server, fake):
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Đăng ký kết hôn ở đâu?', 'ma_phuong': '26734', 'ngay': '2026-11-11'})
    req = fake.requests[0]
    assert req.method == 'POST' and req.url.path == '/internal/mcp/ask'
    assert json.loads(req.content) == {'question': 'Đăng ký kết hôn ở đâu?', 'wardCode': '26734', 'asOf': '2026-11-11'}
    assert req.headers['authorization'] == 'Bearer svc-1'
    assert not any(h.lower() in ('x-forwarded-for', 'x-real-ip', 'forwarded') for h in req.headers)
    assert out['tra_loi'].startswith('Đăng ký kết hôn')
    assert out['nguon'] == [f'{SITE}/id/area/26734', f'{SITE}/id/service/1.000894']
    assert out['trich_dan'][1] == {'nhan': 'Thủ tục Đăng ký kết hôn', 'nguon': f'{SITE}/id/service/1.000894'}


async def test_hoi_tro_ly_renders_blocks_as_short_plain_text(server):
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Đăng ký kết hôn cần gì?'})
    assert out['blocks'] == [
        'Lệ phí: Miễn lệ phí [2]\nThời hạn giải quyết: Giải quyết ngay',
        'Giấy tờ cần nộp:\n- Tờ khai\n- Giấy xác nhận cũ (không bắt buộc) (nếu xin cấp lại)',
        'Các bước:\n1. Nộp hồ sơ: tại UBND phường\n2. Nhận kết quả',
        'Căn cứ:\n[1] Phường Bến Thành\n[2] Thủ tục Đăng ký kết hôn',
    ]
    text = json.dumps(out, ensure_ascii=False)
    assert 'speech' not in text and 'trích riêng' not in text and 'ask-officer' not in text


async def test_hoi_tro_ly_clarify_is_the_question_with_its_options(server, fake):
    fake.ask_body = CLARIFY
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Xác nhận tình trạng hôn nhân cần gì?'})
    assert out['loai'] == 'clarify'
    assert out['tra_loi'] == 'Trước đây bạn đã từng kết hôn chưa?\nLựa chọn:\n- Chưa từng\n- Đã ly hôn'
    assert 'blocks' not in out and 'fact' not in json.dumps(out)


async def test_hoi_tro_ly_greeting_is_its_text_with_the_sample_questions(server, fake):
    fake.ask_body = {'kind': 'greeting', 'text': 'Xin chào! Tôi trả lời câu hỏi về thủ tục.', 'asOf': '2026-11-14', 'suggestions': [
        {'question': 'Đăng ký khai sinh cần giấy tờ gì?', 'source': 'service:1.001193'}, {'question': {'x': 1}}, 'rác',
        {'question': 'Đăng ký kết hôn mất bao lâu?', 'source': 'service:1.000894'}]}
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'xin chào'})
    assert out['loai'] == 'greeting' and out['tra_loi'] == 'Xin chào! Tôi trả lời câu hỏi về thủ tục.'
    assert out['goi_y'] == ['Đăng ký khai sinh cần giấy tờ gì?', 'Đăng ký kết hôn mất bao lâu?']


async def test_hoi_tro_ly_ask_ward_and_ward_help_are_their_text(server, fake):
    fake.ask_body = {'kind': 'ask-ward', 'text': 'Phường/xã cũ của bạn tên là gì? Ví dụ: Phường Bến Nghé, Quận 1.'}
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Phường cũ của tôi nay là phường nào?'})
    assert out['loai'] == 'ask-ward' and out['tra_loi'].startswith('Phường/xã cũ của bạn tên là gì?')
    assert 'goi_y' not in out
    fake.ask_body = {'kind': 'ward-help', 'text': 'Bạn có thể xem bản đồ phường mới.', 'links': [{'label': 'Xem bản đồ phường mới', 'href': '/do-thi'}]}
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Không nhớ'})
    assert out['loai'] == 'ward-help' and out['tra_loi'] == 'Bạn có thể xem bản đồ phường mới.'


async def test_hoi_tro_ly_no_basis_has_text_and_no_blocks(server, fake):
    fake.ask_body = {'kind': 'no-basis', 'text': 'Tôi chưa có căn cứ để trả lời câu này.', 'asOf': '2026-11-13'}
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Xây nhà cần giấy phép gì?'})
    assert out['loai'] == 'no-basis' and out['tra_loi'].startswith('Tôi chưa có căn cứ')
    assert 'blocks' not in out and out['nguon'] == []


async def test_hoi_tro_ly_no_basis_suggests_questions_and_labels_the_note_as_no_legal_basis(server, fake):
    fake.ask_body = {'kind': 'no-basis', 'text': 'Tôi chưa có căn cứ để trả lời câu này.', 'asOf': '2026-11-14', 'model': 'qwen3:4b-instruct',
                     'note': 'Bạn nên hỏi UBND phường và mang 2 bản sao.', 'suggestions': [
                         {'question': 'Đăng ký khai sinh cần giấy tờ gì?', 'source': 'service:1.001193'},
                         {'question': 'Cho tôi biết nơi đăng ký khai sinh?', 'source': 'KT-0002'}]}
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Xây nhà cần giấy phép gì?'})
    assert out['loai'] == 'no-basis' and out['tra_loi'].startswith('Tôi chưa có căn cứ')
    assert out['goi_y'] == ['Đăng ký khai sinh cần giấy tờ gì?', 'Cho tôi biết nơi đăng ký khai sinh?']
    assert out['tham_khao'] == 'Tham khảo, chưa có căn cứ pháp lý: Bạn nên hỏi UBND phường và mang 2 bản sao.'
    assert out['nguon'] == [] and 'model' not in out


async def test_hoi_tro_ly_has_no_note_when_the_answer_has_none_or_it_is_not_text(server, fake):
    fake.ask_body = {'kind': 'no-basis', 'text': 'Tôi chưa có căn cứ.', 'note': {'x': 1}}
    assert 'tham_khao' not in await call(server, 'hoi_tro_ly', {'cau_hoi': 'Xây nhà cần giấy phép gì?'})
    fake.ask_body = {**ANSWER, 'note': 'Ghi chú lạc.'}
    assert 'tham_khao' not in await call(server, 'hoi_tro_ly', {'cau_hoi': 'Đăng ký kết hôn cần gì?'})


async def test_blocks_of_the_wrong_shape_are_skipped(server, fake):
    fake.ask_body = {**ANSWER, 'blocks': ['rác', {'type': 'facts', 'items': 'rác'}, {'type': 'table', 'rows': [['A', 'B'], 'rác', ['C']]},
                                          {'type': 'steps', 'items': [{'title': {'x': 1}}]}]}
    out = await call(server, 'hoi_tro_ly', {'cau_hoi': 'Đăng ký kết hôn cần gì?'})
    assert out['blocks'] == ['Phường/xã cũ thành phường/xã mới:\nA thành B']


async def test_hoi_tro_ly_maps_503_to_busy_tool_error(server, fake):
    fake.ask_status, fake.ask_body = 503, {'message': 'Trợ lý đang bận'}
    async with Client(server) as client:
        with pytest.raises(ToolError, match='bận'):
            await client.call_tool('hoi_tro_ly', {'cau_hoi': 'Khai sinh cần gì?'})


@pytest.mark.parametrize('status,headers,wait', [(503, {'Retry-After': '7'}, 7), (429, {}, 5), (503, {'Retry-After': 'soon'}, 5)])
async def test_bff_busy_answers_carry_retry_after(server, fake, status, headers, wait):
    fake.ask_status, fake.ask_body, fake.ask_headers = status, {'message': 'bận'}, headers
    async with Client(server) as client:
        with pytest.raises(ToolError, match=f'Retry-After: {wait}\\)'):
            await client.call_tool('hoi_tro_ly', {'cau_hoi': 'Khai sinh cần gì?'})


async def test_xem_thu_tuc_lists_a_note_of_the_procedure_as_a_note_not_a_paper(server, fake):
    note = 'Không được ủy quyền; một bên có thể trực tiếp nộp hồ sơ'
    fake.overrides['/id/service/1.000894'] = {**SERVICE_LD, 'documentsRequired': [
        {'name': 'Tờ khai', 'required': True}, {'name': note, 'required': False, 'x:kind': 'note'}]}
    out = await call(server, 'xem_thu_tuc', {'ma': '1.000894'})
    assert out['giay_to'] == [{'ten': 'Tờ khai', 'bat_buoc': True}]
    assert out['luu_y'] == [note]


async def test_xem_thu_tuc_without_a_note_has_no_luu_y(server, fake):
    out = await call(server, 'xem_thu_tuc', {'ma': '1.000894'})
    assert 'luu_y' not in out


async def test_nested_values_are_reduced_to_allowed_fields(server, fake):
    fake.overrides['/id/service/1.000894'] = {**SERVICE_LD, 'provider': {
        '@type': 'GovernmentOrganization', 'name': 'UBND cấp xã', 'email': 'can-bo-1@example.test'}}
    fake.overrides['/id/law/luat-ho-tich-2014/dieu-17'] = {**ARTICLE_LD, 'isReplacedBy': {
        '@id': f'{SITE}/id/law/luat-ho-tich-2026/dieu-17', 'x:noiBo': 'bí mật'}}
    service = await call(server, 'xem_thu_tuc', {'ma': '1.000894'})
    assert service['co_quan'] == 'UBND cấp xã'
    article = await call(server, 'tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17})
    assert article['thay_bang'] == f'{SITE}/id/law/luat-ho-tich-2026/dieu-17'
    text = json.dumps([service, article], ensure_ascii=False)
    assert 'can-bo-1' not in text and 'bí mật' not in text
    # Any other nested value in a scalar field is dropped, not passed through.
    fake.overrides['/id/service/1.000894'] = {**SERVICE_LD, 'name': {'vi': 'Đăng ký', 'owner': 'can-bo-1'},
                                              'x:processingTimeNote': ['can-bo-1']}
    service = await call(server, 'xem_thu_tuc', {'ma': '1.000894'})
    assert 'ten' not in service and 'ghi_chu_thoi_han' not in service


async def test_items_without_a_code_are_skipped(server, fake):
    fake.overrides['/public/areas'] = [{'name': 'Phường Bến Thành'}, *AREAS, 'rác']
    fake.overrides['/public/services'] = [{'name': 'Đăng ký kết hôn'}, {'code': 7, 'name': 'Kết hôn lại'}, *SERVICES]
    areas = await call(server, 'tra_phuong', {'ten': 'Bến Thành'})
    assert [a['ma'] for a in areas['ket_qua']] == ['26734']
    services = await call(server, 'tim_thu_tuc', {'tu_khoa': 'kết hôn'})
    assert [s['ma'] for s in services['ket_qua']] == ['1.000894']


async def test_service_token_is_reused_until_near_expiry(server, fake, clock):
    await call(server, 'hoi_tro_ly', {'cau_hoi': 'Khai sinh cần gì?'})
    await call(server, 'hoi_tro_ly', {'cau_hoi': 'Kết hôn cần gì?'})
    assert fake.token_calls == 1
    clock.at += 271
    await call(server, 'hoi_tro_ly', {'cau_hoi': 'Kết hôn cần gì?'})
    assert fake.token_calls == 2


async def test_calls_carry_their_time_limits(server, fake):
    await call(server, 'tim_thu_tuc', {'tu_khoa': 'khai sinh'})
    await call(server, 'hoi_tro_ly', {'cau_hoi': 'Khai sinh cần gì?'})
    assert fake.requests[0].extensions['timeout']['read'] == 15
    assert fake.requests[1].extensions['timeout']['read'] == 70


async def test_bff_budget_reports_busy(config, fake, clock):
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(fake.handler))
    mcp = FastMCP('test')
    tools.register(mcp, Bff(http, config.__class__(**{**config.__dict__, 'bff_per_min': 2}), clock=clock), SITE)
    await call(mcp, 'tim_thu_tuc', {'tu_khoa': 'khai sinh'})
    await call(mcp, 'tim_thu_tuc', {'tu_khoa': 'khai sinh'})
    async with Client(mcp) as client:
        with pytest.raises(ToolError, match='bận'):
            await client.call_tool('tim_thu_tuc', {'tu_khoa': 'khai sinh'})
    assert len(fake.requests) == 2
    clock.at += 61
    await call(mcp, 'tim_thu_tuc', {'tu_khoa': 'khai sinh'})


STAFF = '/internal/mcp'
QUEUE = {
    'counts': {'moi': 2, 'dang-soan': 1, 'lam-ro': 0, 'cho-dan': 0, 'cho-duyet': 1},
    'items': [
        {'id': 'q-1', 'service': {'code': '1.000894', 'name': 'Đăng ký kết hôn'}, 'status': 'moi',
         'dueAt': '2026-12-05T09:00:00Z', 'draftedBy': None, 'excerpt': 'Cần giấy gì để kết hôn?'},
        {'id': 'q-2', 'service': None, 'status': 'cho-duyet', 'dueAt': None, 'draftedBy': 'chuyen.vien', 'excerpt': 'Hỏi chung'},
    ],
}
APPROVALS = {'drafts': [{'kind': 'thu-tuc', 'ref': '1.000894', 'draftedBy': 'mcp.sua', 'bundle': 'b-1', 'updatedAt': '2026-12-04T01:00:00Z'}],
             'questions': 3}
FULL = {'code': '1.000894', 'status': 'xuat-ban', 'live': {'identifier': '1.000894', 'name': 'Đăng ký kết hôn', 'x:fields': [{'id': 'cccd'}]},
        'draft': {'identifier': '1.000894', 'name': 'Đăng ký kết hôn (sửa)'}, 'draftBy': 'mcp.sua'}
DRAFT = {'identifier': '1.000894', 'name': 'Đăng ký kết hôn (sửa)', 'x:jurisdiction': 'noi-cu-tru'}


def staff(fake):
    return [r for r in fake.requests if r.url.path.startswith(STAFF)]


async def test_every_registered_tool_is_named_and_the_write_tools_are_among_them(server):
    async with Client(server) as client:
        registered = {t.name for t in await client.list_tools()}
    assert registered == set(tools.NAMES)
    assert WRITE_TOOLS <= set(tools.NAMES)


async def test_xem_dieu_hanh_passes_the_window_and_the_service_token(server, fake):
    fake.internal[('GET', f'{STAFF}/dashboard')] = (200, {'asked': 5, 'coverage': {'services': 3}, 'lawChanges': []})
    out = await call(server, 'xem_dieu_hanh', {})
    req = staff(fake)[0]
    assert dict(req.url.params) == {'days': '30'}
    assert req.headers['authorization'] == 'Bearer svc-1'
    assert out == {'asked': 5, 'coverage': {'services': 3}, 'lawChanges': []}
    await call(server, 'xem_dieu_hanh', {'so_ngay': 7})
    assert dict(staff(fake)[1].url.params) == {'days': '7'}


async def test_xem_dieu_hanh_refuses_other_windows(server, fake):
    async with Client(server) as client:
        with pytest.raises(ToolError, match='7 hoặc 30'):
            await client.call_tool('xem_dieu_hanh', {'so_ngay': 14})
    assert staff(fake) == []


async def test_xem_hang_viec_shapes_items(server, fake):
    fake.internal[('GET', f'{STAFF}/queue')] = (200, QUEUE)
    out = await call(server, 'xem_hang_viec', {})
    assert staff(fake)[0].url.params.get('status') is None
    assert out['so_luong'] == QUEUE['counts']
    assert out['danh_sach'] == [
        {'ma': 'q-1', 'thu_tuc': {'ma': '1.000894', 'ten': 'Đăng ký kết hôn'}, 'trang_thai': 'moi',
         'han': '2026-12-05T09:00:00Z', 'nguoi_giu': None, 'trich': 'Cần giấy gì để kết hôn?'},
        {'ma': 'q-2', 'thu_tuc': None, 'trang_thai': 'cho-duyet', 'han': None, 'nguoi_giu': 'chuyen.vien', 'trich': 'Hỏi chung'},
    ]
    await call(server, 'xem_hang_viec', {'trang_thai': 'moi'})
    assert dict(staff(fake)[1].url.params) == {'status': 'moi'}


async def test_xem_hang_viec_passes_the_bff_refusal_of_a_status(server, fake):
    fake.internal[('GET', f'{STAFF}/queue')] = (400, {'message': 'Trạng thái không hợp lệ'})
    async with Client(server) as client:
        with pytest.raises(ToolError, match='Trạng thái không hợp lệ'):
            await client.call_tool('xem_hang_viec', {'trang_thai': 'xyz'})


async def test_xem_cho_duyet_shapes_drafts_and_the_question_count(server, fake):
    fake.internal[('GET', f'{STAFF}/approvals')] = (200, APPROVALS)
    out = await call(server, 'xem_cho_duyet', {})
    assert out == {'ban_thao': [{'loai': 'thu-tuc', 'ma': '1.000894', 'nguoi_soan': 'mcp.sua', 'goi': 'b-1',
                                 'cap_nhat': '2026-12-04T01:00:00Z'}],
                   'cau_hoi_cho_duyet': 3}


async def test_xem_thu_tuc_day_du_has_the_live_version_and_the_draft(server, fake):
    fake.internal[('GET', f'{STAFF}/services/1.000894')] = (200, FULL)
    out = await call(server, 'xem_thu_tuc_day_du', {'ma': '1.000894'})
    assert out == {'ma': '1.000894', 'trang_thai': 'xuat-ban', 'dang_dung': FULL['live'], 'ban_nhap': FULL['draft'],
                   'nguoi_soan': 'mcp.sua'}


async def test_xem_thu_tuc_day_du_of_a_procedure_never_published_has_no_live_version(server, fake):
    fake.internal[('GET', f'{STAFF}/services/9.000001')] = (200, {'code': '9.000001', 'status': 'nhap', 'live': None,
                                                                  'draft': {'identifier': '9.000001'}, 'draftBy': None})
    out = await call(server, 'xem_thu_tuc_day_du', {'ma': '9.000001'})
    assert out['dang_dung'] is None
    assert out['ban_nhap'] == {'identifier': '9.000001'}
    assert 'nguoi_soan' not in out


async def test_xem_thu_tuc_day_du_checks_the_code_and_passes_a_404(server, fake):
    async with Client(server) as client:
        with pytest.raises(ToolError, match='Mã thủ tục không hợp lệ'):
            await client.call_tool('xem_thu_tuc_day_du', {'ma': '../x'})
        with pytest.raises(ToolError, match='Không tìm thấy'):
            await client.call_tool('xem_thu_tuc_day_du', {'ma': '9.999999'})
    assert [r.url.path for r in staff(fake)] == [f'{STAFF}/services/9.999999']


@pytest.mark.parametrize('name,args', [
    ('soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': DRAFT}),
    ('gui_duyet_thu_tuc', {'ma': '1.000894'}),
])
async def test_write_tool_refused_for_read_only(server, fake, who, name, args):
    who['can_write'] = False
    async with Client(server) as client:
        with pytest.raises(ToolError, match='Tài khoản này chỉ được đọc.'):
            await client.call_tool(name, args)
    assert fake.requests == []
    assert fake.token_calls == 0


async def test_soan_thu_tuc_sends_username_and_service(server, fake):
    fake.internal[('PUT', f'{STAFF}/services/1.000894')] = (200, {'code': '1.000894', 'saved': True})
    out = await call(server, 'soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': DRAFT})
    req = staff(fake)[0]
    assert json.loads(req.content) == {'username': 'mcp.sua', 'service': DRAFT}
    assert req.headers['authorization'] == 'Bearer svc-1'
    assert out['ma'] == '1.000894'
    assert out['da_luu'] is True
    assert 'gui_duyet_thu_tuc' in out['luu_y']


async def test_soan_thu_tuc_needs_a_username(server, fake, who):
    who['username'] = None
    async with Client(server) as client:
        with pytest.raises(ToolError, match='chỉ được đọc'):
            await client.call_tool('soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': DRAFT})
    assert fake.requests == []


async def test_soan_thu_tuc_too_large(server, fake):
    big = {**DRAFT, 'x:note': 'ế' * tools.MAX_SERVICE_BYTES}
    async with Client(server) as client:
        with pytest.raises(ToolError, match='^Thủ tục quá lớn để sửa qua MCP; hãy sửa ở Xưởng.$'):
            await client.call_tool('soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': big})
    assert fake.requests == []


async def test_soan_thu_tuc_checks_the_code_before_calling(server, fake):
    async with Client(server) as client:
        with pytest.raises(ToolError, match='Mã thủ tục không hợp lệ'):
            await client.call_tool('soan_thu_tuc', {'ma': '1.0/../2', 'thu_tuc': DRAFT})
    assert fake.requests == []


async def test_soan_thu_tuc_lists_every_reason_of_a_400(server, fake):
    fake.internal[('PUT', f'{STAFF}/services/1.000894')] = (
        400, {'message': 'Bản nháp chưa hợp lệ', 'errors': ['Thiếu tên thủ tục', 'Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"']})
    async with Client(server) as client:
        with pytest.raises(ToolError) as caught:
            await client.call_tool('soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': {'identifier': '1.000894'}})
    assert 'Bản nháp chưa hợp lệ' in str(caught.value)
    assert 'Thiếu tên thủ tục; Nơi nộp phải là' in str(caught.value)


async def test_a_422_joins_its_reasons_with_a_semicolon(server, fake):
    fake.internal[('PUT', f'{STAFF}/services/1.000894')] = (422, {'errors': ['một', 'hai']})
    async with Client(server) as client:
        with pytest.raises(ToolError, match='một; hai'):
            await client.call_tool('soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': DRAFT})


async def test_soan_thu_tuc_passes_the_bff_refusal_of_a_reduced_level(server, fake):
    fake.internal[('PUT', f'{STAFF}/services/1.000894')] = (403, {'message': 'Tài khoản này chỉ được đọc.'})
    async with Client(server) as client:
        with pytest.raises(ToolError, match='Tài khoản này chỉ được đọc.'):
            await client.call_tool('soan_thu_tuc', {'ma': '1.000894', 'thu_tuc': DRAFT})


async def test_gui_duyet_posts_the_username(server, fake):
    fake.internal[('POST', f'{STAFF}/services/1.000894/submit')] = (200, {'bundle': 'b-9', 'submitted': ['thu-tuc']})
    out = await call(server, 'gui_duyet_thu_tuc', {'ma': '1.000894'})
    assert json.loads(staff(fake)[0].content) == {'username': 'mcp.sua'}
    assert out == {'ma': '1.000894', 'goi': 'b-9', 'da_gui': ['thu-tuc']}


async def test_gui_duyet_passes_bff_409_message(server, fake):
    message = 'Thủ tục còn phần quy tắc đang soạn ở Xưởng; gửi duyệt ở Xưởng.'
    fake.internal[('POST', f'{STAFF}/services/1.000894/submit')] = (409, {'message': message})
    async with Client(server) as client:
        with pytest.raises(ToolError) as caught:
            await client.call_tool('gui_duyet_thu_tuc', {'ma': '1.000894'})
    assert message in str(caught.value)


ALLOWED = {
    'tra_phuong': {'ket_qua', 'ma', 'ten', 'nguon'},
    'tim_thu_tuc': {'ket_qua', 'ma', 'ten', 'tham_quyen', 'le_phi', 'thoi_han', 'nguon'},
    'xem_thu_tuc': {'ma', 'ten', 'linh_vuc', 'co_quan', 'le_phi', 'so_tien', 'don_vi', 'ghi_chu', 'thoi_han',
                    'ghi_chu_thoi_han', 'thoi_gian_xac_minh', 'giay_to', 'bat_buoc', 'luu_y', 'can_cu', 'tham_quyen', 'cap_giay',
                    'nguon_goc', 'nguon'},
    'tra_dieu_luat': {'ten', 'noi_dung', 'so_hieu', 'van_ban', 'so_hieu_van_ban', 'hieu_luc_tu', 'hieu_luc_den',
                      'tinh_trang', 'thay_bang', 'nguon_goc', 'nguon'},
    'hoi_tro_ly': {'loai', 'tra_loi', 'blocks', 'trich_dan', 'nhan', 'nguon', 'phuong', 'ma', 'ten', 'ma_thu_tuc', 'ngay',
                   'lua_chon', 'quan_huyen'},
}


def keys_of(value):
    if isinstance(value, dict):
        return set(value) | set().union(*(keys_of(v) for v in value.values()))
    if isinstance(value, list):
        return set().union(*(keys_of(v) for v in value)) if value else set()
    return set()


async def test_tools_never_return_unexpected_fields_of_private_data(server):
    calls = {
        'tra_phuong': {'ten': 'Phường'},
        'tim_thu_tuc': {'tu_khoa': 'Đăng ký'},
        'xem_thu_tuc': {'ma': '1.000894'},
        'tra_dieu_luat': {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17},
        'hoi_tro_ly': {'cau_hoi': 'Kết hôn?'},
    }
    for name, args in calls.items():
        out = await call(server, name, args)
        assert keys_of(out) <= ALLOWED[name], (name, keys_of(out) - ALLOWED[name])
        text = json.dumps(out, ensure_ascii=False)
        for secret in ('Nguyễn', 'nguyen.van.a', 'can-bo-1', 'processKey', 'cccd', 'bí mật', 'hệ thống', 'population'):
            assert secret not in text, (name, secret)


@pytest.mark.parametrize('name,args', [
    ('xem_thu_tuc', {'ma': '1.000894; drop'}),
    ('xem_thu_tuc', {'ma': '../admin'}),
    ('xem_thu_tuc', {'ma': ''}),
    ('tra_phuong', {'ma': '1234'}),
    ('tra_phuong', {'ma': '123456'}),
    ('tra_phuong', {'ma': 'abcde'}),
    ('tra_phuong', {}),
    ('tra_dieu_luat', {'so_hieu': 'Luật Hộ tịch', 'dieu': 17}),
    ('tra_dieu_luat', {'so_hieu': 'luat/../x', 'dieu': 17}),
    ('tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 0}),
    ('tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17, 'ngay': '2026-13-01'}),
    ('tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17, 'ngay': '11/11/2026'}),
    ('tra_dieu_luat', {'so_hieu': 'luat-ho-tich-2014', 'dieu': 17, 'ngay': '2026-02-30'}),
    ('tim_thu_tuc', {'tu_khoa': ''}),
    ('tim_thu_tuc', {'tu_khoa': 'x' * 101}),
    ('hoi_tro_ly', {'cau_hoi': ''}),
    ('hoi_tro_ly', {'cau_hoi': 'x' * 501}),
    ('hoi_tro_ly', {'cau_hoi': 'Kết hôn?', 'ma_phuong': '26-34'}),
    ('hoi_tro_ly', {'cau_hoi': 'Kết hôn?', 'ngay': '2026-1-1'}),
])
async def test_tool_input_validation(server, fake, name, args):
    async with Client(server) as client:
        with pytest.raises(ToolError):
            await client.call_tool(name, args)
    assert fake.requests == []
