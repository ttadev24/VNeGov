#!/usr/bin/env python3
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
"""Builds app/data/qtnb/hcm-3424.json from the Word files of Quyết định 3424/QĐ-UBND (TP.HCM, 25/12/2025).

The decision approves 201 internal processes of the Sở Tư pháp. This keeps the ward-level ones (folder "B.", 53
processes) and the two shared by province and ward (folder "C."), with the table of steps of each.

    unrar x QmPvnDkEFU2ii8u-3424.rar unpacked/       # or: bsdtar -xf QmPvnDkEFU2ii8u-3424.rar -C unpacked/
    python3 scripts/build-qtnb.py unpacked --rar QmPvnDkEFU2ii8u-3424.rar --out app/data/qtnb/hcm-3424.json

Only the standard library. The .docx files are read as zip + XML and nothing in them is executed.
"""
import argparse
import hashlib
import json
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'

SOURCE = {
    'number': '3424/QĐ-UBND',
    'date': '2025-12-25',
    'issuer': 'Ủy ban nhân dân Thành phố Hồ Chí Minh',
    'url': 'https://vpub.hochiminhcity.gov.vn/portal/pages/2026-1-7/Quyet-dinh-so-3424-QD-UBND-ngay-25-12-2025-cua-UBNq8s6cee5qfza.aspx',
    'file': 'QmPvnDkEFU2ii8u-3424.rar',
    'sha256': 'b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc',
    'retrievedAt': '2026-11-10',
}
# Counts stated in Điều 1 of the decision; a different count in the folder means a wrong or changed package.
EXPECTED = {'B': 53, 'C': 2}
DEMO_CODES = ['2.000635', '1.001193', '1.000894', '1.004873', '2.000815']
FILE_RE = re.compile(r'^([BC])\. QT\s*(\d+)\.docx$')
CODE_RE = re.compile(r'Mã thủ tục:?\s*(\d\.\d{6})')
# Same grammar as parseTime in app/server/qtnb.js. A cell is a number only when it is one number and one unit,
# optionally followed by «làm việc» and a clause in brackets (the verification deadline), or the same inside
# «Giờ hành chính (...)». A range, an alternative, a compound time, a bound («không quá»), a fraction or a list is
# not guessed at.
PLAIN_RE = re.compile(r'([0-9]+(?:[.,][0-9]+)?)\s*(giờ|ngày)(?:\s+làm\s+việc)?(?:\s*\([^()\n]*\))?', re.IGNORECASE)
OFFICE_HOURS_RE = re.compile(r'giờ\s+hành\s+chính\s*\(\s*([^()\n]*?)\s*\)', re.IGNORECASE)
# Finds every value in a cell, to tell the reader that a second deadline was not added.
TIME_RE = re.compile(r'(?<![\d.,/+])(\d+(?:[.,]\d+)?)\s*(giờ|ngày)(?!\w)', re.IGNORECASE)
APPOINTMENT_RE = re.compile(r'giấy hẹn', re.IGNORECASE)
SKIP_RE = re.compile(r'tiếp bước\s*(\d+)', re.IGNORECASE)
COLUMNS = {
    'các bước thực hiện': 'no',
    'nội dung công việc': 'content',
    'trách nhiệm thực hiện': 'role',
    'thời gian xử lý': 'time',
    'ghi chú': 'remark',
}


def parse_time(text):
    """Hours and days of a time cell, or (None, None) when it is not one plain number and one unit."""
    text = unicodedata.normalize('NFC', text).strip()
    inner = OFFICE_HOURS_RE.fullmatch(text)
    m = PLAIN_RE.fullmatch(inner.group(1) if inner else text)
    if not m:
        return None, None
    value = float(m.group(1).replace(',', '.'))
    value = int(value) if value == int(value) else value
    return (value, None) if m.group(2).lower() == 'giờ' else (None, value)


def number(value):
    value = round(value, 6)
    return int(value) if value == int(value) else value


def para_text(p):
    out = []
    for e in p.iter():
        if e.tag == W + 't':
            out.append(e.text or '')
        elif e.tag == W + 'tab':
            out.append('\t')
        elif e.tag == W + 'br':
            out.append('\n')
    return ''.join(out)


def cell_text(tc):
    # Empty paragraphs are layout, not text; everything else is kept as typed.
    return '\n'.join(t for t in (para_text(p) for p in tc.findall(W + 'p')) if t.strip())


def read_document(path):
    """Top-level paragraphs and tables of a .docx; a table is a list of rows of (text, vmerge, span)."""
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read('word/document.xml'))
    items = []
    for node in root.find(W + 'body'):
        if node.tag == W + 'p':
            items.append(('p', para_text(node)))
        elif node.tag == W + 'tbl':
            rows = []
            for tr in node.findall(W + 'tr'):
                row = []
                for tc in tr.findall(W + 'tc'):
                    pr = tc.find(W + 'tcPr')
                    vm = span = None
                    if pr is not None:
                        v = pr.find(W + 'vMerge')
                        if v is not None:
                            vm = v.get(W + 'val', 'continue')
                        g = pr.find(W + 'gridSpan')
                        if g is not None:
                            span = int(g.get(W + 'val'))
                    row.append((cell_text(tc), vm, span or 1))
                rows.append(row)
            items.append(('t', rows))
    return items


def is_step_table(rows):
    return bool(rows) and rows[0] and rows[0][0][0].strip().lower() == 'các bước thực hiện'


def table_slots(rows, where):
    """Groups the rows of a step table into slots: one per step number, several rows when the cell is merged."""
    header = [COLUMNS.get(c[0].strip().lower()) for c in rows[0] for _ in range(c[2])]
    if None in header or set(header) < {'no', 'content', 'role', 'time'}:
        raise SystemExit(f'{where}: unknown table header {[c[0] for c in rows[0]]}')
    slots = []
    for r, row in enumerate(rows[1:], start=2):
        cells = []
        for text, vm, span in row:
            cells.extend([(text, vm)] * span)
        if len(cells) != len(header):
            raise SystemExit(f'{where}: row {r} has {len(cells)} cells, header has {len(header)}')
        rec = {h: c[0] for h, c in zip(header, cells)}
        rec.setdefault('remark', '')
        merged = [c[1] == 'continue' for c, h in zip(cells, header) if h in ('no', 'content')]
        if any(merged):
            if not all(merged) or not slots:
                raise SystemExit(f'{where}: row {r} merges only part of the step cells')
            slots[-1].append(rec)
        else:
            slots.append([rec])
    # A merged-away cell is empty in XML: it takes the text of the first row of its slot.
    for slot in slots:
        for rec in slot[1:]:
            rec['no'], rec['content'] = slot[0]['no'], slot[0]['content']
    return slots


def step(rec):
    hours, days = parse_time(rec['time'])
    return {
        'no': rec['no'], 'content': rec['content'], 'role': rec['role'], 'time': rec['time'],
        'hours': hours, 'days': days, 'remark': rec['remark'],
    }


def step_number(no):
    m = re.search(r'\d+', no)
    return int(m.group()) if m else None


def variant_names(variants, where):
    """Names of the alternatives of one step: what each responsible role says beyond the words they share."""
    words = [v['role'].split() for v in variants]
    prefix = 0
    while all(len(w) > prefix for w in words) and len({w[prefix] for w in words}) == 1:
        prefix += 1
    names = []
    for w in words:
        rest = w[prefix:]
        if rest and rest[0] == 'tại':
            rest = rest[1:]
        name = ' '.join(rest)
        names.append(name[:1].upper() + name[1:])
    if not all(names) or len(set(names)) != len(names):
        raise SystemExit(f'{where}: cannot tell the alternatives of {variants[0]["no"]} apart: {names}')
    return names


def totals(steps):
    """Sums the timed steps. A step 'Theo Giấy hẹn' is not part of the processing time, so it is left out."""
    notes = []
    timed = []
    unreadable = False
    for s in steps:
        if s['hours'] is None and s['days'] is None:
            if not s['time'].strip() or APPOINTMENT_RE.search(s['time']):
                notes.append(f'{s["no"]}: «{s["time"].strip()}», không tính vào tổng.')
            else:
                notes.append(f'{s["no"]}: không đọc được thời gian «{s["time"].strip()}».')
                unreadable = True
        else:
            timed.append(s)
            if not re.search(r'làm\s+việc', s['time'], re.IGNORECASE):
                notes.append(f'{s["no"]}: «{s["time"].strip()}» không ghi «làm việc»; vẫn cộng vào tổng.')
            if len(TIME_RE.findall(unicodedata.normalize('NFC', s['time']))) > 1:
                notes.append(f'{s["no"]}: ô thời gian còn nêu một thời hạn khác («{s["time"].strip()}»); tổng chỉ lấy giá trị đầu.')
    note = ' '.join(notes)
    if unreadable:
        return None, None, False, note
    in_hours = [s for s in timed if s['hours'] is not None]
    in_days = [s for s in timed if s['days'] is not None]
    if in_hours and in_days:
        extra = 'Các bước tính cả theo giờ lẫn theo ngày nên không cộng.'
        return None, None, False, f'{note} {extra}'.strip()
    if not timed:
        return None, None, False, note
    if in_hours:
        return number(sum(s['hours'] for s in in_hours)), None, True, note
    return None, number(sum(s['days'] for s in in_days)), True, note


def make_branch(name, steps):
    total_hours, total_days, computed, note = totals(steps)
    return {'name': name, 'steps': steps, 'totalHours': total_hours, 'totalDays': total_days, 'computed': computed, 'note': note}


def branches_of(blocks, where):
    """One branch per table; or, in a single table, one branch per alternative of a step with a merged cell."""
    out = []
    for heading, rows in blocks:
        slots = table_slots(rows, where)
        varied = [i for i, s in enumerate(slots) if len(s) > 1]
        if not varied:
            # The paragraph above each of several tables names the case ("a) Trường hợp 1: ...").
            name = re.sub(r'^\s*[a-zđ]\)\s*', '', heading).strip() if len(blocks) > 1 else None
            if len(blocks) > 1 and not name:
                raise SystemExit(f'{where}: a table of several has no heading')
            out.append(make_branch(name, [step(s[0]) for s in slots]))
            continue
        if len(blocks) > 1 or len(varied) > 1:
            raise SystemExit(f'{where}: several tables or several merged steps; the branches cannot be told apart')
        at = varied[0]
        names = variant_names(slots[at], where)
        for rec, name in zip(slots[at], names):
            skip = SKIP_RE.search(rec['remark'])
            last = int(skip.group(1)) if skip else None
            kept = []
            for i, s in enumerate(slots):
                if i == at:
                    kept.append(step(rec))
                elif last is not None and at < i and (step_number(s[0]['no']) or 0) < last:
                    continue
                else:
                    kept.append(step(s[0]))
            out.append(make_branch(name, kept))
    return out


def clean_item(first, rest):
    m = re.match(r'^\d\.\s*[^:]{0,40}:\s*(.*)$', first, re.DOTALL) or re.match(r'^\d\.\s*(.*)$', first, re.DOTALL)
    lines = [m.group(1).strip()] + [r.strip() for r in rest]
    return '\n'.join(line for line in lines if line)


def numbered_items(paragraphs):
    """Items '1.' to '6.' of the header of a process with their continuation lines, up to the step table."""
    items = {}
    current = 0
    for text in paragraphs:
        t = text.strip()
        m = re.match(r'^(\d)\.\s', t)
        if m and int(m.group(1)) == current + 1:
            current += 1
            items[current] = (t, [])
        elif t.startswith('II.'):
            break
        elif current and current < 7 and t:
            items[current][1].append(t)
    return {k: clean_item(*v) for k, v in items.items()}


def read_process(path, stt):
    items = read_document(path)
    paragraphs = []
    blocks = []
    last_text = ''
    seen_first_table = False
    for kind, value in items:
        if kind == 'p':
            if not seen_first_table:
                paragraphs.append(value)
            if value.strip():
                last_text = value
        elif is_step_table(value):
            seen_first_table = True
            blocks.append((last_text, value))
    where = f'{path.name}'
    if not blocks:
        raise SystemExit(f'{where}: no table of steps')
    title = []
    started = False
    for t in paragraphs:
        if re.match(r'^\s*QUY TR[ÌI]NH\s+\d+', t):
            started = True
        elif started and t.strip().startswith('(Ban hành'):
            break
        elif started and t.strip():
            title.append(t.strip())
    fields = numbered_items(paragraphs)
    code = CODE_RE.search(fields.get(1, ''))
    for need in (3, 4):
        if not fields.get(need):
            raise SystemExit(f'{where}: no item {need} (hình thức / thời gian thực hiện)')
    return {
        'stt': stt,
        'code': code.group(1) if code else None,
        'name': ' '.join(title),
        'form': fields[3],
        'deadline': fields[4],
        'fee': fields.get(5, ''),
        'file': f'{path.parent.name}/{path.name}',
        'branches': branches_of(blocks, where),
    }


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('folder', type=Path, help='folder the .rar was unpacked into')
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--rar', type=Path, help='the downloaded .rar: its sha256 is checked against the one recorded here')
    args = ap.parse_args()
    if args.rar and sha256(args.rar) != SOURCE['sha256']:
        sys.exit(f'{args.rar}: sha256 differs from {SOURCE["sha256"]}')
    files = {}
    for path in sorted(args.folder.rglob('*.docx')):
        m = FILE_RE.match(path.name)
        if m and path.parent.name.startswith(m.group(1) + '.'):
            files[(m.group(1), int(m.group(2)))] = path
    counts = {level: sum(1 for k in files if k[0] == level) for level in EXPECTED}
    print(f'cấp xã (B): {counts["B"]}, dùng chung tỉnh/xã (C): {counts["C"]}')
    if counts != EXPECTED:
        sys.exit(f'expected {EXPECTED} by Điều 1 of the decision, found {counts}')
    processes = [read_process(p, f'{lvl}.{n}') for (lvl, n), p in sorted(files.items())]
    codes = {p['code'] for p in processes}
    missing = [c for c in DEMO_CODES if c not in codes]
    if missing:
        sys.exit(f'missing demo codes: {missing}')
    no_code = [p['stt'] for p in processes if p['code'] is None]
    repeated = sorted({c for c in codes if c and sum(1 for p in processes if p['code'] == c) > 1})
    for c in repeated:
        print(f'cảnh báo: mã {c} xuất hiện ở {[p["stt"] for p in processes if p["code"] == c]} (đúng như trong tệp Word)', file=sys.stderr)
    if no_code:
        print(f'cảnh báo: không tìm thấy mã ở {no_code}; để null', file=sys.stderr)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    data = {'source': SOURCE, 'processes': processes}
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(processes)} quy trình -> {args.out}')


if __name__ == '__main__':
    main()
