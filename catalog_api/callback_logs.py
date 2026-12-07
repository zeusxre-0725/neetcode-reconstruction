"""Keep OIDC callback data out of Uvicorn's protocol-level logs."""
import logging
from urllib.parse import unquote

from starlette.types import ASGIApp, Receive, Scope, Send

CALLBACK_PATH = "/api/v1/auth/callback"


def is_callback(path: str) -> bool:
    # Uvicorn may prefix the path with the deployment's ASGI root_path.
    return path.rstrip("/").endswith(CALLBACK_PATH)


def redact_access(record: logging.LogRecord) -> bool:
    # Both Uvicorn HTTP protocols supply (client, method, request target, HTTP version, status).
    args = record.args
    if isinstance(args, tuple) and len(args) == 5 and isinstance(args[2], str):
        if is_callback(unquote(args[2].partition("?")[0])):
            record.args = (*args[:2], CALLBACK_PATH, *args[3:])
    return True


def omit_callback_scope(record: logging.LogRecord) -> bool:
    # At TRACE Uvicorn logs its ASGI scope, including query_string, before calling FastAPI.
    args = record.args
    if isinstance(args, tuple) and args and isinstance(args[-1], dict):
        return not is_callback(args[-1].get("path", ""))
    return True


def configure_uvicorn_logs() -> None:
    logging.getLogger("uvicorn.access").addFilter(redact_access)
    logging.getLogger("uvicorn.asgi").addFilter(omit_callback_scope)


class CallbackExceptionBoundary:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and is_callback(scope["path"]):
            try:
                await self.app(scope, receive, send)
            except Exception:
                # Uvicorn prints escaping exceptions, which can include the request URL.
                raise RuntimeError("Unhandled OIDC callback failure") from None
        else:
            await self.app(scope, receive, send)
