"""Dedicated judge process. No host-language execution path exists in the API."""
import argparse
import logging
import os
import sys
import time
from uuid import uuid4

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .comparison import classify
from .provider import DeadlineExceeded, InfrastructureError, Provider, execute
from .sandbox import GVisor


EXECUTION_PROTOCOL = 2


def grade(job, provider: Provider, renew, *, deadline_is_verdict=False):
    deadline = time.monotonic() + 30
    cases = [] if job["mode"] == "sample" else None
    verdict = "sample_passed" if cases is not None else "accepted"
    if not job["fixtures"]:
        raise InfrastructureError("empty suite")
    for case in job["fixtures"]:
        if not renew():
            raise InfrastructureError("lease unavailable")
        if time.monotonic() >= deadline:
            if deadline_is_verdict:
                return "time_limit", cases
            raise DeadlineExceeded("grading deadline expired")
        try:
            execution = execute(provider, job["source"], case["input"], deadline, renew)
        except DeadlineExceeded:
            if not deadline_is_verdict:
                raise
            outcome, value = "time_limit", None
        else:
            outcome, value = execution.outcome, None
            if outcome == "completed":
                outcome, value = classify(execution.stdout, case["expected"])
        if cases is not None:
            result = {"caseId": case["id"], "outcome": outcome}
            if outcome in ("passed", "wrong_answer"):
                result["actual"] = value
            cases.append(result)
        if outcome != "passed" and verdict in ("accepted", "sample_passed"):
            verdict = outcome
    return verdict, cases


def finish(db, lease, outcome, feedback):
    params = (*lease, outcome, Jsonb(feedback) if feedback is not None else None)
    try:
        row = db.execute("SELECT judge.finish(%s,%s,%s,%s)", params).fetchone()
    except psycopg.Error:
        logging.getLogger(__name__).error("Judge finalization could not be confirmed")
        raise InfrastructureError("finalization unavailable") from None
    if not row or row["finish"] is not True:
        logging.getLogger(__name__).warning("Judge finalization rejected")


def serve(image, dsn):
    provider = GVisor(image)
    worker = uuid4()
    with psycopg.connect(dsn, autocommit=True, row_factory=dict_row,
                         connect_timeout=5, options="-c statement_timeout=5000") as db:
        db.execute("SET ROLE judge_worker")
        next_probe = 0
        try:
            while True:
                if time.monotonic() >= next_probe:
                    provider.probe()
                    next_probe = time.monotonic() + 60
                db.execute("SELECT judge.reap()")
                db.execute("SELECT judge.heartbeat(%s,%s,%s)", (worker, image, EXECUTION_PROTOCOL))
                job = db.execute("SELECT * FROM judge.claim(%s,%s)", (image, EXECUTION_PROTOCOL)).fetchone()
                if job is None:
                    time.sleep(1)
                    continue
                lease = (job["id"], job["token"])

                def renew():
                    return db.execute("SELECT judge.renew(%s,%s)", lease).fetchone()["renew"]

                try:
                    outcome, feedback = grade(job, provider, renew, deadline_is_verdict=True)
                except Exception:
                    # A systemic runtime fault closes this worker until its supervisor restarts and probes.
                    finish(db, lease, "system_error", None)
                    raise
                finish(db, lease, outcome, feedback)
        finally:
            db.execute("SELECT judge.offline(%s)", (worker,))


def main():
    parser = argparse.ArgumentParser(description="Dedicated gVisor judge")
    parser.add_argument("--verify", action="store_true", help="probe sandbox controls and exit")
    args = parser.parse_args()
    try:
        if os.environ.get("JUDGE_DEDICATED_HOST") != "1":
            raise InfrastructureError
        image = os.environ["JUDGE_PYTHON_IMAGE"]
        if args.verify:
            GVisor(image).probe()
        else:
            serve(image, os.environ["JUDGE_DATABASE_URL"])
    except (Exception, KeyboardInterrupt):
        print("Judge unavailable. Check dedicated host, sandbox policy, pinned image and database.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
