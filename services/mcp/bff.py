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
import asyncio
import logging
import time

import httpx2
from fastmcp.exceptions import ToolError

from config import CLIENT_ID
from limits import RateLimited, RetryLater, SlidingWindow

log = logging.getLogger('vnegov.mcp.bff')

CALL_TIMEOUT = 15
ASK_TIMEOUT = 70
EVENT_TIMEOUT = 2
TOKEN_MARGIN = 30
BUSY = 'Hệ thống đang bận.'
RETRY_AFTER = 5
MAX_REASONS = 10


class BffError(ToolError):
    status = 502


class NotFound(BffError):
    status = 404


class BadRequest(BffError):
    status = 400


class Busy(RetryLater):
    status = 503


class Refused(BffError):
    """The BFF refused a staff call (403 level, 409 conflict, 422 invalid) and said why in Vietnamese."""

    def __init__(self, message, status=403):
        super().__init__(message)
        self.status = status


def _retry_after(res):
    value = res.headers.get('retry-after', '')
    return int(value) if value.isdigit() and 1 <= int(value) <= 3600 else RETRY_AFTER


def _message(res):
    try:
        body = res.json()
    except ValueError:
        return None
    message = body.get('message') if isinstance(body, dict) else None
    return message if isinstance(message, str) and len(message) <= 300 else None


def _reasons(res):
    """The BFF's message with the reasons it lists in `errors`, joined by "; ", or whichever of the two it has."""
    try:
        body = res.json()
    except ValueError:
        return None
    if not isinstance(body, dict):
        return None
    message = body.get('message') if isinstance(body.get('message'), str) and len(body['message']) <= 300 else None
    errors = body.get('errors')
    listed = [e for e in errors if isinstance(e, str) and len(e) <= 300][:MAX_REASONS] if isinstance(errors, list) else []
    if message and listed:
        return f"{message}: {'; '.join(listed)}"
    return message or '; '.join(listed) or None


class Bff:
    """
    Calls to the BFF: public routes without a token, internal routes with a client-credentials token of vnegov-mcp.
    No client address is ever forwarded (spec D11). Every data call shares one budget per minute, below the BFF's
    per-address limit on most of /public/*, so the MCP says it is busy before the BFF would answer 429.
    """

    def __init__(self, http, config, clock=time.monotonic):
        self.http = http
        self.base = config.bff_url
        self.token_url = config.token_url
        self.secret = config.client_secret
        self.clock = clock
        self.budget = SlidingWindow(config.bff_per_min, clock)
        self._token = None
        self._token_until = 0
        self._lock = asyncio.Lock()

    async def service_token(self):
        async with self._lock:
            if self._token and self.clock() < self._token_until:
                return self._token
            try:
                res = await self.http.post(self.token_url, data={'grant_type': 'client_credentials'},
                                           auth=(CLIENT_ID, self.secret), timeout=CALL_TIMEOUT)
                res.raise_for_status()
                body = res.json()
                token, expires_in = body['access_token'], int(body['expires_in'])
            except (httpx2.HTTPError, ValueError, KeyError, TypeError) as exc:
                log.error('service token for %s failed: %s', CLIENT_ID, type(exc).__name__)
                raise BffError('Không lấy được quyền gọi VNeGov, vui lòng thử lại sau.') from exc
            self._token, self._token_until = token, self.clock() + max(0, expires_in - TOKEN_MARGIN)
            return token

    def _spend(self):
        wait = self.budget.take('bff')
        if wait:
            raise RateLimited(BUSY, wait)

    async def _send(self, method, path, timeout, **kwargs):
        try:
            res = await self.http.request(method, self.base + path, timeout=timeout, **kwargs)
        except httpx2.TimeoutException as exc:
            log.warning('BFF %s %s timed out', method, path.split('?')[0])
            raise Busy(BUSY, RETRY_AFTER) from exc
        except httpx2.HTTPError as exc:
            log.error('BFF %s %s failed: %s', method, path.split('?')[0], type(exc).__name__)
            raise BffError('Không kết nối được VNeGov, vui lòng thử lại sau.') from exc
        if res.status_code == 404:
            raise NotFound(_message(res) or 'Không tìm thấy.')
        if res.status_code == 400:
            raise BadRequest(_reasons(res) or 'Yêu cầu không hợp lệ.')
        if res.status_code in (403, 409, 422):
            raise Refused(_reasons(res) or 'VNeGov từ chối yêu cầu này.', res.status_code)
        if res.status_code in (429, 503):
            raise Busy(BUSY, _retry_after(res))
        if res.status_code != 200:
            log.error('BFF %s %s answered HTTP %d', method, path.split('?')[0], res.status_code)
            raise BffError('VNeGov trả lỗi, vui lòng thử lại sau.')
        try:
            return res.json()
        except ValueError as exc:
            raise BffError('VNeGov trả dữ liệu không đọc được.') from exc

    async def get(self, path, params=None, accept='application/json'):
        self._spend()
        return await self._send('GET', path, CALL_TIMEOUT, params=params, headers={'Accept': accept})

    async def ask(self, body):
        self._spend()
        token = await self.service_token()
        return await self._send('POST', '/internal/mcp/ask', ASK_TIMEOUT, json=body,
                                headers={'Authorization': f'Bearer {token}', 'Accept': 'application/json'})

    async def internal(self, method, path, params=None, json=None):
        self._spend()
        token = await self.service_token()
        return await self._send(method, path, CALL_TIMEOUT, params=params, json=json,
                                headers={'Authorization': f'Bearer {token}', 'Accept': 'application/json'})

    async def post_event(self, event):
        token = await self.service_token()
        res = await self.http.post(self.base + '/internal/mcp/events', json=event, timeout=EVENT_TIMEOUT,
                                   headers={'Authorization': f'Bearer {token}'})
        if res.status_code != 204:
            raise BffError(f'event log answered HTTP {res.status_code}')
