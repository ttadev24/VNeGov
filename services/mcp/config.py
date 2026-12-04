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
import os
from dataclasses import dataclass
from urllib.parse import urlsplit

CLIENT_ID = 'vnegov-mcp'
ROLE = 'mcp-khach'
# The edit level on top of ROLE: lets the account use the tools that change a draft procedure.
WRITE_ROLE = 'mcp-sua-thu-tuc'
SCOPE = 'mcp'


@dataclass(frozen=True)
class Config:
    # The public address of /mcp: the audience tokens must carry, exactly this string.
    public_url: str
    # The issuer in the tokens (the public Keycloak realm URL).
    issuer: str
    # Where this container reaches the same realm inside the network (JWKS, introspection, client credentials).
    internal_realm: str
    client_secret: str
    bff_url: str
    # Base of the /id/... source addresses the tools return, so the calling AI cites public pages.
    site_url: str
    introspect_ttl: float = 5
    rate_per_min: int = 30
    ask_per_min: int = 6
    write_per_min: int = 6
    bff_per_min: int = 50
    port: int = 3100

    @property
    def mcp_path(self):
        return urlsplit(self.public_url).path or '/mcp'

    @property
    def base_url(self):
        parts = urlsplit(self.public_url)
        return f'{parts.scheme}://{parts.netloc}'

    @property
    def issuer_path(self):
        return urlsplit(self.issuer).path.rstrip('/')

    @property
    def allowed_hosts(self):
        # The public name (the gateway forwards the client's Host) and the in-network names; the port is not compared.
        return sorted({urlsplit(self.public_url).hostname, 'mcp', 'localhost', '127.0.0.1'})

    @property
    def jwks_url(self):
        return f'{self.internal_realm}/protocol/openid-connect/certs'

    @property
    def introspection_url(self):
        return f'{self.internal_realm}/protocol/openid-connect/token/introspect'

    @property
    def token_url(self):
        return f'{self.internal_realm}/protocol/openid-connect/token'

    @property
    def discovery_url(self):
        return f'{self.internal_realm}/.well-known/openid-configuration'


def _positive(env, name, default, kind=int):
    raw = env.get(name)
    if raw in (None, ''):
        return default
    try:
        value = kind(raw)
    except ValueError:
        raise SystemExit(f'{name} must be a positive number, got {raw!r}') from None
    if value <= 0:
        raise SystemExit(f'{name} must be a positive number, got {raw!r}')
    return value


def _url(env, name, default):
    value = (env.get(name) or default).rstrip('/')
    parts = urlsplit(value)
    if parts.scheme not in ('http', 'https') or not parts.hostname:
        raise SystemExit(f'{name} must be an http(s) URL, got {value!r}')
    return value


def load(env=os.environ):
    secret = env.get('MCP_CLIENT_SECRET')
    if not secret:
        raise SystemExit('MCP_CLIENT_SECRET is not set (run scripts/init-env.sh)')
    public_url = _url(env, 'MCP_PUBLIC_URL', 'http://localhost:3100/mcp')
    parts = urlsplit(public_url)
    return Config(
        public_url=public_url,
        issuer=_url(env, 'OIDC_ISSUER', 'http://localhost:8080/realms/vnegov'),
        internal_realm=_url(env, 'OIDC_INTERNAL_URL', 'http://keycloak:8080/realms/vnegov'),
        client_secret=secret,
        bff_url=_url(env, 'BFF_URL', 'http://app:8000'),
        site_url=_url(env, 'PUBLIC_URL', f'{parts.scheme}://{parts.netloc}'),
        introspect_ttl=_positive(env, 'MCP_INTROSPECT_TTL_SECONDS', 5, float),
        rate_per_min=_positive(env, 'MCP_RATE_PER_MIN', 30),
        ask_per_min=_positive(env, 'MCP_ASK_PER_MIN', 6),
        write_per_min=_positive(env, 'MCP_WRITE_PER_MIN', 6),
        bff_per_min=_positive(env, 'MCP_BFF_PER_MIN', 50),
        port=_positive(env, 'MCP_PORT', 3100),
    )
