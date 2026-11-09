#!/usr/bin/env python3
# ============================================================================
# VNeGov — Chính Quyền Số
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
"""Seeds a running stack with a realistic month of work: the four procedures published as packages, requests in every
state of the three-role flow (with clocks that are on time, nearly out and overdue), issued and revoked certificates,
and questions the assistant passed on. Only the standard library; it talks to the same API the browser uses.

    ./scripts/seed-demo.py            # stack of .env (ENV_FILE=.env.hcm for another)
    SEED_FORCE=1 ./scripts/seed-demo.py   # add to a stack that already has requests

The people and numbers are invented: no real citizen data goes into a demo.
"""
import json
import os
import random
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_env(path):
    out = {}
    if os.path.exists(path):
        for line in open(path, encoding='utf8'):
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                out[k] = v.strip().strip('"')
    return out


ENV = {**load_env(os.path.join(ROOT, os.environ.get('ENV_FILE', '.env'))), **os.environ}
APP = f"http://localhost:{ENV.get('APP_PORT', '8000')}"
KC = f"http://localhost:{ENV.get('KEYCLOAK_PORT', '8080')}/realms/vnegov/protocol/openid-connect/token"
GW = f"http://localhost:{ENV.get('GATEWAY_PORT', '9080')}"


class SeedError(Exception):
    pass


def http(method, url, body=None, headers=None, raw=None, timeout=180):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            payload, status = res.read(), res.status
    except urllib.error.HTTPError as err:
        payload, status = err.read(), err.code
    try:
        return status, (json.loads(payload) if payload else None)
    except ValueError:
        return status, payload.decode(errors='replace')


_tokens, _lock = {}, threading.Lock()


def token(user):
    with _lock:
        hit = _tokens.get(user)
        if hit and hit[1] > time.time():
            return hit[0]
    form = {'grant_type': 'password', 'client_id': 'vnegov-web', 'username': user, 'password': ENV['DEMO_USER_PASSWORD']}
    status, res = http('POST', KC, raw=urllib.parse.urlencode(form).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'})
    if status != 200:
        raise SeedError(f'đăng nhập {user} không được (HTTP {status}); kiểm tra DEMO_USER_PASSWORD trong .env')
    with _lock:
        _tokens[user] = (res['access_token'], time.time() + res['expires_in'] - 30)
    return res['access_token']


def api(user, method, path, body=None, expect=(200,)):
    headers = {'Authorization': f'Bearer {token(user)}', **({'Content-Type': 'application/json'} if body is not None else {})}
    status, res = http(method, f'{APP}/api{path}', body, headers)
    if expect and status not in expect:
        raise SeedError(f'{user} {method} {path}: HTTP {status} {str(res)[:200]}')
    return res


def bff_token():
    form = {'grant_type': 'client_credentials', 'client_id': 'vnegov-bff', 'client_secret': ENV['BFF_CLIENT_SECRET']}
    return http('POST', KC, raw=urllib.parse.urlencode(form).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'})[1]['access_token']


def set_deadline(pid, when):
    status, _ = http('PUT', f'{GW}/workflow/runtime/process-instances/{pid}/variables/deadlineAt',
                     {'name': 'deadlineAt', 'type': 'string', 'value': when.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')},
                     {'Authorization': f'Bearer {bff_token()}', 'Content-Type': 'application/json'})
    if status not in (200, 201):
        raise SeedError(f'không đặt được hạn của {pid} (HTTP {status})')


def wait_task(user, pid, key, timeout=330):
    end = time.time() + timeout
    while time.time() < end:
        for t in api(user, 'GET', '/tasks'):
            if t['processInstanceId'] == pid and t['taskDefinitionKey'] == key:
                return t['id']
        time.sleep(3)
    raise SeedError(f'hồ sơ {pid} không tới bước {key} sau {timeout} giây')


def flow_of(pid):
    status, var = http('GET', f'{GW}/workflow/runtime/process-instances/{pid}/variables/flow', headers={'Authorization': f'Bearer {bff_token()}'})
    if status != 200:
        raise SeedError(f'không đọc được luồng của {pid} (HTTP {status})')
    return json.loads(var['value'])


def decide(user, task, decision, comment=None, **extra):
    body = {'decision': decision, **({'comment': comment} if comment else {}), **extra}
    api(user, 'POST', f'/tasks/{task}', body)


# ---- people and places (invented) -----------------------------------------------------------------------------------
WARDS = {
    '26740': {'name': 'Phường Sài Gòn', 'staff': 'saigon', 'province': '079', 'places': ['Bệnh viện Từ Dũ', 'Bệnh viện Hùng Vương', 'Bệnh viện Nhân dân Gia Định', 'Trạm y tế Phường Sài Gòn']},
    '25747': {'name': 'Phường Phú Cường', 'staff': 'phucuong', 'province': '074', 'places': ['Bệnh viện Đa khoa Bình Dương', 'Trạm y tế Phường Phú Cường']},
}


def cccd(seed, born, female=False, province='079'):
    rnd = random.Random(seed)
    century = {19: 0, 20: 2}[born // 100]
    return f"{province}{century + (1 if female else 0)}{born % 100:02d}{rnd.randrange(10**6):06d}"


def single(name, birth, ident, purpose='Đăng ký kết hôn', detail=None):
    return {'holderName': name, 'holderBirthDate': birth, 'id_number': ident, 'purpose': purpose, **({'purpose_detail': detail} if detail else {})}


def marriage(bride, bb, groom, gb, p='079'):
    return {'bride_name': bride, 'bride_birth_date': bb, 'bride_id_number': cccd(bride, int(bb[:4]), True, p),
            'groom_name': groom, 'groom_birth_date': gb, 'groom_id_number': cccd(groom, int(gb[:4]), False, p)}


def birth(child, date, sex, place, mother, father, evidence='Giấy chứng sinh', file=None):
    return {'child_name': child, 'child_birth_date': date, 'child_sex': sex, 'birth_place': place, 'mother_name': mother, 'father_name': father,
            'birth_evidence': evidence, **({'birth_evidence_file': file} if file else {})}


def copies(doc, pages, count):
    return {'document_name': doc, 'page_count': pages, 'copy_count': count}


# ---- the cases: end = where the request stands when the seed stops, clock = ok | sap-het | qua-han ----------------------
SG, PC = '26740', '25747'
CASES = [
    # 1.004873 Giấy xác nhận tình trạng hôn nhân: the one procedure that issues a signed certificate
    ('1.004873', SG, 'dan.an', single('Nguyễn Thị Lan Anh', '1996-03-14', cccd('lananh', 1996, True)), 'done', None),
    ('1.004873', SG, 'dan.an', single('Trần Quốc Bảo', '1992-11-02', cccd('quocbao', 1992), 'Mục đích khác', 'Làm thủ tục nhận con nuôi'), 'done', None),
    ('1.004873', PC, 'dan.binh', single('Lê Hoàng Yến', '1998-07-21', cccd('hoangyen', 1998, True, '074'), detail='Đăng ký kết hôn tại phường nơi cư trú của chồng'), 'done', None),
    ('1.004873', SG, 'dan.binh', single('Phạm Minh Tuấn', '1990-01-30', cccd('minhtuan', 1990)), 'tra-ket-qua', None),
    ('1.004873', SG, 'dan.an', single('Võ Thị Hồng Nhung', '1994-09-09', cccd('hongnhung', 1994, True)), 'thu-hoi', None),
    ('1.004873', SG, 'dan.binh', single('Đặng Văn Khoa', '1995-05-18', cccd('vankhoa', 1995)), 'ky', 'sap-het'),
    ('1.004873', SG, 'dan.an', single('Bùi Thanh Hà', '1999-12-25', cccd('thanhha', 1999, True)), 'tham-dinh', 'qua-han'),
    ('1.004873', PC, 'dan.binh', single('Huỳnh Ngọc Mai', '1997-04-08', cccd('ngocmai', 1997, True, '074')), 'bo-sung', None),
    ('1.004873', SG, 'dan.an', single('Ngô Văn Long', '1991-08-16', cccd('vanlong', 1991)), 'tra-ve-roi-duyet', None),
    # 1.000894 Đăng ký kết hôn: has a verification branch
    ('1.000894', SG, 'dan.an', marriage('Nguyễn Phương Thảo', '1997-02-10', 'Trần Đức Minh', '1994-06-22'), 'done', None),
    ('1.000894', SG, 'dan.binh', marriage('Lý Thị Kim Ngân', '1995-10-05', 'Phan Quang Huy', '1993-03-19'), 'xac-minh', None),
    ('1.000894', SG, 'dan.an', marriage('Đỗ Ánh Tuyết', '1999-01-27', 'Vũ Hoàng Nam', '1996-12-03'), 'tiep-nhan', 'sap-het'),
    ('1.000894', PC, 'dan.binh', marriage('Châu Mỹ Linh', '1996-06-30', 'Dương Thanh Sơn', '1992-09-14', '074'), 'tham-dinh', None),
    ('1.000894', SG, 'dan.an', marriage('Trương Bảo Ngọc', '1998-08-12', 'Hồ Gia Bảo', '1995-04-27'), 'ky', None),
    ('1.000894', SG, 'dan.binh', marriage('Mai Thị Thu Hà', '2009-05-20', 'Lâm Văn Tài', '1990-02-11'), 'tu-choi', None),
    # 1.001193 Đăng ký khai sinh
    ('1.001193', SG, 'dan.an', birth('Nguyễn Gia Hân', '2026-10-03', 'Nữ', 'Bệnh viện Từ Dũ', 'Nguyễn Thị Lan Anh', 'Trần Quốc Bảo'), 'done', None),
    ('1.001193', SG, 'dan.binh', birth('Phạm Minh Khôi', '2026-10-19', 'Nam', 'Bệnh viện Hùng Vương', 'Lương Thị Mỹ Dung', 'Phạm Minh Tuấn', 'Giấy chứng sinh điện tử (đã có trên hệ thống)'), 'done', None),
    ('1.001193', SG, 'dan.an', birth('Võ Bảo An', '2026-11-01', 'Nam', 'Bệnh viện Nhân dân Gia Định', 'Võ Thị Hồng Nhung', 'Đoàn Văn Phúc', 'Giấy cam đoan về việc sinh'), 'tham-dinh', 'qua-han'),
    ('1.001193', PC, 'dan.binh', birth('Lê Thiên Ân', '2026-11-04', 'Nam', 'Bệnh viện Đa khoa Bình Dương', 'Lê Hoàng Yến', 'Nguyễn Thanh Phong'), 'bo-sung-xong', None),
    ('1.001193', SG, 'dan.an', birth('Đặng Khánh Linh', '2026-11-06', 'Nữ', 'Trạm y tế Phường Sài Gòn', 'Bùi Thị Cẩm Tú', 'Đặng Văn Khoa', 'Văn bản của người làm chứng'), 'tiep-nhan', None),
    ('1.001193', PC, 'dan.an', birth('Huỳnh Minh Anh', '2026-11-07', 'Nữ', 'Trạm y tế Phường Phú Cường', 'Huỳnh Ngọc Mai', 'Trần Văn Hiếu'), 'tiep-nhan', None),
    ('1.001193', SG, 'dan.binh', birth('Trần Bảo Châu', '2026-10-27', 'Nữ', 'Bệnh viện Từ Dũ', 'Hoàng Thị Lệ', 'Trần Quốc Việt'), 'ky', 'sap-het'),
    # 2.000815 Chứng thực bản sao từ bản chính
    ('2.000815', SG, 'dan.an', copies('Bằng tốt nghiệp đại học', 2, 3), 'done', None),
    ('2.000815', SG, 'dan.binh', copies('Học bạ trung học phổ thông', 6, 2), 'done', None),
    ('2.000815', PC, 'dan.binh', copies('Giấy phép lái xe hạng B2', 1, 2), 'done', None),
    ('2.000815', SG, 'dan.an', copies('Sổ hộ khẩu (bản cũ)', 4, 1), 'tham-dinh', None),
    ('2.000815', SG, 'dan.binh', copies('Hợp đồng thuê nhà', 8, 4), 'tiep-nhan', 'qua-han'),
    ('2.000815', PC, 'dan.an', copies('Giấy chứng nhận đăng ký xe máy', 1, 2), 'tra-ket-qua', None),
]

QUESTIONS = [
    ('Đăng ký khai sinh ở phường Sài Gòn cần những giấy tờ gì?', '26740'),
    ('Chứng thực bản sao từ bản chính mất bao lâu và lệ phí bao nhiêu?', '26740'),
    ('Con tôi sinh ở nước ngoài thì đăng ký khai sinh ở phường nào?', '25747'),
    ('Tôi muốn xin cấp lại giấy phép xây dựng nhà ở riêng lẻ thì nộp ở đâu?', '26740'),
    ('Thủ tục ly hôn thuận tình làm ở UBND phường được không?', '26740'),
]

MIN = timedelta(minutes=1)


def run_case(i, case):
    svc, ward, citizen, values, end, clock = case
    staff = {r: f"{r.replace('-', '')}.{WARDS[ward]['staff']}" for r in ('motcua', 'congchuc', 'lanhdao')}
    label = f"#{i + 1:02d} {svc} {WARDS[ward]['name']} -> {end}"
    filed = api(citizen, 'POST', '/requests', {'serviceCode': svc, 'wardCode': ward, 'values': values})
    pid = filed['processInstanceId']

    def stop():
        if clock:
            apply_clock(pid, clock)
        print(f'ok   {label}', flush=True)

    # Each procedure has its own steps (3 to 12): the case walks the flow the BFF stored on it. `end` names a stage:
    # tiep-nhan = the first step, tham-dinh = the first clerk step, ky = the signing step, tra-ket-qua = the hand-over.
    flow = flow_of(pid)
    steps = flow['buoc']
    sign = max(i for i, s in enumerate(steps) if s['vai'] == 'lanh-dao')
    clerk = next(i for i, s in enumerate(steps) if s['vai'] == 'cong-chuc')
    after = [s['ma'] for s in steps[sign + 1:]] or ['tra-ket-qua']  # toBpmn adds the hand-over when the flow ends with the signature
    who = lambda i: staff[steps[i]['vai'].replace('-', '')]
    task = lambda i: wait_task(who(i), pid, steps[i]['ma'])
    notes = {0: 'Hồ sơ đủ thành phần, tiếp nhận.', sign - 1: 'Hồ sơ đủ điều kiện, trình lãnh đạo ký.'}

    def forward(first, last):  # moves the case on from step `first` to step `last` and returns that task
        for i in range(first, last):
            decide(who(i), task(i), 'chuyen-tiep', notes.get(i))
        return task(last)
    if end == 'tiep-nhan':
        task(0)
        return stop()
    review = forward(0, clerk)
    if end == 'tham-dinh':
        return stop()
    if end in ('bo-sung', 'bo-sung-xong'):
        # Only a clerk step asks for a supplement; the one-stop desk receives and passes on.
        decide(who(clerk), review, 'tra-lai', 'Bản chụp giấy tờ chưa rõ nét, đề nghị nộp lại bản chụp đủ bốn góc.')
        if end == 'bo-sung':
            return stop()
        api(citizen, 'POST', f"/tasks/{wait_task(citizen, pid, 'supplement')}", {'values': values})
        task(clerk)
        return stop()
    if end == 'tu-choi':
        decide(who(clerk), review, 'tu-choi', 'Người đăng ký chưa đủ tuổi kết hôn theo Điều 8 Luật Hôn nhân và gia đình 2014.')
        return stop()
    if end == 'xac-minh':
        branch = next(i for i, s in enumerate(steps) if s['ma'] == (flow['xacMinh'].get('buoc') or steps[clerk]['ma']))
        decide(who(branch), forward(clerk, branch), 'xac-minh', 'Cần xác minh tình trạng hôn nhân của một bên tại nơi cư trú trước đây.')
        wait_task(staff['congchuc'], pid, 'xac-minh')
        return stop()
    signing = forward(clerk, sign)
    if end == 'ky':
        return stop()
    if end in ('tra-ve', 'tra-ve-roi-duyet'):
        decide(who(sign), signing, 'tra-ve', 'Đề nghị kiểm lại họ tên theo giấy tờ gốc trước khi ký.')
        again = task(sign - 1)
        if end == 'tra-ve':
            return stop()
        decide(who(sign - 1), again, 'chuyen-tiep', 'Đã đối chiếu họ tên theo giấy tờ gốc, trình ký lại.')
        signing = task(sign)
    decide(who(sign), signing, 'duyet')
    for k, ma in enumerate(after):
        handover = wait_task(staff['motcua'], pid, ma)
        if end == 'tra-ket-qua' and k == 0:
            return stop()
        decide(staff['motcua'], handover, 'da-tra')
    if end == 'thu-hoi':
        doc = next(d for d in api(citizen, 'GET', '/documents') if d['holder_name'] == values['holderName'])
        api(staff['lanhdao'], 'POST', f"/documents/{doc['id']}/revoke", {'reason': 'Người được xác nhận đã đăng ký kết hôn sau khi giấy được cấp.'})
    return stop()


def apply_clock(pid, clock):
    now = datetime.now(timezone.utc)
    set_deadline(pid, now - timedelta(days=4) if clock == 'qua-han' else now + 10 * MIN)


def publish_packages():
    listing = api('quantri', 'GET', '/packages')['packages']
    for p in (p for p in listing if p['layer'] == 'quoc-gia' and not p['held']):
        api('quantri', 'POST', '/packages/pull', {'ref': p['ref']})
        print(f"ok   lấy gói quốc gia {p['ref']}", flush=True)
    for code in ('1.000894', '1.001193', '1.004873', '2.000815'):
        res = api('quantri', 'POST', f'/designer/services/{code}/publish')
        print(f"ok   xuất bản {code} -> {res['ref']}", flush=True)


def upload_evidence():
    status, res = http('POST', f'{APP}/api/files', raw='Giấy chứng sinh (bản mô phỏng cho trình diễn).\n'.encode(),
                       headers={'Authorization': f"Bearer {token('dan.binh')}", 'Content-Type': 'text/plain', 'X-File-Name': 'giay-chung-sinh-mo-phong.txt'})
    return res['key'] if status == 200 else None


def ask_questions():
    for question, ward in QUESTIONS:
        status, _ = http('POST', f'{APP}/public/ask', {'question': question, 'wardCode': ward}, {'Content-Type': 'application/json'})
        print(f"{'ok  ' if status == 200 else 'skip'} câu hỏi: {question[:50]} (HTTP {status})", flush=True)
        time.sleep(8)  # the endpoint allows 10 questions a minute


def main():
    existing = sum(len(api(u, 'GET', '/requests')) for u in ('dan.an', 'dan.binh'))
    if existing and not ENV.get('SEED_FORCE'):
        print(f'Đã có {existing} hồ sơ: không seed thêm. Đặt SEED_FORCE=1 nếu vẫn muốn thêm.')
        return 0
    publish_packages()
    evidence = upload_evidence()
    cases = [(s, w, c, ({**v, 'birth_evidence_file': evidence} if evidence and 'birth_evidence' in v and v['birth_evidence'] == 'Giấy chứng sinh' else v), e, k)
             for s, w, c, v, e, k in CASES]
    failures = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [(i, pool.submit(run_case, i, case)) for i, case in enumerate(cases)]
        for i, future in futures:
            try:
                future.result()
            except Exception as err:  # keep going: one bad case must not stop the seed
                failures.append((i, err))
                print(f'FAIL #{i + 1:02d}: {err}', flush=True)
    ask_questions()
    by_status = {}
    for user in ('dan.an', 'dan.binh'):
        for r in api(user, 'GET', '/requests'):
            by_status[r['status']] = by_status.get(r['status'], 0) + 1
    print('Hồ sơ theo trạng thái:', json.dumps(by_status, ensure_ascii=False))
    print(f'Seed xong: {len(cases) - len(failures)}/{len(cases)} hồ sơ.')
    return 1 if failures else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except SeedError as err:
        print(f'FAIL {err}', file=sys.stderr)
        sys.exit(1)
