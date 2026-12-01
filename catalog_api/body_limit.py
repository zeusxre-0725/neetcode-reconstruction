"""Bound learner write requests before FastAPI decodes JSON."""
from uuid import uuid4

from starlette.responses import JSONResponse


class LearnerBodyLimit:
    def __init__(self, app, limit=256 * 1024):
        self.app = app
        self.limit = limit

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if (scope["type"] != "http" or scope["method"] not in ("POST", "PUT")
                or not (path.startswith("/api/v1/me/drafts/") or path == "/api/v1/executions")):
            return await self.app(scope, receive, send)

        data = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            block = message.get("body", b"")
            if len(data) + len(block) > self.limit:
                response = JSONResponse({"error":{"code":"source_too_large", "message":"Request too large.",
                                                   "requestId":str(uuid4())}}, status_code=413,
                                        headers={"Cache-Control":"private, no-store"})
                return await response(scope, receive, send)
            data.extend(block)
            if not message.get("more_body"):
                break

        consumed = False

        async def buffered_receive():
            nonlocal consumed
            if consumed:
                return await receive()
            consumed = True
            return {"type":"http.request","body":bytes(data),"more_body":False}

        return await self.app(scope, buffered_receive, send)
