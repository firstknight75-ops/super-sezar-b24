"""Start an isolated production server and exercise the browser checks."""
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    port = listener.getsockname()[1]

with tempfile.TemporaryDirectory() as directory:
    folder = Path(directory)
    origin = f"http://127.0.0.1:{port}"
    env = {
        **os.environ,
        "SEZAR_DEMO":"1", "SEZAR_BOOTSTRAP":"1", "HOSTNAME": "127.0.0.1", "PORT": str(port), "NEXT_TELEMETRY_DISABLED": "1",
        "SEZAR_ACCOUNTS_DB": str(folder / "accounts.sqlite"), "SEZAR_SECURE_COOKIES": "0",
        "SEZAR_CYCLE_DB": str(folder / "cycle.sqlite"), "SEZAR_TEST_ORIGIN": origin,
        "SEZAR_BROWSER_LOGINS": str(folder / "accounts.sqlite.initial-logins.json"),
    }
    server = subprocess.Popen(["node", ".next/standalone/server.js"], env=env)
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(origin + "/api/access/session", timeout=2).close()
                break
            except OSError:
                time.sleep(.15)
        else:
            raise RuntimeError("Server did not start.")
        for path in ("tests/desk-browser.py", "tests/intake-browser.py", "tests/navigation-browser.py", "tests/access-browser.py", "tests/decision-core-browser.py"):
            subprocess.run([sys.executable, "-u", path], env=env, check=True)
    finally:
        server.terminate()
        server.wait(timeout=10)
