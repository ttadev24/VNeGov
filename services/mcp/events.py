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

from fastmcp.exceptions import NotFoundError, ValidationError
from fastmcp.server.middleware import Middleware

from auth import current_identity
from bff import EVENT_TIMEOUT
from tools import ASK, NAMES

log = logging.getLogger('vnegov.mcp.events')

# The tools that change a draft procedure; they have their own per-account limit.
WRITE_TOOLS = frozenset({'soan_thu_tuc', 'gui_duyet_thu_tuc'})


def status_of(exc):
    if exc is None:
        return 200
    status = getattr(exc, 'status', None)
    if isinstance(status, int):
        return status
    if isinstance(exc, NotFoundError):
        return 404
    if isinstance(exc, ValidationError):
        return 400
    return 500


def call_kind(tool):
    if tool == ASK:
        return 'ask'
    return 'write' if tool in WRITE_TOOLS else 'call'


def account_key(who):
    # A token without `sub` (a client lacking Keycloak's "basic" scope) still names its account by username;
    # the prefixes keep a sub and an equal username apart.
    if who.get('sub'):
        return f"sub:{who['sub']}"
    if who.get('username'):
        return f"user:{who['username']}"
    return None


class EventLog(Middleware):
    """
    Spec D14: one line per tool call, refused ones included, sent to the BFF after the answer ("fire and forget",
    2 seconds at most). The line has the C2 fields only: who, which tool, the outcome and the time, never the
    arguments or the answer. When the BFF is down the call still answers and the line goes to stdout.
    """

    def __init__(self, sink, limits, identity=current_identity, clock=time.monotonic, timeout=EVENT_TIMEOUT):
        self.sink = sink
        self.limits = limits
        self.identity = identity
        self.clock = clock
        self.timeout = timeout
        self._pending = set()

    async def on_call_tool(self, context, call_next):
        who = self.identity()
        name = context.message.name
        tool = name if name in NAMES else 'other'
        started = self.clock()
        failure = None
        try:
            self.limits.check(account_key(who), call_kind(tool))
            return await call_next(context)
        except Exception as exc:
            failure = exc
            raise
        finally:
            event = {
                'sub': who.get('sub'), 'username': who.get('username'), 'tool': tool,
                'ok': failure is None, 'status': status_of(failure),
                'ms': max(0, round((self.clock() - started) * 1000)), 'client': who.get('client'),
            }
            self._send({k: v for k, v in event.items() if v is not None})

    def _send(self, event):
        task = asyncio.create_task(self._deliver(event))
        self._pending.add(task)
        task.add_done_callback(self._pending.discard)

    async def _deliver(self, event):
        try:
            await asyncio.wait_for(self.sink.post_event(event), self.timeout)
        except Exception as exc:
            log.warning('MCP event not delivered (%s): %s', type(exc).__name__, event)

    async def drain(self):
        if self._pending:
            await asyncio.gather(*self._pending, return_exceptions=True)
