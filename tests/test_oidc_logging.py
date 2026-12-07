"""Exercise the actual Uvicorn protocol, formatters and exception logger."""
import os
from http.client import HTTPConnection
from contextlib import closing
from pathlib import Path
import socket
import subprocess
import sys
from urllib.parse import urlencode

import pytest

from fastapi import Request


def app_for_logging_test():
    from catalog_api.auth import learner_db
    from catalog_api.main import app

    def database(request: Request):
        assert request.query_params.get("code") == "synthetic-marker-code"
        if "x-test-failure" in request.headers:
            raise RuntimeError(f"test exception containing {request.url}")
        return None  # Invalid browser binding returns 400 before the callback needs SQL.

    app.dependency_overrides[learner_db] = database
    return app


@pytest.mark.parametrize("level", ["info", "trace"])
@pytest.mark.skipif(bool(os.getenv("CATALOG_STANDALONE")), reason="requires a loopback HTTP server")
def test_callback_logs_on_real_server(tmp_path, level):

    values = {key: "synthetic-marker-" + key for key in
              ("code", "state", "error", "error_description", "extra_token")}
    query = urlencode(values)
    with socket.socket() as listener, (tmp_path / "server.log").open("w+") as log:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        server = subprocess.Popen([
            sys.executable, "-m", "uvicorn", "test_oidc_logging:app_for_logging_test",
            "--app-dir", str(Path(__file__).parent), "--factory", "--fd", str(listener.fileno()),
            "--log-level", level, "--no-use-colors",
        ], pass_fds=(listener.fileno(),), stdout=log, stderr=subprocess.STDOUT,
            env={"CATALOG_DATABASE_URL": "unused", "CATALOG_CURSOR_SECRET": "synthetic"})
        try:
            for path, headers, status in [
                ("/api/v1/session?view=guest", {}, 200),
                ("/api/v1/auth/callback?" + query, {"Cookie": "test=synthetic-cookie-marker"}, 400),
                ("/api/v1/auth/%63allback?" + query, {"x-test-failure": "yes"}, 500),
            ]:
                with closing(HTTPConnection(*listener.getsockname(), timeout=15)) as connection:
                    connection.request("GET", path, headers=headers)
                    with connection.getresponse() as response:
                        assert response.status == status
                        response.read()
        finally:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()
        log.seek(0)
        output = log.read()
    assert not any(value in output for value in values.values()), "callback values reached server logs"
    assert '"GET /api/v1/auth/callback HTTP/1.1" 400' in output
    assert '"GET /api/v1/auth/callback HTTP/1.1" 500' in output
    assert '"GET /api/v1/session?view=guest HTTP/1.1" 200' in output
    assert "synthetic-cookie-marker" not in output
    assert "Exception in ASGI application" in output
