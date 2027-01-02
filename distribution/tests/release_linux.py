"""Run the actual Linux release binary offline, inside a throwaway test container.
The container maps demo.example to loopback, has no external network and trusts
a generated test certificate only inside the tested process. No provider access.
"""
import base64
import hashlib
import http.server
import json
import os
import pathlib
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import urlsplit

binary = str(pathlib.Path(sys.argv[1]).resolve())
directory = tempfile.TemporaryDirectory()
root = pathlib.Path(directory.name)
os.chdir(root)
subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
    "-subj", "/CN=demo.example", "-addext", "subjectAltName=DNS:demo.example",
    "-days", "1", "-keyout", "tls.key", "-out", "tls.crt"], check=True, stderr=subprocess.DEVNULL)
subprocess.run(["openssl", "genrsa", "-out", "fixture.key", "2048"], check=True, stderr=subprocess.DEVNULL)
key = subprocess.check_output(["openssl", "rsa", "-in", "fixture.key", "-pubout"], stderr=subprocess.DEVNULL).decode()
origin = "https://demo.example"
game = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
project = origin + "/api/v1/games/" + game
config = root / "Ting.Config.json"
config.write_text(json.dumps(dict(projectId=game, workspaceId="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    channelUrl=project + "/channels/stable?platform=linux-x64", launcherMetaUrl=project + "/launcher",
    keyId="fixture", publicKeyPem=key, deliveryOrigin=origin, accountId="a"*32,
    bucket="fixture", platform="linux-x64")))
install = root / "Game Folder"
environment = dict(SSL_CERT_FILE=str(root / "tls.crt"), PATH="/usr/bin:/bin", TING_NOT_FOR_GAME="test")
assets = {}
version = 1
fault = False
damaged = False
resumed = False

def encode(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")

def envelope():
    rid = "cccccccc-cccc-cccc-cccc-%012d" % version
    entries = []
    for index, (name, data) in enumerate(assets.items()):
        oid = "dddddddd-dddd-dddd-dddd-%012d" % index if data else "empty"
        entries.append(dict(path=name, size=len(data), sha256=hashlib.sha256(data).hexdigest(),
            url=origin + "/api/v1/releases/" + rid + "/objects/" + oid))
    raw = json.dumps(dict(version=1, projectId=game, releaseId=rid, channel="stable", platform="linux-x64",
        files=entries, executable="Game", workingDirectory=".")).encode()
    sig = subprocess.check_output(["openssl", "dgst", "-sha256", "-sign", "fixture.key"], input=raw)
    return json.dumps(dict(version=1, algorithm="RSA-SHA256", keyId="fixture",
        payload=encode(raw + (b" " if fault else b"")), signature=encode(sig))).encode()

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        global resumed
        assert not any(self.headers.get(k) for k in ("Authorization", "Cookie", "Referer"))
        path = urlsplit(self.path).path
        if path.endswith("/channels/stable"):
            assert "platform=linux-x64" in self.path
            data = envelope()
        elif path.endswith("/launcher"):
            data = json.dumps({"content": {"news": "New build", "notice": "Hello"}}).encode()
        elif path.endswith("/empty"):
            data = b""
        else:
            index = int(path.split("-")[-1])
            data = list(assets.values())[index]
            if damaged:
                data = b"!" + data[1:]
        offset = int(self.headers.get("Range", "bytes=0-")[6:-1])
        self.send_response(206 if offset else 200)
        if offset:
            resumed = True
            self.send_header("Content-Range", "bytes %d-%d/%d" % (offset, len(data)-1, len(data)))
        self.send_header("Content-Length", str(len(data)-offset))
        self.end_headers()
        try:
            for i in range(offset, len(data), 32768):
                self.wfile.write(data[i:i+32768])
                if len(data) > 500000:
                    time.sleep(0.004)
        except (OSError, ssl.SSLError):
            pass

server = http.server.ThreadingHTTPServer(("127.0.0.1", 443), Handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain("tls.crt", "tls.key")
server.socket = context.wrap_socket(server.socket, server_side=True)
threading.Thread(target=server.serve_forever, daemon=True).start()

def command(action, locale):
    return [binary, action, "--config", str(config), "--dir", str(install), "--locale", locale]

def call(action, code="", locale="en"):
    p = subprocess.run(command(action, locale), env=environment, capture_output=True, timeout=25)
    assert not p.stderr, p.stderr
    events = [json.loads(line) for line in p.stdout.splitlines()]
    terminal = events[-1]
    assert all(e["type"]=="progress" for e in events[:-1])
    assert (p.returncode == 0) == (not code) and terminal.get("code", "") == code, terminal
    assert terminal["type"] == ("error" if code else "result")
    return terminal

base = {"Game": b"#!/bin/sh\ntest -z \"$TING_NOT_FOR_GAME\" && echo OK > ran\nsleep 1\n",
        "data/demo": b"first", "empty": b""}
assets = dict(base)
for locale in "en de es it ar zh ja ko fr pl".split():
    assert call("check", locale=locale)["updateAvailable"]
    assert call("news", locale=locale)["news"]["news"] == "New build"
assert not install.exists()
fault = True
call("update", "verification_failed")
fault = False
call("launch", "update_required")
assert call("update")["downloadedFiles"] == 3
assert call("update")["downloadedFiles"] == 0
assert not call("check")["updateAvailable"]
save = install / "player.save"
save.write_bytes(b"my save")
(install / "data/demo").write_bytes(b"wrong")
call("launch", "update_required")
assert call("repair")["downloadedFiles"] == 1
version = 2
assets["data/demo"] = b"next"
damaged = True
call("update", "update_failed")
assert (install / "data/demo").read_bytes() == b"first"
damaged = False
assets["extra"] = b"x" * (8 * 1024 * 1024)
with subprocess.Popen(command("update", "en"), stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=environment) as p:
    for line in p.stdout:
        event = json.loads(line)
        assert event["type"] == "progress"
        if event["bytesDone"] > 200000:
            p.stdin.write(b"pause\n")
            p.stdin.flush()
            time.sleep(0.12)
            assert p.poll() is None
            p.stdin.write(b"resume\n")
            p.stdin.flush()
            time.sleep(0.08)
            p.stdin.write(b"cancel\n")
            p.stdin.flush()
            break
    lines = p.communicate(timeout=10)[0].splitlines()
    assert json.loads(lines[-1])["code"] == "cancelled" and p.returncode != 0
assert (install / "data/demo").read_bytes() == b"first"
assert call("update")["reusedFiles"] >= 2 and resumed
assert (install / "data/demo").read_bytes() == b"next"
version = 1
assets = dict(base)
call("update")
assert (install / "data/demo").read_bytes() == b"first" and not (install / "extra").exists()
assert save.read_bytes() == b"my save"
assert call("launch")["pid"] > 0
call("update", "busy")
time.sleep(1.3)
assert (install / "ran").read_bytes().strip() == b"OK"
assert not call("check")["updateAvailable"]
server.shutdown()
print("PASS actual Linux updater: 10 locales, news, signatures, install, check, repair, failed transfer, pause/resume, cancellation, range, patch, rollback, saves, launch, lock and env")
