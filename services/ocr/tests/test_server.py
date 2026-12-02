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
import base64
import io
import json
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path

import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import server  # noqa: E402
from engines import Engine  # noqa: E402


class FakeEngine(Engine):
    name = "fake"

    def __init__(self, lines):
        self.lines = lines
        self.seen = []

    def read(self, image):
        self.seen.append(image.size)
        return list(self.lines)


def minimal_pdf(lines):
    """A one-page PDF whose text layer holds one line per entry; no page content when lines is empty."""
    content = "".join(f"BT /F1 24 Tf 72 {700 - 40 * i} Td ({text}) Tj ET\n" for i, text in enumerate(lines)).encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(content) + content + b"endstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    return out + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)


def png(width=120, height=80):
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buffer, "PNG")
    return buffer.getvalue()


@pytest.fixture
def start():
    servers = []

    def run(engine, max_bytes=10_000):
        httpd = server.make_server(engine, 0, max_bytes)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        servers.append(httpd)
        return f"http://127.0.0.1:{httpd.server_address[1]}"

    yield run
    for httpd in servers:
        httpd.shutdown()
        httpd.server_close()


def post(base, body, content_type, query=""):
    request = urllib.request.Request(f"{base}/read{query}", data=body, headers={"Content-Type": content_type}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def test_health_names_the_engine(start):
    with urllib.request.urlopen(start(FakeEngine([])) + "/health", timeout=10) as response:
        assert json.load(response) == {"ok": True, "engine": "fake"}


def test_rejects_unknown_type(start):
    status, _ = post(start(FakeEngine([])), b"hello", "text/plain")
    assert status == 415


def test_rejects_too_large(start):
    status, _ = post(start(FakeEngine([]), max_bytes=100), b"\x00" * 200, "image/png")
    assert status == 413


def test_rejects_an_image_that_cannot_be_read(start):
    status, _ = post(start(FakeEngine([])), b"not an image", "image/png")
    assert status == 422


def test_rejects_a_pdf_that_cannot_be_read(start):
    status, _ = post(start(FakeEngine([])), b"not a pdf", "application/pdf")
    assert status == 422


def test_engine_lines_are_sorted_top_to_bottom(start):
    engine = FakeEngine([
        {"text": "third", "box": [10, 90, 50, 10], "conf": 0.9},
        {"text": "second right", "box": [60, 40, 50, 10], "conf": 0.9},
        {"text": "first", "box": [10, 5, 50, 10], "conf": 0.9},
        {"text": "second left", "box": [5, 40, 50, 10], "conf": 0.9},
    ])
    status, body = post(start(engine), png(), "image/png")
    assert status == 200
    assert [line["text"] for line in body["pages"][0]["lines"]] == ["first", "second left", "second right", "third"]
    assert body["pages"][0]["width"] == 120 and body["pages"][0]["height"] == 80


def test_image_is_turned_upright_by_exif_before_reading(start):
    image = Image.new("RGB", (120, 80), "white")
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90 degrees clockwise to display
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", exif=exif)
    engine = FakeEngine([])
    status, body = post(start(engine), buffer.getvalue(), "image/jpeg")
    assert status == 200
    assert engine.seen == [(80, 120)]
    assert (body["pages"][0]["width"], body["pages"][0]["height"]) == (80, 120)


def test_pdf_with_text_layer_keeps_boxes(start):
    engine = FakeEngine([])
    status, body = post(start(engine), minimal_pdf(["Giay khai sinh", "So 123"]), "application/pdf")
    assert status == 200
    page = body["pages"][0]
    assert [line["text"] for line in page["lines"]] == ["Giay khai sinh", "So 123"]
    for line in page["lines"]:
        assert len(line["box"]) == 4 and all(number > 0 for number in line["box"])
    assert page["lines"][0]["box"][1] < page["lines"][1]["box"][1]
    assert engine.seen == []  # the text layer was enough, no picture was read


def test_pdf_without_text_layer_is_rendered_and_read(start):
    engine = FakeEngine([{"text": "scanned", "box": [1, 2, 3, 4], "conf": 0.8}])
    status, body = post(start(engine), minimal_pdf([]), "application/pdf")
    assert status == 200
    assert engine.seen == [(round(612 * 200 / 72), round(792 * 200 / 72))]
    assert body["pages"][0]["lines"][0]["text"] == "scanned"


def test_pdf_pages_carry_a_jpeg_preview_no_larger_than_1400px(start):
    for lines in (["with a text layer"], []):  # a text page and a scan are both drawn
        status, body = post(start(FakeEngine([{"text": "x", "box": [1, 2, 3, 4], "conf": 0.8}])), minimal_pdf(lines), "application/pdf")
        assert status == 200
        preview = body["pages"][0]["preview"]
        assert preview.startswith("data:image/jpeg;base64,")
        image = Image.open(io.BytesIO(base64.b64decode(preview.split(",", 1)[1])))
        assert image.format == "JPEG" and max(image.size) <= 1400
        # boxes stay in the size of the rendered page, the preview is a smaller picture of the same page
        assert body["pages"][0]["width"] == round(612 * 200 / 72)


def test_an_image_has_no_preview(start):
    _, body = post(start(FakeEngine([])), png(), "image/png")
    assert "preview" not in body["pages"][0]


def test_max_pages_limits_the_pages_read(start):
    status, body = post(start(FakeEngine([])), minimal_pdf(["one"]), "application/pdf", "?maxPages=1")
    assert status == 200 and len(body["pages"]) == 1
