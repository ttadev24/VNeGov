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
import os
import random
import struct
import sys
import zipfile
import zlib
from xml.sax.saxutils import escape

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'eval', 'docs')
NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"')


def run(text, bold=False):
    rpr = '<w:rPr><w:b/></w:rPr>' if bold else ''
    return f'<w:r>{rpr}<w:t xml:space="preserve">{escape(text)}</w:t></w:r>'


def p(text='', bold=False, center=False, num=False):
    ppr = ''
    if center or num:
        ppr = '<w:pPr>' + ('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' if num else '') + ('<w:jc w:val="center"/>' if center else '') + '</w:pPr>'
    return f'<w:p>{ppr}{run(text, bold) if text else ""}</w:p>'


def tc(text, width, bold=False, vmerge=None, span=1):
    pr = f'<w:tcW w:w="{width}" w:type="dxa"/>'
    if span > 1:
        pr += f'<w:gridSpan w:val="{span}"/>'
    if vmerge == 'restart':
        pr += '<w:vMerge w:val="restart"/>'
    elif vmerge == 'cont':
        pr += '<w:vMerge/>'
    body = p(text, bold) if vmerge != 'cont' else '<w:p/>'
    return f'<w:tc><w:tcPr>{pr}</w:tcPr>{body}</w:tc>'


def table(widths, rows):
    borders = ''.join(f'<w:{s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>' for s in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'))
    grid = ''.join(f'<w:gridCol w:w="{w}"/>' for w in widths)
    trs = ''.join('<w:tr>' + ''.join(r) + '</w:tr>' for r in rows)
    return f'<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>{borders}</w:tblBorders></w:tblPr><w:tblGrid>{grid}</w:tblGrid>{trs}</w:tbl>'


def image_run(rid, cx=914400, cy=914400):
    return ('<w:r><w:drawing><wp:inline><wp:extent cx="%d" cy="%d"/><wp:docPr id="1" name="Logo"/>'
            '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'
            '<pic:nvPicPr><pic:cNvPr id="0" name="image1.png"/><pic:cNvPicPr/></pic:nvPicPr>'
            '<pic:blipFill><a:blip r:embed="%s"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="%d" cy="%d"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr>'
            '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>') % (cx, cy, rid, cx, cy)


def noise_png(w, h, seed=7):
    rnd = random.Random(seed)
    raw = b''.join(b'\x00' + bytes(rnd.getrandbits(8) for _ in range(w * 3)) for _ in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')


NUMBERING = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ' + NS + '>'
             '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/>'
             '<w:lvlText w:val="%1."/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum>'
             '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>')


def save(name, body, numbering=False, image=None):
    ct = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
          + ('<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' if numbering else '')
          + '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    drels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    if numbering:
        drels += '<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
    if image:
        drels += '<Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>'
    drels += '</Relationships>'
    doc = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {NS}><w:body>{body}<w:sectPr/></w:body></w:document>'
    with zipfile.ZipFile(os.path.join(OUT, name + '.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', ct)
        z.writestr('_rels/.rels', rels)
        z.writestr('word/_rels/document.xml.rels', drels)
        z.writestr('word/document.xml', doc)
        if numbering:
            z.writestr('word/numbering.xml', NUMBERING)
        if image:
            z.writestr('word/media/image1.png', image)


def motto(left1, left2):
    return table([4200, 5400], [
        [tc(left1, 4200), tc('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 5400, True)],
        [tc(left2, 4200, True), tc('Độc lập - Tự do - Hạnh phúc', 5400, True)],
    ])


# 5. Six-row table with merged cells (vertical merge of the responsibility column, one row with two columns merged).
def doc5(name='qt5-khai-sinh-o-gop', image=None):
    W = [700, 3600, 2300, 1300, 1700]
    rows = [
        [tc(h, w, True) for h, w in zip(['STT', 'Nội dung công việc', 'Bộ phận/người thực hiện', 'Thời gian', 'Kết quả'], W)],
        [tc('1', W[0]), tc('Tiếp nhận, kiểm tra hồ sơ, cấp giấy hẹn trả kết quả', W[1]), tc('Bộ phận Một cửa', W[2]), tc('01 giờ', W[3]), tc('Giấy tiếp nhận', W[4])],
        [tc('2', W[0]), tc('Thẩm định hồ sơ, đối chiếu Giấy chứng sinh và giấy tờ của cha, mẹ', W[1]), tc('Công chức Tư pháp - Hộ tịch', W[2], vmerge='restart'), tc('02 giờ', W[3]), tc('Phiếu đề xuất', W[4])],
        [tc('3', W[0]), tc('Cập nhật Phần mềm đăng ký, quản lý hộ tịch điện tử dùng chung, in Giấy khai sinh', W[1]), tc('', W[2], vmerge='cont'), tc('01 giờ', W[3]), tc('Dự thảo Giấy khai sinh', W[4])],
        [tc('4', W[0]), tc('Trình ký', W[1]), tc('', W[2], vmerge='cont'), tc('0,5 giờ', W[3]), tc('Tờ trình', W[4])],
        [tc('5', W[0]), tc('Ký Giấy khai sinh', W[1]), tc('Chủ tịch UBND xã', W[2]), tc('02 giờ; Giấy khai sinh đã ký', W[3] + W[4], span=2)],
        [tc('6', W[0]), tc('Trả kết quả, thu phí cấp bản sao (nếu có)', W[1]), tc('Bộ phận Một cửa', W[2]), tc('01 giờ', W[3]), tc('Sổ theo dõi', W[4])],
    ]
    body = (('<w:p>' + image_run('rIdImg') + '</w:p>') if image else '') + motto('UBND TỈNH ĐỒNG LAI', 'UBND XÃ TÂN HẠNH') + p()
    body += p('QUY TRÌNH NỘI BỘ', True, True) + p('Thủ tục đăng ký khai sinh', True, True)
    body += p('Thời hạn giải quyết: Trong ngày làm việc (07 giờ 30 phút)') + p('Quy trình xử lý công việc:', True)
    body += table(W, rows) + p() + p('Ghi chú: Nhận hồ sơ sau 15 giờ thì trả kết quả trong ngày làm việc tiếp theo.')
    save(name, body, image=image)


# 6. Numbered list of plain paragraphs (Word automatic numbering).
def doc6():
    body = motto('UBND TỈNH ĐỒNG LAI', 'UBND XÃ PHÚ TRUNG') + p()
    body += p('QUY TRÌNH NỘI BỘ CẤP GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', True, True)
    body += p('Căn cứ Luật Hộ tịch năm 2014; Nghị định số 123/2015/NĐ-CP ngày 15/11/2015 của Chính phủ; Thông tư số 04/2020/TT-BTP ngày 28/5/2020 của Bộ Tư pháp.')
    body += p('Thời hạn giải quyết: 03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ.')
    body += p('Trình tự thực hiện như sau:', True)
    for t in [
        'Bộ phận Một cửa tiếp nhận hồ sơ, kiểm tra, viết phiếu hẹn và chuyển cho công chức tư pháp - hộ tịch trong thời gian 04 giờ làm việc.',
        'Công chức tư pháp - hộ tịch thẩm định hồ sơ, tra cứu dữ liệu hộ tịch, xác minh (nếu cần) trong 01 ngày làm việc.',
        'Công chức tư pháp - hộ tịch dự thảo Giấy xác nhận tình trạng hôn nhân và trình Lãnh đạo UBND xã, thời gian 04 giờ làm việc.',
        'Phó Chủ tịch UBND xã phụ trách ký Giấy xác nhận tình trạng hôn nhân: 04 giờ làm việc.',
        'Bộ phận Một cửa vào sổ theo dõi, trả kết quả cho công dân: 03 giờ làm việc.',
    ]:
        body += p(t, num=True)
    body += p('Lưu ý: Giấy xác nhận tình trạng hôn nhân có giá trị 06 tháng kể từ ngày cấp.')
    save('qt6-tthn-danh-sach', body, numbering=True)


# Form 2: two-column declaration (Bên nữ | Bên nam).
def form2():
    W = [3000, 3300, 3300]
    dots = '.' * 30
    rows = [[tc('Thông tin', W[0], True), tc('Bên nữ', W[1], True), tc('Bên nam', W[2], True)]]
    for label in ['Họ, chữ đệm, tên (*)', 'Ngày, tháng, năm sinh (*)', 'Dân tộc', 'Quốc tịch', 'Nơi cư trú (*)', 'Giấy tờ tùy thân (*)', 'Kết hôn lần thứ mấy']:
        cell = '......../......../............' if 'sinh' in label else dots
        rows.append([tc(label, W[0]), tc(cell, W[1]), tc(cell, W[2])])
    body = p('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', True, True) + p('Độc lập - Tự do - Hạnh phúc', True, True) + p()
    body += p('TỜ KHAI ĐĂNG KÝ KẾT HÔN', True, True) + p('Kính gửi: UBND phường Bến Nghĩa')
    body += table(W, rows) + p()
    body += p('Đề nghị cấp bản sao: ☐ Có  ☐ Không; số lượng: ........ bản')
    body += p('Chúng tôi cam đoan những lời khai trên đây là đúng sự thật, việc kết hôn của chúng tôi là tự nguyện, không vi phạm quy định của Luật Hôn nhân và gia đình.')
    body += table([4800, 4800], [[tc('Bên nữ', 4800, True), tc('Bên nam', 4800, True)], [tc('(Ký, ghi rõ họ, chữ đệm, tên)', 4800), tc('(Ký, ghi rõ họ, chữ đệm, tên)', 4800)]])
    body += p('Ghi chú: (*) là thông tin bắt buộc.')
    save('tk2-ket-hon-hai-cot', body)


# Zip entries carry the build time, so a full rebuild changes the bytes of the committed DOCX files.
# `--only edge-anh-nho` writes just the new edge file.
BUILDERS = {
    'qt5-khai-sinh-o-gop': doc5,
    'qt6-tthn-danh-sach': doc6,
    'tk2-ket-hon-hai-cot': form2,
    'edge-anh-nho': lambda: doc5('edge-anh-nho', image=noise_png(64, 64)),
}

args = sys.argv[1:]
if args == []:
    names = list(BUILDERS)
elif len(args) == 2 and args[0] == '--only' and args[1] in BUILDERS:
    names = [args[1]]
else:
    sys.exit('usage: build_reader_docx.py [--only <' + '|'.join(BUILDERS) + '>]')

os.makedirs(OUT, exist_ok=True)
for name in names:
    BUILDERS[name]()
    print('wrote', name + '.docx')
