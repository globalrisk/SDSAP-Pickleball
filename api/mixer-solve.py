"""Free Style schedule previews. Only the save RPC can commit a plan."""
import json
import logging
import threading
import time

from server.mixer_service import generate, load_context
from server.solver_common import ApiError, FINAL_CHECK_SECONDS, STREAM_TIMEOUT_SECONDS, SolverHandler

CAPACITY = threading.BoundedSemaphore(1)


class handler(SolverHandler):
    def do_POST(self):
        started = time.perf_counter()
        authorization = self.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            self.send_json(401, {"error": "SOLVER_UNAUTHORIZED"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 16384:
                raise ApiError("SOLVER_INVALID_REQUEST", 413)
            context = load_context(json.loads(self.rfile.read(size)), authorization[7:])
        except ApiError as error:
            self.send_json(error.status, {"error": error.code})
            return
        except (ValueError, TypeError):
            self.send_json(400, {"error": "SOLVER_INVALID_REQUEST"})
            return

        if not CAPACITY.acquire(timeout=1):
            self.send_json(429, {"error": "SOLVER_BUSY"})
            return
        try:
            deadline = min(started + STREAM_TIMEOUT_SECONDS - FINAL_CHECK_SECONDS, time.perf_counter() + 18)
            result = generate(context, deadline)
        except ApiError as error:
            self.send_json(error.status, {"error": error.code})
            return
        except ImportError:
            self.send_json(503, {"error": "SOLVER_NOT_CONFIGURED"})
            return
        except Exception:
            logging.exception("Free Style preview failed")
            self.send_json(500, {"error": "SOLVER_ERROR"})
            return
        finally:
            CAPACITY.release()
        self.send_json(200, result)
