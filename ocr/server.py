# ============================================================================
# VNeGov — Chính Quyền Số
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
"""Text lines with boxes from images and PDFs over HTTP: GET /health, POST /read?maxPages=2 with the file as the body.
A PDF page also comes back as `preview`, a small JPEG data URL, so the browser can draw the boxes on it.
Nothing a citizen uploads is logged or written to a disk: files live in memory for one request, and the temp file Tesseract needs lives in /tmp, which the container mounts as tmpfs (RAM only) on a read-only root."""
import base64
import io
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import pypdfium2 as pdfium
from PIL import Image, ImageOps

from engines import TesseractEngine

IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp")
PDF_TYPE = "application/pdf"
DEFAULT_PAGES = 2
HARD_MAX_PAGES = 10
PDF_DPI = 200
MAX_SIDE = 5000  # pixels of a rendered page, so a poster-size PDF does not exhaust memory
PREVIEW_SIDE = 1400  # longest side of the picture a browser may draw for a PDF page
PREVIEW_QUALITY = 70
Image.MAX_IMAGE_PIXELS = 40_000_000  # PIL refuses more than twice this


class Unreadable(Exception):
    pass


def by_position(lines):
    return sorted(lines, key=lambda line: (line["box"][1], line["box"][0]))


def page_of(image, engine):
    return {"width": image.width, "height": image.height, "lines": by_position(engine.read(image))}


def preview_of(image):
    """A small JPEG of a PDF page as a data URL, made in memory only: a browser cannot draw a PDF page in an <img> by itself."""
    small = image.convert("RGB")
    small.thumbnail((PREVIEW_SIDE, PREVIEW_SIDE))
    buffer = io.BytesIO()
    small.save(buffer, "JPEG", quality=PREVIEW_QUALITY)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def read_image(data, engine):
    try:
        image = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
        image.load()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        raise Unreadable("cannot read the image") from error
    return [page_of(image.convert("RGB"), engine)]


def text_layer_lines(page, scale):
    """Lines of a PDF page that has a text layer, from the character boxes, in pixels with the origin at the top left."""
    height = page.get_height()
    textpage = page.get_textpage()
    try:
        text = textpage.get_text_range()
        lines, current, box = [], "", None
        for index, char in enumerate(text):
            if char in "\r\n":
                if current.strip() and box:
                    lines.append((current.strip(), box))
                current, box = "", None
                continue
            current += char
            left, bottom, right, top = textpage.get_charbox(index)
            if right > left and top > bottom:
                box = (left, bottom, right, top) if box is None else (
                    min(box[0], left), min(box[1], bottom), max(box[2], right), max(box[3], top))
        if current.strip() and box:
            lines.append((current.strip(), box))
    finally:
        textpage.close()
    return [{
        "text": line,
        "box": [round(left * scale), round((height - top) * scale), round((right - left) * scale), round((top - bottom) * scale)],
        "conf": 1.0,
    } for line, (left, bottom, right, top) in lines]


def read_pdf(data, engine, max_pages):
    try:
        document = pdfium.PdfDocument(data)
    except (pdfium.PdfiumError, ValueError) as error:
        raise Unreadable("cannot read the PDF") from error
    pages = []
    try:
        for index in range(min(len(document), max_pages)):
            page = document[index]
            try:
                width, height = page.get_size()
                scale = min(PDF_DPI / 72, MAX_SIDE / max(width, height))
                lines = text_layer_lines(page, scale)
                if not lines:  # a scan: no text layer, read the picture of the page
                    image = page.render(scale=scale).to_pil().convert("RGB")
                    pages.append({**page_of(image, engine), "preview": preview_of(image)})
                else:
                    shown = page.render(scale=min(scale, PREVIEW_SIDE / max(width, height))).to_pil()
                    pages.append({"width": round(width * scale), "height": round(height * scale), "lines": by_position(lines), "preview": preview_of(shown)})
            except pdfium.PdfiumError as error:
                raise Unreadable("cannot read the PDF") from error
            finally:
                page.close()
    finally:
        document.close()
    return pages


def make_handler(engine, max_bytes):
    gate = threading.Lock()  # one page at a time; the BFF queue already limits how many requests arrive

    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, body):
            data = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            if status >= 400:
                self.send_header("Connection", "close")  # the unread body of a refused request stays on the socket
                self.close_connection = True
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if urlsplit(self.path).path != "/health":
                return self.reply(404, {"error": "not found"})
            self.reply(200, {"ok": True, "engine": engine.name})

        def do_POST(self):
            url = urlsplit(self.path)
            if url.path != "/read":
                return self.reply(404, {"error": "not found"})
            kind = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if kind not in IMAGE_TYPES + (PDF_TYPE,):
                return self.reply(415, {"error": "send image/jpeg, image/png, image/webp or application/pdf"})
            try:
                length = int(self.headers.get("Content-Length") or 0)
                max_pages = int(parse_qs(url.query).get("maxPages", [DEFAULT_PAGES])[0])
            except ValueError:
                return self.reply(400, {"error": "bad request"})
            if length <= 0 or max_pages < 1:
                return self.reply(400, {"error": "bad request"})
            if length > max_bytes:
                return self.reply(413, {"error": f"the file is larger than {max_bytes} bytes"})
            data = self.rfile.read(length)
            try:
                with gate:
                    pages = read_pdf(data, engine, min(max_pages, HARD_MAX_PAGES)) if kind == PDF_TYPE else read_image(data, engine)
            except Unreadable as error:
                return self.reply(422, {"error": str(error)})
            except Exception as error:  # the message could hold recognized text, so only the class name is logged
                print(f"ocr: {type(error).__name__} while reading", file=sys.stderr, flush=True)
                return self.reply(500, {"error": "the file could not be read"})
            self.reply(200, {"engine": engine.name, "pages": pages})

        def log_message(self, *_):  # one line per request would drown the compose logs
            pass

    return Handler


def make_server(engine, port, max_bytes):
    return ThreadingHTTPServer(("0.0.0.0", port), make_handler(engine, max_bytes))


if __name__ == "__main__":
    engine = TesseractEngine(int(os.environ.get("OCR_THREADS", "4")))
    make_server(engine, int(os.environ.get("OCR_PORT", "8000")), int(os.environ.get("OCR_MAX_BYTES", str(10 * 1024 * 1024)))).serve_forever()
