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
from fastmcp import FastMCP

import auth

pytestmark = pytest.mark.anyio

INIT = {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list', 'params': {}}


def setup(config, keycloak, clock):
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(keycloak.handler))
    provider = auth.build_auth(config, http, clock=clock)
    app = FastMCP('test', auth=provider).http_app(path='/mcp', stateless_http=True, json_response=True)
    return provider, app


async def call(app, token):
    async with httpx2.AsyncClient(transport=httpx2.ASGITransport(app=app), base_url='http://localhost') as client:
        return await client.post('/mcp', json=INIT, headers={
            'Authorization': f'Bearer {token}', 'Accept': 'application/json, text/event-stream'})


async def test_rejects_token_without_role_with_403(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    never_had = keycloak.token(roles=('offline_access',))
    res = await call(app, never_had)
    assert res.status_code == 403
    assert res.json()['error'] == 'insufficient_scope'
    assert 'resource_metadata=' in res.headers['www-authenticate']

    # Revoked: the signed token still lists the role, introspection no longer does.
    revoked = keycloak.token()
    keycloak.state[revoked]['realm_access'] = {'roles': ['offline_access']}
    assert (await call(app, revoked)).status_code == 403


async def test_token_without_mcp_scope_is_403(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    res = await call(app, keycloak.token(scope='openid profile'))
    assert res.status_code == 403


async def test_rejects_wrong_audience(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    for aud in ('vnegov-web', ['vnegov-web', 'account'], 'https://cong.example.test:8443/mcp/'):
        res = await call(app, keycloak.token(aud=aud))
        assert res.status_code == 401
    assert keycloak.introspections == 0


async def test_rejects_expired_and_bad_signature_without_calling_introspection(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    tokens = [
        keycloak.token(exp_in=-60),
        keycloak.token(key=keycloak.other_key),
        keycloak.token(iss='http://keycloak:8080/realms/khac'),
        'not-a-jwt',
        'aaa.bbb.ccc',
    ]
    for _ in range(20):
        for token in tokens:
            res = await call(app, token)
            assert res.status_code == 401
            assert 'resource_metadata=' in res.headers['www-authenticate']
    assert keycloak.introspections == 0


async def test_introspection_positive_result_cached_for_ttl_then_refetched(config, keycloak, clock):
    provider, _ = setup(config, keycloak, clock)
    token = keycloak.token()
    assert (await provider.verify_token(token)) is not None
    assert (await provider.verify_token(token)) is not None
    assert keycloak.introspections == 1
    clock.at += 4.9
    await provider.verify_token(token)
    assert keycloak.introspections == 1
    clock.at += 0.2
    await provider.verify_token(token)
    assert keycloak.introspections == 2
    # The cache is keyed by a digest; the token itself is never kept there.
    keys = provider.token_verifier.cache.keys()
    assert keys and all(len(k) == 64 and k != token for k in keys)


async def test_role_removed_after_cache_expiry_is_refused(config, keycloak, clock):
    provider, app = setup(config, keycloak, clock)
    token = keycloak.token()
    assert 'mcp' in (await provider.verify_token(token)).scopes
    keycloak.state[token]['realm_access'] = {'roles': ['offline_access']}
    clock.at += 5.1
    assert 'mcp' not in (await provider.verify_token(token)).scopes
    assert (await call(app, token)).status_code == 403


async def test_inactive_token_is_401(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    token = keycloak.token(active=False)
    res = await call(app, token)
    assert res.status_code == 401
    assert res.json()['error'] == 'invalid_token'
    # A "no" is remembered briefly, so a signed but logged-out token repeated in a loop costs Keycloak little.
    for _ in range(10):
        assert (await call(app, token)).status_code == 401
    assert keycloak.introspections == 1
    clock.at += 2.1
    await call(app, token)
    assert keycloak.introspections == 2


async def test_unknown_key_ids_do_not_refetch_jwks_for_every_token(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    for i in range(20):
        res = await call(app, keycloak.token(kid=f'zzz-{i}', key=keycloak.other_key))
        assert res.status_code == 401
    assert keycloak.jwks_calls <= 1
    assert keycloak.introspections == 0
    # The genuine key still works afterwards.
    assert (await setup(config, keycloak, clock)[0].verify_token(keycloak.token())) is not None


@pytest.mark.parametrize('broken', [
    {'realm_access': ['mcp-khach']},
    {'realm_access': {'roles': 'mcp-khach'}},
    {'scope': ['mcp']},
    {'active': 'true'},
])
async def test_malformed_introspection_answer_is_401(config, keycloak, clock, broken):
    _, app = setup(config, keycloak, clock)
    token = keycloak.token()
    keycloak.state[token].update(broken)
    res = await call(app, token)
    assert res.status_code == 401


async def test_token_without_any_account_name_is_401(config, keycloak, clock):
    _, app = setup(config, keycloak, clock)
    assert (await call(app, keycloak.token(drop=('sub', 'preferred_username')))).status_code == 401
    # Either name alone is enough to tell accounts apart.
    provider, _ = setup(config, keycloak, clock)
    assert (await provider.verify_token(keycloak.token(drop=('sub',)))) is not None


async def test_keycloak_down_closes_the_door(config, keycloak, clock):
    provider, app = setup(config, keycloak, clock)
    token = keycloak.token()
    assert (await provider.verify_token(token)) is not None
    clock.at += 6
    keycloak.down = True
    with pytest.raises(auth.AuthUnavailable):
        await provider.verify_token(token)
    res = await call(app, token)
    assert res.status_code == 503
    assert res.headers['retry-after']

    # An error answer from Keycloak is not a "no" either: the door stays shut with 503.
    keycloak.down = False
    failing = httpx2.AsyncClient(transport=httpx2.MockTransport(
        lambda r: httpx2.Response(500) if r.url.path.endswith('/introspect') else keycloak.handler(r)))
    provider = auth.build_auth(config, failing, clock=clock)
    with pytest.raises(auth.AuthUnavailable):
        await provider.verify_token(keycloak.token())


async def test_identity_carries_only_sub_username_client_and_write_level(config, keycloak, clock):
    provider, _ = setup(config, keycloak, clock)
    access = await provider.verify_token(keycloak.token(sub='u-9', username='ngoai.b', azp='mcp-claude'))
    assert auth.identity_of(access) == {'sub': 'u-9', 'username': 'ngoai.b', 'client': 'mcp-claude', 'can_write': False}
    assert set(access.claims) == {'sub', 'preferred_username', 'azp', 'mcp_write'}


async def test_identity_can_write_with_edit_role(config, keycloak, clock):
    provider, _ = setup(config, keycloak, clock)
    access = await provider.verify_token(keycloak.token(roles=('mcp-khach', 'mcp-sua-thu-tuc')))
    assert auth.identity_of(access)['can_write'] is True


async def test_identity_read_only_without_edit_role(config, keycloak, clock):
    provider, _ = setup(config, keycloak, clock)
    access = await provider.verify_token(keycloak.token(roles=('mcp-khach',)))
    assert auth.identity_of(access)['can_write'] is False


async def test_edit_role_alone_keeps_no_mcp_scope(config, keycloak, clock):
    provider, app = setup(config, keycloak, clock)
    token = keycloak.token(roles=('mcp-sua-thu-tuc',))
    assert 'mcp' not in (await provider.verify_token(token)).scopes
    assert (await call(app, token)).status_code == 403


async def test_edit_role_revoked_after_cache_expiry_drops_write(config, keycloak, clock):
    provider, _ = setup(config, keycloak, clock)
    token = keycloak.token(roles=('mcp-khach', 'mcp-sua-thu-tuc'))
    assert auth.identity_of(await provider.verify_token(token))['can_write'] is True
    keycloak.state[token]['realm_access'] = {'roles': ['mcp-khach']}
    clock.at += 5.1
    assert auth.identity_of(await provider.verify_token(token))['can_write'] is False
