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
"""Text engines of the OCR service: each reads a PIL image and returns lines of text with their boxes."""
import os


class Engine:
    name = ""

    def read(self, image):
        """Lines of one RGB image as [{"text", "box": [x, y, w, h], "conf": 0..1}] in pixels."""
        raise NotImplementedError


class RapidEngine(Engine):
    name = "rapid"

    def __init__(self, threads):
        import numpy
        import onnxruntime
        from PIL import Image
        from rapidocr import RapidOCR

        onnxruntime.disable_telemetry_events()  # no usage events from the runtime
        self._numpy = numpy
        # Default models (PP-OCRv6 small, shipped inside the pinned wheel, so nothing is downloaded at run time).
        self._ocr = RapidOCR(params={
            "Global.log_level": "warning",
            "EngineConfig.onnxruntime.intra_op_num_threads": threads,
            "EngineConfig.onnxruntime.inter_op_num_threads": 1,
        })
        self.read(Image.new("RGB", (64, 64), "white"))  # load the three models now, not on the first request

    def read(self, image):
        # RapidOCR takes OpenCV order (BGR).
        found = self._ocr(self._numpy.asarray(image.convert("RGB"))[:, :, ::-1])
        if found.txts is None or found.boxes is None:
            return []
        lines = []
        for points, text, score in zip(found.boxes, found.txts, found.scores):
            xs, ys = [p[0] for p in points], [p[1] for p in points]
            x, y = int(min(xs)), int(min(ys))
            lines.append({"text": text, "box": [x, y, int(max(xs)) - x, int(max(ys)) - y], "conf": float(score)})
        return lines


class TesseractEngine(Engine):
    name = "tesseract"
    LANG = "vie"

    def __init__(self, threads):
        import pytesseract

        os.environ["OMP_THREAD_LIMIT"] = str(threads)  # tesseract reads it from the environment of the child process
        if self.LANG not in pytesseract.get_languages():
            raise RuntimeError(f"tesseract has no {self.LANG!r} language data")
        self._tesseract = pytesseract

    def read(self, image):
        data = self._tesseract.image_to_data(image.convert("RGB"), lang=self.LANG, output_type=self._tesseract.Output.DICT)
        lines = {}
        for i, text in enumerate(data["text"]):
            conf = float(data["conf"][i])
            if conf < 0 or not text.strip():  # conf -1 marks block, paragraph and line rows
                continue
            key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
            word = (data["left"][i], data["top"][i], data["left"][i] + data["width"][i], data["top"][i] + data["height"][i])
            lines.setdefault(key, []).append((text, word, conf))
        result = []
        for words in lines.values():
            x0, y0 = min(w[1][0] for w in words), min(w[1][1] for w in words)
            x1, y1 = max(w[1][2] for w in words), max(w[1][3] for w in words)
            result.append({
                "text": " ".join(w[0] for w in words),
                "box": [x0, y0, x1 - x0, y1 - y0],
                "conf": sum(w[2] for w in words) / len(words) / 100,
            })
        return result


def build_engine(name, threads):
    if name == "rapid":
        return RapidEngine(threads)
    if name == "tesseract":
        return TesseractEngine(threads)
    raise SystemExit(f"OCR_ENGINE must be rapid or tesseract, got {name!r}")
