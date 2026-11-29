"""Keep the workspace in the guest (~/work) in step with the copy the page keeps.

    sync.py list                    JSON: {path: [mtime_ns, size]} for every file under ~/work
    sync.py get PATH...             JSON: {path: base64 content}
    sync.py put < JSON              write {path: base64 content}; null deletes. Prints `list` after.
    sync.py rm PATH...              delete files or folders

Paths are relative to ~/work and never leave it.
"""
import base64
import json
import os
import shutil
import sys

ROOT = os.path.realpath(os.path.expanduser("~/work"))
SKIP_DIRS = {"__pycache__", ".git", ".venv", "node_modules"}
MAX_FILE = 8 << 20


def safe(rel):
    p = os.path.realpath(os.path.join(ROOT, rel))
    if p != ROOT and not p.startswith(ROOT + os.sep):
        raise ValueError(f"outside the workspace: {rel}")
    return p


def listing():
    out = {}
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        for f in files:
            p = os.path.join(d, f)
            try:
                st = os.stat(p)
            except OSError:
                continue
            if st.st_size <= MAX_FILE:
                out[os.path.relpath(p, ROOT)] = [st.st_mtime_ns, st.st_size]
        if d != ROOT and not files and not dirs:
            out[os.path.relpath(d, ROOT) + "/"] = [0, 0]  # an empty folder
    return out


def main():
    os.makedirs(ROOT, exist_ok=True)
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "list":
        print(json.dumps(listing()))
    elif cmd == "get":
        out = {}
        for rel in args:
            try:
                with open(safe(rel), "rb") as f:
                    out[rel] = base64.b64encode(f.read()).decode()
            except OSError:
                out[rel] = None
        print(json.dumps(out))
    elif cmd == "put":
        for rel, data in json.load(sys.stdin).items():
            p = safe(rel)
            if rel.endswith("/"):
                os.makedirs(p, exist_ok=True) if data is not None else shutil.rmtree(p, ignore_errors=True)
            elif data is None:
                if os.path.isdir(p):
                    shutil.rmtree(p, ignore_errors=True)
                elif os.path.exists(p):
                    os.remove(p)
            else:
                os.makedirs(os.path.dirname(p), exist_ok=True)
                with open(p, "wb") as f:
                    f.write(base64.b64decode(data))
        print(json.dumps(listing()))
    elif cmd == "rm":
        for rel in args:
            p = safe(rel)
            shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else (os.path.exists(p) and os.remove(p))
        print(json.dumps(listing()))


if __name__ == "__main__":
    main()
