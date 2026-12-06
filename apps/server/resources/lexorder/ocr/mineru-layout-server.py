"""Optional localhost MinerU adapter for LegalWork's existing PaddleOCR API.

Run in a separate Python 3.11+ environment with mineru==4.3.0 installed.
HTTP transport uses only the standard library. Pillow is already a MinerU
dependency and validates image dimensions before MinerU loads a page.

Verified API (source inspection only; no OCR was run for this delivery):
https://github.com/opendatalab/MinerU/tree/a42ef86cf9a92406685607ace87eb953891b1d16/mineru/parser
Reference: zaenzhang/LexOrder main, tools/material-ocr/mineru-worker.py.
"""

from __future__ import annotations

import argparse
import base64
import binascii
import io
import json
import socket
import sys
from collections.abc import Callable
from http.server import BaseHTTPRequestHandler, HTTPServer
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory


MAX_IMAGE_BYTES = 20 * 1024 * 1024
MAX_JSON_BYTES = 4 * ((MAX_IMAGE_BYTES + 2) // 3) + 4096
MAX_RESPONSE_BYTES = 4 * 1024 * 1024
MAX_PIXELS = 40_000_000


class InvalidPage(ValueError):
    """A request did not contain one supported page image."""


def image_extension(data: bytes) -> str:
    # Pillow ships with MinerU; this adapter adds no other Python dependency.
    from PIL import Image, UnidentifiedImageError

    try:
        with Image.open(io.BytesIO(data)) as image:
            extensions = {"PNG": ".png", "JPEG": ".jpg", "WEBP": ".webp"}
            extension = extensions.get(image.format)
            width, height = image.size
            if (
                not extension
                or not 0 < width <= 20_000
                or not 0 < height <= 20_000
                or width * height > MAX_PIXELS
                or getattr(image, "n_frames", 1) != 1
            ):
                raise InvalidPage("请提交单页 PNG、JPEG 或 WebP 图片，最多 4000 万像素。")
            image.verify()
            return extension
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as error:
        raise InvalidPage("无法读取这张页面图片。") from error


class LayoutServer(HTTPServer):
    # Single-page processing avoids concurrent model loads on the user's PC.
    def __init__(self, port: int, read_page: Callable[[Path], str], tier: str, mineru_version: str):
        self.read_page = read_page
        self.tier = tier
        self.mineru_version = mineru_version
        super().__init__(("127.0.0.1", port), LayoutHandler)

    def get_request(self) -> tuple[socket.socket, tuple[str, int]]:
        connection, address = super().get_request()
        connection.settimeout(30)
        return connection, address


class LayoutHandler(BaseHTTPRequestHandler):
    server: LayoutServer
    server_version = "LexorderMinerU/1"
    sys_version = ""

    def log_message(self, _format: str, *args: object) -> None:
        # Do not log request paths, page text, image data or headers.
        return

    def send_json(self, status: int, value: object) -> None:
        body = json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
        if len(body) > MAX_RESPONSE_BYTES:
            status = 502
            body = json.dumps({"errorCode": 502, "errorMsg": "识别结果超过 4 MiB。"}, ensure_ascii=False).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            # The app may stop waiting; never log a transcription on disconnect.
            return

    def do_GET(self) -> None:
        if self.path != "/health":
            self.send_json(404, {"errorCode": 404, "errorMsg": "路径不存在。"})
            return
        self.send_json(200, {
            "status": "listening",
            "backend": "MinerU",
            "version": self.server.mineru_version,
            "tier": self.server.tier,
            "modelsCheckedAtStartup": False,
            "note": "健康检查仅表示服务已启动；页面解析时才加载模型。",
        })

    def read_image(self) -> tuple[bytes, str]:
        if self.headers.get_content_type() != "application/json":
            raise InvalidPage("请使用 application/json 提交页面。")
        if self.headers.get("Transfer-Encoding"):
            raise InvalidPage("请提供 Content-Length。")
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError as error:
            raise InvalidPage("请提供有效的 Content-Length。") from error
        if not 0 < length <= MAX_JSON_BYTES:
            raise InvalidPage("请求超过单页大小限制。")
        self.connection.settimeout(30)
        body = self.rfile.read(length)
        if len(body) != length:
            raise InvalidPage("页面数据未接收完整。")
        payload = json.loads(body)
        if not isinstance(payload, dict) or type(payload.get("fileType")) is not int or payload["fileType"] != 1:
            raise InvalidPage("fileType 必须为 1；请逐页提交图片。")
        encoded = payload.get("file")
        if not isinstance(encoded, str):
            raise InvalidPage("file 必须是页面图片的 Base64 文本。")
        data = base64.b64decode(encoded, validate=True)
        if not 0 < len(data) <= MAX_IMAGE_BYTES:
            raise InvalidPage("页面图片必须小于或等于 20 MiB。")
        return data, image_extension(data)

    def do_POST(self) -> None:
        if self.path != "/layout-parsing":
            self.send_json(404, {"errorCode": 404, "errorMsg": "请使用 /layout-parsing。"})
            return
        try:
            data, extension = self.read_image()
        except InvalidPage as error:
            self.send_json(400, {"errorCode": 400, "errorMsg": str(error)})
            return
        except (ValueError, UnicodeError, binascii.Error, OSError, socket.timeout):
            self.send_json(400, {"errorCode": 400, "errorMsg": "页面请求无效或上传超时。"})
            return
        try:
            with TemporaryDirectory(prefix="lexorder-ocr-mineru-") as temporary:
                path = Path(temporary) / ("page" + extension)
                path.write_bytes(data)
                text = self.server.read_page(path)
            if not isinstance(text, str) or len(text.encode("utf-16-le")) // 2 > 1_000_000:
                raise ValueError("Invalid transcription")
            # Existing paddleocr adapter expects exactly one markdown result.
            # No prunedResult/boxes: MinerU coordinates are not mapped by this
            # bridge, so the app must not show invented location highlights.
            self.send_json(200, {
                "errorCode": 0,
                "result": {"layoutParsingResults": [{"markdown": {"text": text}}]},
            })
        except Exception:
            print("MinerU 页面解析失败；请检查模型安装、可用内存和版本。", file=sys.stderr)
            self.send_json(502, {"errorCode": 502, "errorMsg": "MinerU 页面解析失败。"})


def main() -> None:
    cli = argparse.ArgumentParser(description="将本机 MinerU 接到律迹的 PaddleOCR 版面解析接口。")
    cli.add_argument("--port", type=int, default=18786, help="本机监听端口，默认 18786。")
    cli.add_argument("--tier", choices=("flash", "basic"), default="basic", help="MinerU 本地解析档位，默认 basic。")
    args = cli.parse_args()
    if not 1 <= args.port <= 65535:
        cli.error("端口必须在 1 至 65535 之间。")
    try:
        from mineru.parser import parse
        from mineru.config import get_config
        mineru_version = version("mineru")
    except ImportError:
        cli.error('请在单独的 Python 环境安装 mineru==4.3.0 后运行此脚本。')
    if mineru_version != "4.3.0":
        cli.error(f"当前 MinerU 版本为 {mineru_version}；本适配脚本要求 mineru==4.3.0。")

    # A virtualenv still reads the user's existing MinerU configuration. This
    # OCR preset disables optional LLM rewriting only in this process; never
    # save or overwrite the user's config file. Both flags false make the
    # pinned llm_aided postprocessor return before constructing an LLM client.
    local_config = get_config()
    local_config.llm_aided.features.title_leveling = False
    local_config.llm_aided.features.cross_page_table_cell_merge = False

    def read_page(path: Path) -> str:
        # Verified MinerU 4.3.0 Python API. Both tiers process pages locally.
        # Disable generative picture descriptions: this endpoint transcribes.
        result = parse(path, tier=args.tier, ocr_mode="ocr", image_analysis=False)
        if len(result.pages) != 1:
            raise ValueError("Expected one page")
        return result.markdown()

    try:
        with LayoutServer(args.port, read_page, args.tier, mineru_version) as server:
            print(f"MinerU {mineru_version}（{args.tier}）已监听 http://127.0.0.1:{args.port}/layout-parsing；本进程已关闭 LLM 后处理；按 Ctrl+C 退出。")
            server.serve_forever()
    except KeyboardInterrupt:
        return
    except OSError:
        cli.error("无法监听端口；请关闭占用该端口的程序，或使用 --port 指定其他端口。")


if __name__ == "__main__":
    main()
