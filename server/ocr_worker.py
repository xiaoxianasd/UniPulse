# -*- coding: utf-8 -*-
import base64
import json
import os
import re
import sys
import time
import cv2
import numpy as np
from rapidocr_onnxruntime import RapidOCR

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ASSET_ROOTS = [
    os.path.normpath(os.path.join(BASE_DIR, "..", "frontend", "public")),
    os.path.normpath(os.path.join(BASE_DIR, "..", "frontend", "dist")),
    os.path.normpath(os.path.join(BASE_DIR, "..", "cordova-app", "www")),
]

WATERMARK_RE = re.compile(r"\|\s*20\d{2}\.\d{2}\.\d{2}\s*$")

ocr_engine = RapidOCR()


def decode_image(image_data: str, hint_path: str):
    raw = (image_data or "").strip()
    hint = (hint_path or "").strip()

    for candidate in (raw, hint):
        if candidate.startswith("data:"):
            comma = candidate.find(",")
            if comma > 0:
                b64 = candidate[comma + 1 :]
                arr = np.frombuffer(base64.b64decode(b64), dtype=np.uint8)
                return cv2.imdecode(arr, cv2.IMREAD_COLOR)

    for candidate in (raw, hint):
        if not candidate or candidate.startswith("data:"):
            continue
        rel = candidate.lstrip("/\\").replace("/", os.sep)
        if os.path.isabs(candidate) and os.path.isfile(candidate):
            return cv2.imdecode(np.fromfile(candidate, dtype=np.uint8), cv2.IMREAD_COLOR)
        for root in ASSET_ROOTS:
            full = os.path.normpath(os.path.join(root, rel))
            if full.startswith(root) and os.path.isfile(full):
                return cv2.imdecode(np.fromfile(full, dtype=np.uint8), cv2.IMREAD_COLOR)

    if len(raw) > 128:
        arr = np.frombuffer(base64.b64decode(raw), dtype=np.uint8)
        return cv2.imdecode(arr, cv2.IMREAD_COLOR)

    return None


def recognize_one(req: dict) -> dict:
    req_id = req.get("id", "")
    t0 = time.time()
    try:
        img = decode_image(req.get("imageData", ""), req.get("hintPath", ""))
        if img is None:
            return {
                "id": req_id,
                "ok": False,
                "error": "无法解码图片内容，请重新选择清晰图片",
                "engine": "rapidocr-ppocrv4",
                "elapsedMs": int((time.time() - t0) * 1000),
            }

        h, w = img.shape[:2]
        if max(h, w) < 900:
            scale = min(2.2, 1000.0 / max(1, max(h, w)))
            img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)

        result, _ = ocr_engine(img)
        lines = []
        if result:
            for item in result:
                txt = str(item[1] or "").strip()
                if not txt:
                    continue
                if WATERMARK_RE.search(txt):
                    continue
                lines.append(txt)

        elapsed_ms = int((time.time() - t0) * 1000)
        return {
            "id": req_id,
            "ok": True,
            "text": "\n".join(lines),
            "blocks": lines,
            "blockCount": len(lines),
            "engine": "rapidocr-ppocrv4",
            "elapsedMs": elapsed_ms,
        }
    except Exception as exc:
        return {
            "id": req_id,
            "ok": False,
            "error": str(exc),
            "engine": "rapidocr-ppocrv4",
            "elapsedMs": int((time.time() - t0) * 1000),
        }


def main():
    sys.stdout.write(json.dumps({"ready": True, "engine": "rapidocr-ppocrv4"}, ensure_ascii=False) + "\n")
    sys.stdout.flush()
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue
        resp = recognize_one(req)
        sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
