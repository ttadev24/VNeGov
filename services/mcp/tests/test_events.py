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
import json
import logging
import time

import pytest
from fastmcp import Client, FastMCP
from fastmcp.exceptions import ToolError

from events import EventLog
from limits import AccountLimits
from tools import InvalidInput

pytestmark = pytest.mark.anyio

WHO = {'sub': 'u-1', 'username': 'ngoai.a', 'client': 'mcp-claude'}
C2 = {'sub', 'username', 'tool', 'ok', 'status', 'ms', 'client'}


class FakeSink:
    def __init__(self, delay=0, fail=False):
        self.events = []
        self.delay = delay
        self.fail = fail

    async def post_event(self, event):
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.fail:
            raise ConnectionError('bff down')
        self.events.append(event)


def server(sink, limits=None, timeout=2, identity=lambda: WHO):
    log = EventLog(sink, limits or AccountLimits(30, 6, 6), identity=identity, timeout=timeout)
    mcp = FastMCP('test', middleware=[log])

    @mcp.tool
    async def tim_thu_tuc(tu_khoa: str) -> dict:
        if tu_khoa == 'sai':
            raise InvalidInput('Từ khoá không hợp lệ')
        return {'ket_qua': [], 'nguon': 'x'}

    @mcp.tool
    async def soan_thu_tuc(ma: str) -> dict:
        return {'ok': True}

    @mcp.tool
    async def hoi_tro_ly(cau_hoi: str) -> dict:
        return {'tra_loi': 'Có.'}

    return mcp, log


async def test_event_has_only_the_c2_fields_and_no_content():
    sink = FakeSink()
    mcp, log = server(sink)
    async with Client(mcp) as client:
        await client.call_tool('tim_thu_tuc', {'tu_khoa': 'hồ sơ của Nguyễn Văn A'})
    await log.drain()
    [event] = sink.events
    assert set(event) == C2
    assert event['tool'] == 'tim_thu_tuc' and event['ok'] is True and event['status'] == 200
    assert event['username'] == 'ngoai.a' and event['client'] == 'mcp-claude' and event['sub'] == 'u-1'
    assert isinstance(event['ms'], int) and event['ms'] >= 0
    assert 'Nguyễn' not in json.dumps(event, ensure_ascii=False)


async def test_failed_and_unknown_calls_are_logged_too():
    sink = FakeSink()
    mcp, log = server(sink)
    async with Client(mcp) as client:
        with pytest.raises(ToolError):
            await client.call_tool('tim_thu_tuc', {'tu_khoa': 'sai'})
        with pytest.raises(ToolError):
            await client.call_tool('xoa_du_lieu', {})
    await log.drain()
    assert [(e['tool'], e['ok'], e['status']) for e in sink.events] == [('tim_thu_tuc', False, 400), ('other', False, 404)]


async def test_limited_call_is_logged_with_429():
    sink = FakeSink()
    mcp, log = server(sink, limits=AccountLimits(30, 1, 6))
    async with Client(mcp) as client:
        await client.call_tool('hoi_tro_ly', {'cau_hoi': 'a'})
        with pytest.raises(ToolError, match='Retry-After'):
            await client.call_tool('hoi_tro_ly', {'cau_hoi': 'b'})
    await log.drain()
    assert [(e['ok'], e['status']) for e in sink.events] == [(True, 200), (False, 429)]


async def test_event_log_counts_write_tools_as_write():
    sink = FakeSink()
    mcp, log = server(sink, limits=AccountLimits(30, 6, 1))
    async with Client(mcp) as client:
        await client.call_tool('soan_thu_tuc', {'ma': 'a'})
        with pytest.raises(ToolError, match='sửa thủ tục'):
            await client.call_tool('soan_thu_tuc', {'ma': 'b'})
        # A read tool is not held back by the write limit.
        await client.call_tool('tim_thu_tuc', {'tu_khoa': 'a'})
    await log.drain()
    assert [(e['tool'], e['status']) for e in sink.events] == [
        ('soan_thu_tuc', 200), ('soan_thu_tuc', 429), ('tim_thu_tuc', 200)]


async def test_tokens_without_sub_are_limited_per_username():
    # A Keycloak client without the "basic" scope issues tokens with no sub; accounts must still not share one window.
    sink = FakeSink()
    who = {'sub': None, 'username': 'ngoai.a', 'client': 'mcp-claude'}
    mcp, log = server(sink, limits=AccountLimits(30, 1, 6), identity=lambda: who)
    async with Client(mcp) as client:
        await client.call_tool('hoi_tro_ly', {'cau_hoi': 'a'})
        who = {**who, 'username': 'ngoai.b'}
        await client.call_tool('hoi_tro_ly', {'cau_hoi': 'b'})
    await log.drain()
    assert [e['status'] for e in sink.events] == [200, 200]


async def test_a_sub_never_shares_a_window_with_an_equal_username():
    sink = FakeSink()
    who = {'sub': 'ngoai.a', 'username': 'x', 'client': 'mcp-claude'}
    mcp, log = server(sink, limits=AccountLimits(30, 1, 6), identity=lambda: who)
    async with Client(mcp) as client:
        await client.call_tool('hoi_tro_ly', {'cau_hoi': 'a'})
        who = {'sub': None, 'username': 'ngoai.a', 'client': 'mcp-claude'}
        await client.call_tool('hoi_tro_ly', {'cau_hoi': 'b'})
    await log.drain()
    assert [e['status'] for e in sink.events] == [200, 200]


async def test_missing_identity_fields_are_left_out():
    sink = FakeSink()
    mcp, log = server(sink, identity=lambda: {'sub': None, 'username': None, 'client': None})
    async with Client(mcp) as client:
        await client.call_tool('tim_thu_tuc', {'tu_khoa': 'a'})
    await log.drain()
    assert set(sink.events[0]) == {'tool', 'ok', 'status', 'ms'}


@pytest.mark.parametrize('sink', [FakeSink(fail=True), FakeSink(delay=5)], ids=['bff-down', 'bff-slow'])
async def test_tool_answers_when_the_event_log_fails_or_is_slow(sink, caplog):
    mcp, log = server(sink, timeout=0.2)
    started = time.monotonic()
    with caplog.at_level(logging.WARNING, logger='vnegov.mcp.events'):
        async with Client(mcp) as client:
            result = await client.call_tool('tim_thu_tuc', {'tu_khoa': 'bí mật'})
        assert result.structured_content == {'ket_qua': [], 'nguon': 'x'}
        assert time.monotonic() - started < 1
        await log.drain()
    assert sink.events == []
    assert 'MCP event not delivered' in caplog.text
    assert 'bí mật' not in caplog.text
