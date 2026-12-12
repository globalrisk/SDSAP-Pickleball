import json
import logging
import queue
import threading
import time
from http.server import BaseHTTPRequestHandler

from server.duel_service import ApiError, FINAL_CHECK_SECONDS, SEARCH_SECONDS, STREAM_TIMEOUT_SECONDS, find_balance_limit, generate, load_context

from server.duel_telemetry import SearchTelemetry

CAPACITY = threading.BoundedSemaphore(1)


class handler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        payload = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        try:
            import ortools
            from ortools.sat.python import cp_model
            cp_model.CpModel()
            self.send_json(200, {"engine": "cp-sat", "version": 1, "ortools": ortools.__version__})
        except ImportError:
            self.send_json(503, {"error": "SOLVER_NOT_CONFIGURED"})

    def do_POST(self):
        telemetry = SearchTelemetry()

        def reject(status, code):
            try:
                self.send_json(status, {"error": code})
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                telemetry.record("disconnected")
                return
            telemetry.record("rejected", error_code=code)

        authorization = self.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            reject(401, "SOLVER_UNAUTHORIZED"); return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            # All 6,435 splits of a 16-player roster fit in roughly 3.83 MB.
            if not 0 < size <= 4_000_000:
                raise ApiError("SOLVER_INVALID_REQUEST", 413)
            body = json.loads(self.rfile.read(size))
            context = load_context(body, authorization[7:])
        except ApiError as error:
            reject(error.status, error.code); return
        except (ValueError, TypeError):
            reject(400, "SOLVER_INVALID_REQUEST"); return
        # A cancelled stream can take a heartbeat to release the solver slot.
        if not CAPACITY.acquire(timeout=1):
            reject(429, "SOLVER_BUSY"); return
        telemetry.start_search(context)
        cancelled = threading.Event()
        events = queue.Queue()
        remaining = STREAM_TIMEOUT_SECONDS - (time.monotonic() - telemetry.started_at) - FINAL_CHECK_SECONDS
        deadline = time.perf_counter() + min(remaining, SEARCH_SECONDS)
        def run():
            try:
                if context["searchMode"] == "balance":
                    result = find_balance_limit(context, cancelled,
                                                lambda progress: events.put({"type": "balanceProgress", **progress}),
                                                deadline=deadline)
                    events.put({"type": "balanceResult", "result": result})
                else:
                    result = generate(context, cancelled,
                                      lambda progress: events.put({"type": "squadProgress", **progress}),
                                      on_preview=lambda preview: events.put({"type": "preview", **preview}),
                                      deadline=deadline)
                    if (result and result["status"] == "INFEASIBLE" and context["searchMode"] == "generate"
                            and len(result["provenInfeasibleSplitIds"]) == result["totalSplits"]):
                        automatic_deadline = min(deadline, time.perf_counter() + 1.5)
                        recommendation = find_balance_limit(
                            context, cancelled, lambda _: None, deadline=automatic_deadline,
                            ruled_out=context["settings"].get("maxMatchProbability", .65))
                        if recommendation and recommendation["status"] != "unknown":
                            result["balance"] = recommendation
                    events.put({"type": "result", "result": result})
            except ApiError as error:
                events.put({"type": "error", "error": error.code})
            except Exception:
                logging.exception("Team Duel solver failed")
                events.put({"type": "error", "error": "SOLVER_FAILED"})
            finally:
                CAPACITY.release()
        worker = threading.Thread(target=run, daemon=True)
        outcome = "timeout"
        result = None
        error_code = None
        worker.start()
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Cache-Control", "no-store, no-transform")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            while time.monotonic() - telemetry.started_at < STREAM_TIMEOUT_SECONDS:
                try:
                    event = events.get(timeout=.5)
                except queue.Empty:
                    event = {"type": "heartbeat"}
                self.wfile.write((json.dumps(event) + "\n").encode())
                self.wfile.flush()
                if event["type"] == "preview":
                    telemetry.preview_sent(event["options"][0])
                elif event["type"] in ("result", "balanceResult"):
                    result = event["result"]
                    outcome = result["status"].lower() if result else "cancelled"
                    return
                elif event["type"] == "error":
                    outcome, error_code = "error", event["error"]
                    return
            error_code = "SOLVER_TIMEOUT"
            self.wfile.write((json.dumps({"type": "error", "error": error_code}) + "\n").encode())
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            outcome, error_code = "disconnected", None
        finally:
            cancelled.set()
            try:
                telemetry.record(outcome, result=result, error_code=error_code)
            except Exception:
                # Metrics are secondary to sending the response and releasing capacity.
                logging.exception("Team Duel telemetry failed")
            finally:
                worker.join(timeout=2)
