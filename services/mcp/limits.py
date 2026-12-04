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
import math
import time
from collections import deque

from fastmcp.exceptions import ToolError

WINDOW = 60


class RetryLater(ToolError):
    """A refusal that says when to try again, in the text the calling AI reads (MCP results carry no headers)."""

    def __init__(self, message, retry_after):
        super().__init__(f'{message} Thử lại sau {retry_after} giây (Retry-After: {retry_after}).')
        self.retry_after = retry_after


class RateLimited(RetryLater):
    status = 429


class SlidingWindow:
    """At most `limit` accepted calls per key in any 60 seconds; a refused call does not count."""

    def __init__(self, limit, clock=time.monotonic, window=WINDOW):
        self.limit = limit
        self.clock = clock
        self.window = window
        self._calls = {}

    def _recent(self, key, now):
        calls = self._calls.get(key)
        if calls is None:
            return deque()
        while calls and calls[0] <= now - self.window:
            calls.popleft()
        if not calls:
            del self._calls[key]
            return deque()
        return calls

    def wait(self, key):
        """Seconds until a call for `key` would be accepted; 0 when it would be now."""
        now = self.clock()
        calls = self._recent(key, now)
        if len(calls) < self.limit:
            return 0
        return max(1, math.ceil(calls[0] + self.window - now))

    def take(self, key):
        """Counts a call and returns 0, or returns the seconds to wait without counting it."""
        wait = self.wait(key)
        if wait:
            return wait
        self._calls.setdefault(key, deque()).append(self.clock())
        return 0


class AccountLimits:
    """Spec D11: limits per account (`sub`), not per address, since every MCP call reaches the BFF from one container."""

    def __init__(self, per_min, ask_per_min, write_per_min, clock=time.monotonic):
        self.calls = SlidingWindow(per_min, clock)
        self.asks = SlidingWindow(ask_per_min, clock)
        self.writes = SlidingWindow(write_per_min, clock)

    def check(self, key, kind):
        """`kind` is 'call' (read), 'ask' (the assistant) or 'write' (changes a draft); each also counts as a call."""
        key = key or 'anonymous'
        wait = self.calls.wait(key)
        if wait:
            raise RateLimited(f'Tài khoản đã dùng hết {self.calls.limit} lệnh gọi mỗi phút.', wait)
        if kind == 'ask':
            wait = self.asks.take(key)
            if wait:
                raise RateLimited(f'Tài khoản đã hỏi trợ lý {self.asks.limit} lần trong một phút.', wait)
        elif kind == 'write':
            wait = self.writes.take(key)
            if wait:
                raise RateLimited(f'Tài khoản đã sửa thủ tục {self.writes.limit} lần trong một phút.', wait)
        self.calls.take(key)
