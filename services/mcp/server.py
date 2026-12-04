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
import logging
import sys
import time

import httpx2
import uvicorn
from fastmcp import FastMCP
from starlette.responses import JSONResponse

import config as config_module
import tools
from auth import AuthServerMetadata, build_auth
from bff import Bff
from events import EventLog
from limits import AccountLimits

INSTRUCTIONS = (
    'Máy chủ MCP của VNeGov – Trợ Lý Thủ Tục Số: tra phường/xã, thủ tục hành chính, điều luật và hỏi trợ lý '
    'có trích dẫn. Mỗi kết quả có trường "nguon" là địa chỉ công khai; hãy trích dẫn địa chỉ đó khi trả lời người dùng. '
    'Các công cụ cho cán bộ (xem_dieu_hanh, xem_hang_viec, xem_cho_duyet, xem_thu_tuc_day_du) chỉ đọc số liệu điều hành, '
    'không trả thông tin liên hệ của người dân. Việc sửa (soan_thu_tuc, gui_duyet_thu_tuc) chỉ tạo bản nháp thủ tục đã có, '
    'chưa có hiệu lực: bản nháp chờ Lãnh đạo Sở duyệt trên web.'
)


def create_server(config, http, clock=time.monotonic):
    bff = Bff(http, config, clock=clock)
    limits = AccountLimits(config.rate_per_min, config.ask_per_min, config.write_per_min, clock=clock)
    mcp = FastMCP('VNeGov', instructions=INSTRUCTIONS, auth=build_auth(config, http, clock=clock),
                  middleware=[EventLog(bff, limits, clock=clock)], mask_error_details=True)
    tools.register(mcp, bff, config.site_url)

    metadata = AuthServerMetadata(config, http, clock=clock)
    for path in metadata.paths:
        mcp.custom_route(path, methods=['GET'])(metadata.endpoint)

    @mcp.custom_route('/healthz', methods=['GET'])
    async def healthz(_request):
        return JSONResponse({'ok': True})

    return mcp


def create_app(config, http, clock=time.monotonic):
    # Stateless JSON: no session to keep between calls, so any replica answers and nothing is held per client.
    # The Host check (DNS rebinding) accepts only the public name and the in-network names.
    return create_server(config, http, clock=clock).http_app(
        path=config.mcp_path, json_response=True, stateless_http=True,
        host_origin_protection=True, allowed_hosts=config.allowed_hosts)


def main():
    logging.basicConfig(stream=sys.stdout, level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s %(message)s')
    # The HTTP client logs every URL at INFO, and a URL can hold a tool argument (a document id, a code).
    for name in ('httpx2', 'httpcore2'):
        logging.getLogger(name).setLevel(logging.WARNING)
    config = config_module.load()
    # trust_env=False: calls stay inside the network and never pick up a proxy from the environment.
    http = httpx2.AsyncClient(trust_env=False)
    uvicorn.run(create_app(config, http), host='0.0.0.0', port=config.port, proxy_headers=False, server_header=False,
                log_level='info')


if __name__ == '__main__':
    main()
