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
import pytest

from limits import AccountLimits, RateLimited


def test_per_account_limit(clock):
    limits = AccountLimits(per_min=3, ask_per_min=2, write_per_min=6, clock=clock)
    for _ in range(3):
        limits.check('u-1', 'call')
    with pytest.raises(RateLimited):
        limits.check('u-1', 'call')
    # Another account has its own window.
    limits.check('u-2', 'call')
    # Sliding: the first call leaves the window 60 seconds after it was made, not at a minute boundary.
    clock.at += 59.9
    with pytest.raises(RateLimited):
        limits.check('u-1', 'call')
    clock.at += 0.2
    limits.check('u-1', 'call')


def test_ask_has_its_own_lower_limit(clock):
    limits = AccountLimits(per_min=30, ask_per_min=2, write_per_min=6, clock=clock)
    limits.check('u-1', 'ask')
    limits.check('u-1', 'ask')
    with pytest.raises(RateLimited, match='hỏi trợ lý'):
        limits.check('u-1', 'ask')
    # Other tools still run for that account.
    limits.check('u-1', 'call')
    # Asks count towards the account's overall limit too.
    small = AccountLimits(per_min=2, ask_per_min=6, write_per_min=6, clock=clock)
    small.check('u-3', 'ask')
    small.check('u-3', 'ask')
    with pytest.raises(RateLimited):
        small.check('u-3', 'call')


def test_write_limit(clock):
    limits = AccountLimits(30, 6, 2, clock=clock)
    limits.check('u-1', 'write')
    limits.check('u-1', 'write')
    with pytest.raises(RateLimited, match='Tài khoản đã sửa thủ tục 2 lần trong một phút.') as caught:
        limits.check('u-1', 'write')
    assert caught.value.status == 429
    # Reads and asks are not held back by the write limit.
    limits.check('u-1', 'call')
    limits.check('u-1', 'ask')
    # Writes count towards the overall limit too.
    small = AccountLimits(2, 6, 6, clock=clock)
    small.check('u-3', 'write')
    small.check('u-3', 'write')
    with pytest.raises(RateLimited, match='lệnh gọi mỗi phút'):
        small.check('u-3', 'call')
    # The write window is per account.
    limits.check('u-2', 'write')


def test_limit_error_carries_retry_after(clock):
    limits = AccountLimits(per_min=1, ask_per_min=1, write_per_min=6, clock=clock)
    limits.check('u-1', 'call')
    clock.at += 20.5
    with pytest.raises(RateLimited) as caught:
        limits.check('u-1', 'call')
    assert caught.value.retry_after == 40
    assert caught.value.status == 429
    assert 'Retry-After: 40' in str(caught.value)
    assert 'Thử lại sau 40 giây' in str(caught.value)
