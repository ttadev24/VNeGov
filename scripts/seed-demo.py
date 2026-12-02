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
"""Seeds a running stack with illustrative data for the new flow: 12 questions walked to every state by the two
department accounts, 6 knowledge items that went through draft and four-eyes approval, one rule-set draft waiting for
approval, overdue questions and 30 days of usage counts. Only the standard library; it talks to the same API the
browser uses, and to the database only through scripts/seed-demo.sql (usage_events has no write API).

    ./scripts/seed-demo.py                    # stack of .env (ENV_FILE=... for another)
    SEED_FORCE=1 ./scripts/seed-demo.py       # add to a stack that already has questions or knowledge

Every question text starts with "[Minh hoạ]". Answers are quotes taken word for word from app/data/laws and
app/data/services, read at run time, so no legal text and no figure is written here. No asker name or contact is stored.
The two items that cite Luật Hộ tịch 2014 only show the "gần có hiệu lực" flag on the dashboard while that law ends
within 120 days, and an approval needs the cited law in force: run the seed before 2027-02-28.

The citizen endpoint allows 5 questions a minute per address, so the script waits SEED_ASK_GAP seconds (default 13)
between questions and, on HTTP 429, waits and tries again.
"""
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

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


ENV_FILE = os.environ.get('ENV_FILE', '.env')
ENV = {**load_env(os.path.join(ROOT, ENV_FILE)), **os.environ}
APP = f"http://localhost:{ENV.get('APP_PORT', '8000')}"
KC = f"http://localhost:{ENV.get('KEYCLOAK_PORT', '8080')}/realms/vnegov/protocol/openid-connect/token"
ASK_GAP = float(ENV.get('SEED_ASK_GAP', '13'))
SPECIALIST, LEADER = 'chuyenvien.an', 'lanhdao.so'
LABEL = '[Minh hoạ] '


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


_tokens = {}


def token(user):
    hit = _tokens.get(user)
    if hit and hit[1] > time.time():
        return hit[0]
    form = {'grant_type': 'password', 'client_id': 'vnegov-web', 'username': user, 'password': ENV.get('DEMO_USER_PASSWORD', '')}
    status, res = http('POST', KC, raw=urllib.parse.urlencode(form).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'})
    if status != 200:
        raise SeedError(f'đăng nhập {user} không được (HTTP {status}); kiểm tra DEMO_USER_PASSWORD trong .env')
    _tokens[user] = (res['access_token'], time.time() + res['expires_in'] - 30)
    return res['access_token']


def api(user, method, path, body=None, expect=(200,)):
    headers = {'Authorization': f'Bearer {token(user)}', **({'Content-Type': 'application/json'} if body is not None else {})}
    status, res = http(method, f'{APP}/api{path}', body, headers)
    if expect and status not in expect:
        raise SeedError(f'{user} {method} {path}: HTTP {status} {str(res)[:300]}')
    return res


# ---- the text of answers: word-for-word quotes from the data files -------------------------------------------------------
def load_json(*parts):
    with open(os.path.join(ROOT, 'app', 'data', *parts), encoding='utf8') as f:
        return json.load(f)


def law_line(slug, number, line):
    """One line (a clause) of an article, exactly as the law file holds it, with the id that cites the article."""
    article = next(a for a in load_json('laws', f'{slug}.json')['articles'] if a['number'] == number)
    return article['text'].split('\n')[line].strip(), f'article:{slug}/dieu-{number}'


def service_fee(code):
    """The sentence the retrieval chunk of a procedure holds for its fee (app/server/rag.js serviceText)."""
    return f"Lệ phí: {load_json('services', f'{code}.jsonld')['offers']['description']}", f'service:{code}'


def service_time(code):
    s = load_json('services', f'{code}.jsonld')
    return f"Thời hạn giải quyết: {s.get('x:processingTimeNote') or s['processingTime']}", f'service:{code}'


def answer(*parts):
    """(text, citations) from the (line, id) pairs, one id once."""
    return '\n'.join(p[0] for p in parts), list(dict.fromkeys(p[1] for p in parts))


# Each item: the citizen's question, the procedure and ward it is about, the title and the (text, citation ids) of the answer.
HT, HN, ND123 = 'luat-ho-tich-2014', 'luat-hon-nhan-gia-dinh-2014', 'nd-123-2015'
ITEMS = [
    # The first two cite Luật Hộ tịch 2014, which ends on 2027-02-28: the dashboard flags them.
    dict(question='Đăng ký kết hôn nộp ở đâu và nộp những gì?', service='1.000894', ward='26740',
         title='Nơi đăng ký kết hôn và cách nộp tờ khai', parts=[law_line(HT, 17, 0), law_line(HT, 18, 0)]),
    dict(question='Đăng ký khai sinh cho con ở đâu?', service='1.001193', ward='26740',
         title='Nơi đăng ký khai sinh', parts=[law_line(HT, 13, 0), law_line(HT, 16, 0)]),
    dict(question='Bao nhiêu tuổi thì được đăng ký kết hôn?', service='1.000894', ward='26740',
         title='Điều kiện về độ tuổi kết hôn', first=[law_line(HN, 8, 0)], parts=[law_line(HN, 8, 0), law_line(HN, 8, 1)],
         returned='Câu trả lời còn thiếu điều kiện về độ tuổi ở điểm a; đề nghị bổ sung rồi trình lại.'),
    dict(question='Giấy xác nhận tình trạng hôn nhân dùng được trong bao lâu?', service='1.004873', ward='26740',
         title='Giá trị sử dụng của Giấy xác nhận tình trạng hôn nhân', parts=[law_line(ND123, 23, 0)]),
    dict(question='Lệ phí và thời hạn cấp Giấy xác nhận tình trạng hôn nhân là bao nhiêu?', service='1.004873', ward='25747',
         title='Lệ phí và thời hạn cấp Giấy xác nhận tình trạng hôn nhân', parts=[service_fee('1.004873'), service_time('1.004873')]),
    dict(question='Chứng thực bản sao từ bản chính tính lệ phí thế nào?', service='2.000815', ward='25747',
         title='Lệ phí chứng thực bản sao từ bản chính', parts=[service_fee('2.000815')]),
]
# A question answered by attaching a knowledge item (the third one), a pair merged, and the ones still open.
Q_ATTACH = dict(question='Con tôi mười chín tuổi thì kết hôn được chưa?', service='1.000894', ward='26740', item=2)
Q_MERGED = dict(question='Khai tử thì nộp hồ sơ ở đâu?', service=None, ward='26740')
Q_DRAFTING = dict(question='Đăng ký khai tử cần những giấy tờ gì?', service=None, ward='26740')
Q_WAITING = dict(question='Tôi cần xin cấp lại bản sao Giấy khai sinh thì làm thế nào?', service='1.001193', ward='25747',
                 ask='Bạn đã đăng ký khai sinh ở phường hay xã nào trước đây? Sở cần biết để hướng dẫn đúng nơi cấp bản sao.',
                 options=['Phường, xã trong Thành phố', 'Tỉnh, thành khác'])
Q_PENDING = dict(question='Miễn lệ phí đăng ký hộ tịch áp dụng cho những ai?', service=None, ward='26740',
                 title='Đối tượng được miễn lệ phí đăng ký hộ tịch', parts=[law_line(HT, 11, 0), law_line(HT, 11, 1), law_line(HT, 11, 2)])
Q_NEW = dict(question='Mất Giấy chứng nhận kết hôn thì xin cấp lại thế nào?', service=None, ward='26740')


def citizen_ask(q):
    context = {k: v for k, v in (('serviceCode', q['service']), ('wardCode', q['ward'])) if v}
    for attempt in range(6):
        status, res = http('POST', f'{APP}/public/questions', {'question': LABEL + q['question'], 'context': context}, {'Content-Type': 'application/json'})
        if status == 200:
            time.sleep(ASK_GAP)
            return res['code']
        if status != 429:
            raise SeedError(f"gửi câu hỏi \"{q['question'][:40]}\": HTTP {status} {str(res)[:200]}")
        print('wait giới hạn 5 câu mỗi phút, chờ 20 giây', flush=True)
        time.sleep(20)
    raise SeedError('cổng nhận câu hỏi vẫn từ chối sau 6 lần thử')


def draft_body(title, parts, service):
    text, ids = answer(*parts)
    return {'title': title, 'text': text, 'citations': [{'id': i} for i in ids], **({'serviceCode': service} if service else {})}


def save_checked(qid, body):
    res = api(SPECIALIST, 'PUT', f'/questions/{qid}/draft', body)
    failed = [name for name, ok in res['checks'].items() if not ok]
    if failed:
        raise SeedError(f"nháp \"{body['title']}\" không qua máy kiểm ({', '.join(failed)}): xem lại căn cứ hoặc ngày chạy seed")


def main():
    if not ENV.get('DEMO_USER_PASSWORD') or not ENV.get('APP_PORT', '8000'):
        raise SeedError('thiếu DEMO_USER_PASSWORD: chạy ./scripts/init-env.sh trước')
    existing = len(api(SPECIALIST, 'GET', '/questions')) + len(api(SPECIALIST, 'GET', '/knowledge'))
    if existing and not ENV.get('SEED_FORCE'):
        print(f'Đã có {existing} câu hỏi hoặc mục tri thức: không seed thêm. Đặt SEED_FORCE=1 nếu vẫn muốn thêm.')
        return 0

    # 1. Twelve questions from citizens, paced for the endpoint's limit.
    questions = [*ITEMS, Q_ATTACH, Q_MERGED, Q_DRAFTING, Q_WAITING, Q_PENDING, Q_NEW]
    codes = {}
    for n, q in enumerate(questions, 1):
        codes[id(q)] = citizen_ask(q)
        print(f"ok   câu hỏi {n:02d}/{len(questions)} {codes[id(q)]}", flush=True)
    queue = {r['code']: r['id'] for r in api(SPECIALIST, 'GET', '/questions')}
    qid = lambda q: queue[codes[id(q)]]

    # 2. Six answers through draft, check, submit and a second person's approval; one is returned once first.
    knowledge = []
    for item in ITEMS:
        q = qid(item)
        api(SPECIALIST, 'POST', f'/questions/{q}/classify', {'action': 'draft'})
        if item.get('returned'):
            save_checked(q, draft_body(item['title'], item['first'], item['service']))
            api(SPECIALIST, 'POST', f'/questions/{q}/submit')
            api(LEADER, 'POST', f'/questions/{q}/return', {'reason': item['returned']})
        save_checked(q, draft_body(item['title'], item['parts'], item['service']))
        api(SPECIALIST, 'POST', f'/questions/{q}/submit')
        knowledge.append(api(LEADER, 'POST', f'/questions/{q}/approve')['knowledgeId'])
        print(f"ok   đã duyệt {knowledge[-1]}: {item['title']}", flush=True)

    # 3. One question answered with an existing item, one merged into an open one, and the open states.
    api(SPECIALIST, 'POST', f'/questions/{qid(Q_ATTACH)}/classify', {'action': 'attach', 'knowledgeId': knowledge[Q_ATTACH['item']]})
    api(SPECIALIST, 'POST', f'/questions/{qid(Q_DRAFTING)}/classify', {'action': 'draft'})
    api(SPECIALIST, 'POST', f'/questions/{qid(Q_MERGED)}/classify', {'action': 'merge', 'into': qid(Q_DRAFTING)})
    q = qid(Q_WAITING)
    api(SPECIALIST, 'POST', f'/questions/{q}/classify', {'action': 'clarify'})
    api(SPECIALIST, 'POST', f'/questions/{q}/ask-citizen', {'text': Q_WAITING['ask'], 'options': Q_WAITING['options']})
    q = qid(Q_PENDING)
    api(SPECIALIST, 'POST', f'/questions/{q}/classify', {'action': 'draft'})
    save_checked(q, draft_body(Q_PENDING['title'], Q_PENDING['parts'], Q_PENDING['service']))
    api(SPECIALIST, 'POST', f'/questions/{q}/submit')
    print('ok   các câu hỏi gộp, đang soạn, đang chờ người dân trả lời ở chặng Làm rõ, chờ duyệt, mới', flush=True)

    # 4. One rule-set draft waiting for approval: the rule set in force, put forward again for the leader to decide.
    rules = load_json('rules', '1.004873.json')
    draft = api(SPECIALIST, 'POST', '/drafts', {'kind': 'quy-tac', 'ref': '1.004873', 'body': rules})
    api(SPECIALIST, 'POST', f"/drafts/{draft['id']}/submit")
    print('ok   bản thảo quy tắc 1.004873 chờ duyệt', flush=True)

    # 5. Overdue questions and 30 days of usage counts.
    overdue = ','.join([codes[id(Q_DRAFTING)], codes[id(Q_NEW)]])
    with open(os.path.join(ROOT, 'scripts', 'seed-demo.sql'), encoding='utf8') as sql:
        done = subprocess.run(
            ['docker', 'compose', '--env-file', ENV_FILE, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres',
             '-v', 'ON_ERROR_STOP=1', '-v', f'overdue={overdue}', '-q'],
            stdin=sql, cwd=ROOT, capture_output=True, text=True)
    if done.returncode:
        raise SeedError(f'seed-demo.sql không chạy được: {done.stderr.strip()[:300]}')
    print('ok   quá hạn và 30 ngày lượt dùng', flush=True)

    open_rows = api(SPECIALIST, 'GET', '/questions')
    by_status = {}
    for r in open_rows:
        by_status[r['status']] = by_status.get(r['status'], 0) + 1
    flagged = [i for i in api(SPECIALIST, 'GET', '/knowledge?status=gan-co')]
    print('Câu hỏi đang mở theo trạng thái:', json.dumps(by_status, ensure_ascii=False), '| quá hạn:', sum(1 for r in open_rows if r['overdue']))
    print(f'Mục tri thức: {len(knowledge)} mới duyệt, {len(flagged)} mang cờ gần có hiệu lực.')
    if len(flagged) < 2:
        raise SeedError('Bảng điều hành chưa có đủ 2 mục mang cờ: Luật Hộ tịch 2014 phải hết hiệu lực trong vòng 120 ngày')
    print('Seed xong. Dữ liệu minh hoạ, không có tên người hỏi.')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except SeedError as err:
        print(f'FAIL {err}', file=sys.stderr)
        sys.exit(1)
