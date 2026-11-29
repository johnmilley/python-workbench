"""Run a student's program as `python3 PROGRAM.py` would, for the IDE's Run button.

    python3 /opt/ide/run.py PROGRAM.py

The difference: if it crashes, the traceback starts at the student's code (this
wrapper's frames are left out; Python's own formatting, with its ^^^ markers,
is kept), and the error is also saved to /tmp/ide-error.json for the editor.
"""
import json
import os
import runpy
import sys
import traceback

import idechoose  # /opt/ide, next to this file

prog = os.path.abspath(sys.argv[1])
workdir = os.path.dirname(prog)
ERR = "/tmp/ide-error.json"


def save(e, file, line, col=None):
    try:
        with open(ERR, "w") as f:
            json.dump({"type": type(e).__name__, "message": str(e) if not isinstance(e, SyntaxError) else (e.msg or str(e)),
                       "file": os.path.relpath(file, workdir) if file else None, "line": line, "col": col}, f)
    except OSError:
        pass


def hook(etype, e, tb):
    # Skip this wrapper's and runpy's frames: start at the first frame in the student's folder.
    while tb is not None and not tb.tb_frame.f_code.co_filename.startswith(workdir):
        tb = tb.tb_next
    sys.stderr.flush()
    traceback.print_exception(etype, e, tb)
    if isinstance(e, SyntaxError) and e.filename:
        save(e, e.filename, e.lineno, e.offset)
        return
    last = None
    for frame, lineno in traceback.walk_tb(tb):
        if frame.f_code.co_filename.startswith(workdir):
            last = (frame.f_code.co_filename, lineno)
    save(e, last[0] if last else None, last[1] if last else None)


try:
    os.remove(ERR)
except OSError:
    pass
sys.excepthook = hook
sys.argv = [prog] + sys.argv[2:]
sys.path[0] = workdir
idechoose.choose(prog, workdir)
os.chdir(workdir)
runpy.run_path(prog, run_name="__main__")
