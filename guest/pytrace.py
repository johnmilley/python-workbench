"""Run a student's program and record it step by step, for the IDE's Step view.

    python3 /opt/ide/pytrace.py PROGRAM.py [OUT.json]

The program runs normally in the terminal (input() works). For every line it
executes in the student's own files, this records the line, the call stack, each
frame's variables (shown as short, beginner-readable values) and how much output
there was so far. Recording stops after MAX_STEPS steps; the program goes on.
"""
import builtins
import json
import os
import runpy
import sys
import traceback
import types

MAX_STEPS = 2000
MAX_ITEMS = 30
MAX_STR = 120

prog = os.path.abspath(sys.argv[1])
out_path = sys.argv[2] if len(sys.argv) > 2 else "/tmp/ide-trace.json"
workdir = os.path.dirname(prog)
steps = []
output = []          # what the student saw: printed text, prompts and typed answers
truncated = False


def value(v, depth=0):
    """A JSON-friendly view of a value: {"t": type, "r": short repr} plus items for containers."""
    t = type(v).__name__
    try:
        if isinstance(v, (bool, int, float, complex, type(None))):
            return {"t": t, "r": repr(v)}
        if isinstance(v, str):
            r = repr(v)
            return {"t": t, "r": r if len(r) <= MAX_STR else r[:MAX_STR] + "…'"}
        if isinstance(v, (list, tuple, set, frozenset, dict)) and depth < 2:
            items = list(v.items()) if isinstance(v, dict) else list(v)
            more = max(0, len(items) - MAX_ITEMS)
            items = items[:MAX_ITEMS]
            if isinstance(v, dict):
                kids = [[value(k, depth + 1), value(x, depth + 1)] for k, x in items]
            else:
                kids = [value(x, depth + 1) for x in items]
            return {"t": t, "n": len(v), "items": kids, "more": more}
        if isinstance(v, types.FunctionType):
            return {"t": "function", "r": f"function {v.__name__}()"}
        if isinstance(v, type):
            return {"t": "class", "r": f"class {v.__name__}"}
        if isinstance(v, types.ModuleType):
            return {"t": "module", "r": f"module {v.__name__}"}
        if hasattr(v, "__dict__") and depth < 1 and not callable(v):
            fields = {k: value(x, depth + 1) for k, x in list(vars(v).items())[:MAX_ITEMS] if not k.startswith("__")}
            return {"t": t, "r": f"{t} object", "fields": fields}
        r = repr(v)
        return {"t": t, "r": r if len(r) <= MAX_STR else r[:MAX_STR] + "…"}
    except Exception as e:  # a __repr__ that fails
        return {"t": t, "r": f"<{t}: {e.__class__.__name__}>"}


def visible(name, v):
    if name.startswith("__") or name in ("builtins",):
        return False
    if isinstance(v, types.ModuleType):
        return False
    return True


def snapshot(frame, event, arg):
    stack = []
    f = frame
    while f is not None:
        if f.f_code.co_filename.startswith(workdir):
            local = f.f_locals if f.f_code.co_name != "<module>" else {}
            stack.append({
                "func": "main program" if f.f_code.co_name == "<module>" else f.f_code.co_name,
                "file": os.path.relpath(f.f_code.co_filename, workdir),
                "line": f.f_lineno,
                "vars": {k: value(v) for k, v in local.items() if visible(k, v)},
            })
        f = f.f_back
    stack.reverse()
    g = frame.f_globals
    step = {
        "file": os.path.relpath(frame.f_code.co_filename, workdir),
        "line": frame.f_lineno,
        "event": event,
        "stack": stack,
        "globals": {k: value(v) for k, v in g.items() if visible(k, v) and not isinstance(v, types.BuiltinFunctionType)},
        "out": len("".join(output)),
    }
    if event == "return" and frame.f_code.co_name != "<module>":
        step["returned"] = value(arg)
    if event == "exception":
        step["exception"] = f"{arg[0].__name__}: {arg[1]}"
    steps.append(step)


def tracer(frame, event, arg):
    global truncated
    if not frame.f_code.co_filename.startswith(workdir):
        return None  # library code: don't trace inside it
    if event in ("line", "return", "exception"):
        if len(steps) < MAX_STEPS:
            snapshot(frame, event, arg)
        elif not truncated:
            truncated = True
            sys.settrace(None)
            return None
    return tracer


class Tee:
    def __init__(self, real):
        self.real = real

    def write(self, s):
        output.append(s)
        return self.real.write(s)

    def flush(self):
        self.real.flush()

    def __getattr__(self, name):
        return getattr(self.real, name)


_input = builtins.input


def recorded_input(prompt=""):
    # Write the prompt ourselves (so it's recorded once, terminal or not), then read the answer.
    sys.stdout.write(str(prompt))
    sys.stdout.flush()
    sys.settrace(None)  # don't record the time spent waiting
    try:
        answer = _input()
    finally:
        if not truncated:
            sys.settrace(tracer)
    output.append(answer + "\n")
    return answer


error = None
code = 0
sys.stdout = Tee(sys.stdout)
sys.stderr = Tee(sys.stderr)
builtins.input = recorded_input
sys.argv = [prog]
sys.path.insert(0, workdir)
import idechoose  # noqa: E402
idechoose.choose(prog, workdir)
os.chdir(workdir)
sys.settrace(tracer)
try:
    runpy.run_path(prog, run_name="__main__")
except SystemExit as e:
    code = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
except BaseException as e:
    sys.settrace(None)
    tb = traceback.extract_tb(e.__traceback__)
    mine = [f for f in tb if f.filename.startswith(workdir)]
    last = mine[-1] if mine else (tb[-1] if tb else None)
    error = {"type": type(e).__name__, "message": str(e),
             "file": os.path.relpath(last.filename, workdir) if last else None, "line": last.lineno if last else None}
    # The usual traceback, without this recorder's own frames.
    sys.stderr.write("Traceback (most recent call last):\n" + "".join(traceback.format_list(mine or tb)) +
                     "".join(traceback.format_exception_only(type(e), e)))
    code = 1
finally:
    sys.settrace(None)
    sys.stdout.flush()
    with open(out_path, "w") as f:
        json.dump({"program": os.path.relpath(prog, workdir), "steps": steps, "output": "".join(output),
                   "truncated": truncated, "error": error, "code": code}, f)
sys.exit(code)
