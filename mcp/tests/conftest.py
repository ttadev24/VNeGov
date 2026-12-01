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
import time

import httpx2
import pytest
from joserfc import jwk, jwt

from config import Config

ISSUER = 'https://sso.example.test/realms/vnegov'
INTERNAL = 'http://keycloak:8080/realms/vnegov'
PUBLIC_URL = 'https://cong.example.test:8443/mcp'


@pytest.fixture
def anyio_backend():
    return 'asyncio'


class FakeClock:
    def __init__(self, at=1000.0):
        self.at = at

    def __call__(self):
        return self.at


@pytest.fixture
def clock():
    return FakeClock()


def make_config(**overrides):
    values = dict(
        public_url=PUBLIC_URL, issuer=ISSUER, internal_realm=INTERNAL, client_secret='test-secret',
        bff_url='http://app:8000', site_url='https://cong.example.test:8443',
    )
    values.update(overrides)
    return Config(**values)


@pytest.fixture
def config():
    return make_config()


class FakeKeycloak:
    """JWKS, introspection and client-credentials endpoints, counting each call."""

    def __init__(self):
        self.key = jwk.RSAKey.generate_key(2048, parameters={'kid': 'k1'})
        self.other_key = jwk.RSAKey.generate_key(2048, parameters={'kid': 'k2'})
        self.introspections = 0
        self.jwks_calls = 0
        self.token_calls = 0
        self.down = False
        # What introspection says about each token (by its value); missing means inactive.
        self.state = {}

    def token(self, *, aud=PUBLIC_URL, iss=ISSUER, exp_in=300, sub='u-1', username='ngoai.a', azp='mcp-claude',
              scope='openid mcp offline_access', roles=('mcp-khach', 'offline_access'), key=None, active=True, kid='k1', drop=()):
        now = int(time.time())
        claims = {'iss': iss, 'aud': aud, 'exp': now + exp_in, 'iat': now, 'sub': sub, 'azp': azp,
                  'preferred_username': username, 'scope': scope, 'realm_access': {'roles': list(roles)}}
        for name in drop:
            claims.pop(name)
        value = jwt.encode({'alg': 'RS256', 'kid': kid}, claims, key or self.key)
        self.state[value] = {**claims, 'active': active, 'client_id': azp, 'token_type': 'Bearer'}
        return value

    def handler(self, request):
        if self.down:
            raise httpx2.ConnectError('keycloak down', request=request)
        path = request.url.path
        if path.endswith('/protocol/openid-connect/certs'):
            self.jwks_calls += 1
            return httpx2.Response(200, json={'keys': [self.key.as_dict(private=False)]})
        if path.endswith('/token/introspect'):
            self.introspections += 1
            token = dict(httpx2.QueryParams(request.content.decode()))['token']
            return httpx2.Response(200, json=self.state.get(token, {'active': False}))
        if path.endswith('/protocol/openid-connect/token'):
            self.token_calls += 1
            return httpx2.Response(200, json={'access_token': f'svc-{self.token_calls}', 'expires_in': 300})
        return httpx2.Response(404)


@pytest.fixture
def keycloak():
    return FakeKeycloak()
