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
import httpx2
import pytest

import config as config_module
import server
from tests.conftest import INTERNAL, ISSUER, PUBLIC_URL, make_config

pytestmark = pytest.mark.anyio

DISCOVERY = {
    'issuer': ISSUER,
    'authorization_endpoint': f'{ISSUER}/protocol/openid-connect/auth',
    # Keycloak with KC_HOSTNAME_BACKCHANNEL_DYNAMIC names back-channel endpoints by the host it was asked on.
    'token_endpoint': f'{INTERNAL}/protocol/openid-connect/token',
    'jwks_uri': f'{INTERNAL}/protocol/openid-connect/certs',
    'code_challenge_methods_supported': ['plain', 'S256'],
}


class Discovery:
    def __init__(self, keycloak):
        self.keycloak = keycloak
        self.calls = 0
        self.down = False
        self.doc = DISCOVERY

    def handler(self, request):
        if request.url.path.endswith('/.well-known/openid-configuration'):
            self.calls += 1
            if self.down:
                raise httpx2.ConnectError('down', request=request)
            return httpx2.Response(200, json=self.doc)
        return self.keycloak.handler(request)


@pytest.fixture
def discovery(keycloak):
    return Discovery(keycloak)


@pytest.fixture
def app(config, discovery, clock):
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(discovery.handler))
    return server.create_app(config, http, clock=clock)


async def get(app, path, host='cong.example.test:8443', method='GET', **kwargs):
    async with httpx2.AsyncClient(transport=httpx2.ASGITransport(app=app), base_url='http://localhost') as client:
        return await client.request(method, path, headers={'Host': host, **kwargs.pop('headers', {})}, **kwargs)


async def test_healthz_needs_no_token(app):
    res = await get(app, '/healthz')
    assert res.status_code == 200
    assert res.json() == {'ok': True}


async def test_mcp_without_token_is_401_with_resource_metadata(app):
    res = await get(app, '/mcp', method='POST', json={'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list'})
    assert res.status_code == 401
    assert ('resource_metadata="https://cong.example.test:8443/.well-known/oauth-protected-resource/mcp"'
            in res.headers['www-authenticate'])


async def test_protected_resource_metadata(app):
    res = await get(app, '/.well-known/oauth-protected-resource/mcp')
    assert res.status_code == 200
    doc = res.json()
    assert doc['resource'] == PUBLIC_URL
    assert doc['authorization_servers'] == [ISSUER]
    assert doc['scopes_supported'] == ['mcp']


async def test_authorization_server_metadata_is_a_public_copy(app, discovery, clock):
    for path in ('/.well-known/oauth-authorization-server/realms/vnegov', '/.well-known/openid-configuration/realms/vnegov'):
        res = await get(app, path)
        assert res.status_code == 200
        doc = res.json()
        assert doc['issuer'] == ISSUER
        assert doc['token_endpoint'] == f'{ISSUER}/protocol/openid-connect/token'
        assert doc['jwks_uri'] == f'{ISSUER}/protocol/openid-connect/certs'
    assert discovery.calls == 1

    # Read again after 10 minutes; a failed refresh keeps the copy it has.
    clock.at += 601
    discovery.down = True
    res = await get(app, '/.well-known/oauth-authorization-server/realms/vnegov')
    assert res.status_code == 200 and res.json()['issuer'] == ISSUER
    assert discovery.calls == 2
    discovery.down = False
    clock.at += 601
    discovery.doc = {**DISCOVERY, 'scopes_supported': ['openid', 'mcp']}
    res = await get(app, '/.well-known/oauth-authorization-server/realms/vnegov')
    assert res.json()['scopes_supported'] == ['openid', 'mcp']


async def test_authorization_server_metadata_unavailable_at_first_is_503(app, discovery):
    discovery.down = True
    res = await get(app, '/.well-known/openid-configuration/realms/vnegov')
    assert res.status_code == 503


async def test_metadata_follows_the_issuer_path(discovery, clock):
    issuer = 'https://sso.example.test/auth/realms/vnegov'
    discovery.doc = {**DISCOVERY, 'issuer': issuer}
    cfg = make_config(issuer=issuer)
    app = server.create_app(cfg, httpx2.AsyncClient(transport=httpx2.MockTransport(discovery.handler)), clock=clock)
    assert (await get(app, '/.well-known/oauth-authorization-server/auth/realms/vnegov')).status_code == 200


@pytest.mark.parametrize('host,allowed', [
    ('cong.example.test:8443', True), ('cong.example.test', True), ('mcp:3100', True), ('localhost:3100', True),
    ('evil.example', False), ('cong.example.test.evil.example', False),
])
async def test_only_known_hosts_reach_the_server(app, host, allowed):
    res = await get(app, '/healthz', host=host)
    assert (res.status_code == 200) is allowed
    if not allowed:
        assert res.status_code == 421


def test_config_reads_the_environment():
    cfg = config_module.load({
        'MCP_CLIENT_SECRET': 's', 'MCP_PUBLIC_URL': 'https://olp.example.test:8443/mcp',
        'OIDC_ISSUER': 'https://olp.example.test:8443/auth/realms/vnegov', 'MCP_RATE_PER_MIN': '10',
    })
    assert cfg.site_url == 'https://olp.example.test:8443'
    assert cfg.internal_realm == 'http://keycloak:8080/realms/vnegov'
    assert cfg.bff_url == 'http://app:8000'
    assert (cfg.rate_per_min, cfg.ask_per_min, cfg.bff_per_min, cfg.introspect_ttl) == (10, 6, 50, 5)
    assert cfg.issuer_path == '/auth/realms/vnegov'
    assert 'olp.example.test' in cfg.allowed_hosts and 'mcp' in cfg.allowed_hosts
    with pytest.raises(SystemExit):
        config_module.load({})
    with pytest.raises(SystemExit):
        config_module.load({'MCP_CLIENT_SECRET': 's', 'MCP_ASK_PER_MIN': '0'})
