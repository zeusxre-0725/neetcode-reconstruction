"""Server-only Judge0 CE adapter. The production controller never constructs it."""
import base64
import binascii
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import json
import os
import re
import time
from uuid import UUID

import httpx

from .provider import (
    ConfigurationError, DeadlineExceeded, InfrastructureError, InvalidResponse,
    LIMIT, Pending, RateLimited, Result, Unavailable, execute,
)

HOST = "judge0-ce.p.rapidapi.com"
FIELDS = "status_id,exit_code,stdout,stderr"
MAX_RESPONSE = 128 * 1024


def retry_delay(header):
    if not header:
        return 1.0
    if re.fullmatch(r"[0-9]+", header):
        # A deferral beyond the job deadline exhausts its poll budget.
        return float(header)
    try:
        when = parsedate_to_datetime(header)
        return max(0, (when - datetime.now(timezone.utc)).total_seconds())
    except (ValueError, TypeError, OverflowError):
        return 1.0


def decode_stream(value):
    if value is None:
        return b""
    if isinstance(value, str):
        try:
            return base64.b64decode(value.replace("\n", "").replace("\r", ""), validate=True)
        except (ValueError, binascii.Error):
            pass
    raise InvalidResponse("invalid output encoding")


def unique_fields(pairs):
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise InvalidResponse("duplicate response field")
    return fields


class _Submission:
    def __init__(self, adapter, token):
        self._adapter = adapter
        self._token = token

    def poll(self, deadline):
        try:
            row = self._adapter._request("GET", f"/submissions/{self._token}", deadline,
                                         params={"base64_encoded": "true", "fields": FIELDS})
        except Unavailable as error:
            # Only a read can be safely retried after an ambiguous transport failure.
            return Pending(error.retry_after)
        status = row.get("status_id")
        if type(status) is not int:
            raise InvalidResponse("missing execution status")
        if status in (1, 2):
            return Pending()
        if status == 13:
            raise Unavailable()
        if status not in (3, 5, 6, 7, 8, 9, 10, 11, 12):
            raise InvalidResponse("unexpected execution status")
        if status == 3 and (type(row.get("exit_code")) is not int or row["exit_code"] != 0):
            raise InvalidResponse("unconfirmed program completion")
        if not {"stdout", "stderr"} <= row.keys():
            raise InvalidResponse("missing output fields")
        stdout, stderr = decode_stream(row["stdout"]), decode_stream(row["stderr"])
        if len(stdout) + len(stderr) > LIMIT:
            return Result("output_limit")
        if status == 3:
            return Result("completed", stdout)
        if status == 5:
            return Result("time_limit")
        if status == 8:
            raise InvalidResponse("file-size signal without confirmed output overflow")
        return Result("runtime_error")


class Judge0:
    def __init__(self, *, transport=None):
        self._key = os.environ.get("JUDGE0_RAPID_API_KEY")
        if not self._key or not re.fullmatch(r"[!-~]+", self._key):
            raise ConfigurationError("Judge0 pilot credentials required")
        # Direct HTTPX transport avoids Client's INFO log of the token-bearing
        # result URL. It also sends exactly one request and never follows redirects.
        self._transport = transport or httpx.HTTPTransport(verify=True, trust_env=False, retries=0)

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self._transport.close()

    def _request(self, method, path, deadline, *, payload=None, params=None):
        timeout = min(4.0, deadline - time.monotonic())
        if timeout <= 0:
            raise DeadlineExceeded()
        request = httpx.Request(method, "https://" + HOST + path, params=params, json=payload,
                                headers={"X-RapidAPI-Host": HOST, "X-RapidAPI-Key": self._key,
                                         "Accept-Encoding": "identity"},
                                extensions={"timeout": httpx.Timeout(timeout).as_dict()})
        try:
            response = self._transport.handle_request(request)
            try:
                status = response.status_code
                if status == 429:
                    raise RateLimited(retry_after=retry_delay(response.headers.get("Retry-After")))
                if status >= 500:
                    raise Unavailable(retry_after=retry_delay(response.headers.get("Retry-After")))
                if status in (401, 403, 422):
                    raise ConfigurationError("provider rejected configuration")
                if status != (201 if method == "POST" else 200):
                    raise InvalidResponse("unexpected provider response")
                body = bytearray()
                chunks = [response.content] if response.is_stream_consumed else response.iter_raw()
                for chunk in chunks:
                    if time.monotonic() >= deadline:
                        raise DeadlineExceeded()
                    if len(body) + len(chunk) > MAX_RESPONSE:
                        raise InvalidResponse("oversized provider response")
                    body.extend(chunk)
            finally:
                response.close()
        except httpx.HTTPError:
            raise Unavailable() from None
        try:
            row = json.loads(body, object_pairs_hook=unique_fields)
        except (ValueError, RecursionError):
            raise InvalidResponse("malformed provider response") from None
        if not isinstance(row, dict):
            raise InvalidResponse("invalid provider response")
        return row

    def start(self, source, case_input, deadline):
        payload = {
            "language_id": 92, "source_code": base64.b64encode(source.encode()).decode(),
            "stdin": base64.b64encode((json.dumps(case_input) + "\n").encode()).decode(),
            "cpu_time_limit": 2, "wall_time_limit": 2, "cpu_extra_time": 0, "number_of_runs": 1,
            "memory_limit": 262144, "max_processes_and_or_threads": 16,
            "max_file_size": 32, "enable_network": False,
        }
        row = self._request("POST", "/submissions", deadline, payload=payload,
                            params={"base64_encoded": "true", "wait": "false"})
        token = row.get("token")
        try:
            if not isinstance(token, str) or str(UUID(token)) != token:
                raise ValueError
        except ValueError:
            raise InvalidResponse("invalid execution handle") from None
        return _Submission(self, token)

    def probe(self):
        result = execute(self, "import sys; print(sys.version_info[:3])", {}, time.monotonic()+20,
                         lambda: True)
        if result.outcome != "completed" or result.stdout.strip() != b"(3, 11, 2)":
            raise ConfigurationError("Python readiness probe failed")


if __name__ == "__main__":
    try:
        with Judge0() as provider:
            provider.probe()
    except InfrastructureError as error:
        raise SystemExit(type(error).__name__) from None
    print("Synthetic Python readiness probe passed")
