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
import hashlib
import logging
import time

import httpx2
from fastmcp.server.auth import AccessToken, RemoteAuthProvider, TokenVerifier
from fastmcp.server.auth.providers.jwt import JWTVerifier
from fastmcp.server.dependencies import get_access_token
from mcp.server.auth.middleware.auth_context import AuthContextMiddleware
from mcp.server.auth.middleware.bearer_auth import BearerAuthBackend
from starlette.authentication import AuthenticationError
from starlette.middleware import Middleware
from starlette.middleware.authentication import AuthenticationMiddleware
from starlette.responses import JSONResponse

from config import CLIENT_ID, ROLE, SCOPE, WRITE_ROLE

log = logging.getLogger('vnegov.mcp.auth')

RETRY_AFTER = 5
# A "no" from Keycloak is remembered this long at most (never longer than a "yes").
NEGATIVE_TTL = 2
METADATA_TTL = 600
# Seconds any one request to Keycloak may take, introspection or metadata.
KEYCLOAK_TIMEOUT = 3


class AuthUnavailable(AuthenticationError):
    """Keycloak could not say whether the token is valid: the door stays shut (503), the client keeps its token."""


def _unavailable(_conn, exc):
    if not isinstance(exc, AuthUnavailable):
        return JSONResponse({'error': 'invalid_request', 'error_description': 'Yêu cầu xác thực không hợp lệ'}, status_code=400)
    return JSONResponse(
        {'error': 'temporarily_unavailable', 'error_description': 'Máy chủ xác thực tạm thời không trả lời, vui lòng thử lại sau'},
        status_code=503, headers={'Retry-After': str(RETRY_AFTER)})


class IntrospectionCache:
    """Introspection answers for a few seconds, keyed by the SHA-256 of the token; the token itself is never kept."""

    def __init__(self, ttl, clock, max_size=10_000):
        self.ttl = ttl
        self.clock = clock
        self.max_size = max_size
        self._entries = {}

    @staticmethod
    def key(token):
        return hashlib.sha256(token.encode()).hexdigest()

    def get(self, token):
        key = self.key(token)
        entry = self._entries.get(key)
        if entry is None:
            return None
        until, data = entry
        if self.clock() >= until:
            del self._entries[key]
            return None
        return data

    def put(self, token, data, ttl):
        now = self.clock()
        if len(self._entries) >= self.max_size:
            self._entries = {k: v for k, v in self._entries.items() if v[0] > now}
            if len(self._entries) >= self.max_size:
                self._entries.pop(next(iter(self._entries)))
        self._entries[self.key(token)] = (now + min(ttl, self.ttl), data)

    def keys(self):
        return list(self._entries)


class KeycloakVerifier(TokenVerifier):
    """
    Spec D4, in this order on every call: the local JWT check (JWKS signature, iss, aud, exp), so a forged or stale
    token never reaches Keycloak; then introspection, remembered for a few seconds when active; then the role and the
    scope, read from the introspection answer because that is where a revoked role disappears at once. The edit role
    only sets `mcp_write` in the claims; it never opens the door on its own.
    A token that is genuine but lacks the role keeps every scope except `mcp`, so FastMCP answers 403 insufficient_scope.
    """

    def __init__(self, *, jwt, introspection_url, client_secret, http, ttl, clock, timeout=KEYCLOAK_TIMEOUT):
        super().__init__(required_scopes=[SCOPE])
        self.jwt = jwt
        self.introspection_url = introspection_url
        self.client_secret = client_secret
        self.http = http
        self.timeout = timeout
        self.cache = IntrospectionCache(ttl, clock)

    async def _introspect(self, token):
        cached = self.cache.get(token)
        if cached is not None:
            return cached
        try:
            res = await self.http.post(
                self.introspection_url,
                data={'token': token, 'token_type_hint': 'access_token'},
                auth=(CLIENT_ID, self.client_secret),
                headers={'Accept': 'application/json'},
                timeout=self.timeout,
            )
        except httpx2.HTTPError as exc:
            log.error('introspection failed: %s', type(exc).__name__)
            raise AuthUnavailable('introspection unreachable') from exc
        if res.status_code != 200:
            log.error('introspection answered HTTP %d', res.status_code)
            raise AuthUnavailable('introspection error')
        try:
            data = res.json()
        except ValueError as exc:
            log.error('introspection answered a body that is not JSON')
            raise AuthUnavailable('introspection error') from exc
        if not isinstance(data, dict):
            raise AuthUnavailable('introspection error')
        reading = _read_introspection(data)
        if reading is None:
            # Keycloak answered, but not in a shape we can trust: refuse this token (401) and ask again next time.
            log.warning('token refused: malformed introspection answer')
            return {'active': False}
        self.cache.put(token, reading, self.cache.ttl if reading['active'] else NEGATIVE_TTL)
        return reading

    async def verify_token(self, token):
        local = await self.jwt.verify_token(token)
        if local is None:
            return None
        claims = local.claims or {}
        if not any(isinstance(claims.get(k), str) and claims[k] for k in ('sub', 'preferred_username')):
            # Limits and the event log are per account; a token that names no account cannot be told apart.
            log.info('token refused: neither sub nor preferred_username')
            return None
        data = await self._introspect(token)
        if not data['active']:
            log.info('token refused: inactive at Keycloak')
            return None
        scopes = data['scopes']
        if ROLE not in data['roles']:
            log.info('token refused: role %s missing', ROLE)
            scopes = [s for s in scopes if s != SCOPE]
        return AccessToken(
            token=token,
            client_id=str(claims.get('azp') or local.client_id),
            scopes=scopes,
            expires_at=local.expires_at,
            subject=claims.get('sub'),
            claims={**{k: claims[k] for k in ('sub', 'preferred_username', 'azp') if k in claims},
                    'mcp_write': WRITE_ROLE in data['roles']},
        )


def _strings(value):
    return isinstance(value, list) and all(isinstance(v, str) for v in value)


def _read_introspection(data):
    """The three things the verifier uses, or None when any of them has an unexpected type."""
    active = data.get('active', False)
    scope = data.get('scope', '')
    access = data.get('realm_access', {})
    roles = access.get('roles', []) if isinstance(access, dict) else None
    if not isinstance(active, bool) or not isinstance(scope, str) or not _strings(roles):
        return None
    return {'active': active, 'scopes': scope.split(), 'roles': roles}


class McpAuth(RemoteAuthProvider):
    """RemoteAuthProvider (PRM, 401 with resource_metadata) whose middleware answers 503 when Keycloak cannot be asked."""

    def get_middleware(self):
        return [
            Middleware(AuthenticationMiddleware, backend=BearerAuthBackend(self), on_error=_unavailable),
            Middleware(AuthContextMiddleware),
        ]


def build_auth(config, http, clock=time.monotonic):
    jwt = JWTVerifier(jwks_uri=config.jwks_url, issuer=config.issuer, audience=config.public_url, http_client=http)
    verifier = KeycloakVerifier(
        jwt=jwt, introspection_url=config.introspection_url, client_secret=config.client_secret,
        http=http, ttl=config.introspect_ttl, clock=clock)
    return McpAuth(
        token_verifier=verifier, authorization_servers=[config.issuer], base_url=config.base_url,
        scopes_supported=[SCOPE], resource_name='VNeGov MCP')


def identity_of(access):
    claims = (access.claims or {}) if access else {}
    return {'sub': claims.get('sub'), 'username': claims.get('preferred_username'), 'client': claims.get('azp'),
            'can_write': claims.get('mcp_write') is True}


def current_identity():
    return identity_of(get_access_token())


class AuthServerMetadata:
    """
    A copy of Keycloak's OIDC metadata for the RFC 8414 inserted paths (spec D6), read again every 10 minutes and kept
    when a refresh fails. Endpoints Keycloak names by the in-network host are rewritten to the public issuer.
    """

    def __init__(self, config, http, clock=time.monotonic, ttl=METADATA_TTL):
        self.config = config
        self.http = http
        self.clock = clock
        self.ttl = ttl
        self._doc = None
        self._at = None
        self._lock = asyncio.Lock()

    def _public(self, value):
        if isinstance(value, str) and value.startswith(self.config.internal_realm):
            return self.config.issuer + value[len(self.config.internal_realm):]
        if isinstance(value, list):
            return [self._public(v) for v in value]
        if isinstance(value, dict):
            return {k: self._public(v) for k, v in value.items()}
        return value

    def _fresh(self):
        return self._doc is not None and self.clock() - self._at < self.ttl

    async def read(self):
        if self._fresh():
            return self._doc
        async with self._lock:
            if self._fresh():
                return self._doc
            try:
                res = await self.http.get(self.config.discovery_url, timeout=KEYCLOAK_TIMEOUT)
                res.raise_for_status()
                doc = res.json()
                if not isinstance(doc, dict) or doc.get('issuer') != self.config.issuer:
                    raise ValueError('metadata issuer is not OIDC_ISSUER')
                self._doc = self._public(doc)
            except (httpx2.HTTPError, ValueError) as exc:
                if self._doc is None:
                    log.error('authorization server metadata unavailable: %s', exc)
                    return None
                log.warning('metadata refresh failed, serving the previous copy: %s', exc)
            self._at = self.clock()
            return self._doc

    @property
    def paths(self):
        suffix = self.config.issuer_path
        return [f'/.well-known/oauth-authorization-server{suffix}', f'/.well-known/openid-configuration{suffix}']

    async def endpoint(self, _request):
        doc = await self.read()
        if doc is None:
            return JSONResponse({'message': 'Máy chủ xác thực tạm thời không trả lời'}, status_code=503,
                                headers={'Retry-After': str(RETRY_AFTER)})
        return JSONResponse(doc, headers={'Cache-Control': 'public, max-age=300'})
