#!/usr/bin/env python3
"""Build single-threaded, SIMD-enabled Stockfish 20 Dev WASM with external NNUE."""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


def die(msg: str, dump_path: Path | None = None) -> None:
    print(f"[build-sf20-dev] ERROR: {msg}", file=sys.stderr)
    if dump_path and dump_path.exists():
        print(f"--- BEGIN {dump_path.name} ---", file=sys.stderr)
        print(dump_path.read_text(encoding="utf-8", errors="replace"), file=sys.stderr)
        print(f"--- END {dump_path.name} ---", file=sys.stderr)
    sys.exit(1)


def find_matching_brace(text: str, open_idx: int) -> int:
    depth = 0
    in_str: str | None = None
    in_line_comment = False
    in_block_comment = False
    i = open_idx
    n = len(text)
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
        elif in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 1
        elif in_str:
            if ch == "\\":
                i += 1
            elif ch == in_str:
                in_str = None
        else:
            if ch == "/" and nxt == "/":
                in_line_comment = True
                i += 1
            elif ch == "/" and nxt == "*":
                in_block_comment = True
                i += 1
            elif ch in ('"', "'"):
                in_str = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return i
        i += 1
    return -1


def replace_method_body(text: str, sig_re: str, new_body: str, label: str, path: Path) -> str:
    m = re.search(sig_re, text, re.MULTILINE | re.DOTALL)
    if not m:
        die(f"Could not find {label} in {path}", path)
    brace_open = text.find("{", m.end() - 1)
    if brace_open < 0:
        die(f"Could not find opening brace for {label} in {path}", path)
    brace_close = find_matching_brace(text, brace_open)
    if brace_close < 0:
        die(f"Could not find closing brace for {label} in {path}", path)
    return text[:brace_open] + "{\n" + new_body.rstrip() + "\n}" + text[brace_close + 1:]


def parse_makefile_sources(makefile_path: Path, src_dir: Path) -> list[Path]:
    raw = makefile_path.read_text(encoding="utf-8")
    joined = re.sub(r"\\\r?\n", " ", raw)
    m = re.search(r"^\s*SRCS\s*[:+]?=\s*(.+)$", joined, re.MULTILINE)
    if not m:
        die("Could not parse SRCS from src/Makefile", makefile_path)
    sources: list[Path] = []
    for tok in m.group(1).split():
        if tok.startswith("$") or not tok.endswith(".cpp"):
            continue
        p = src_dir / tok
        if p.exists():
            sources.append(p)
    if len(sources) < 15:
        die(f"Too few Stockfish .cpp sources parsed ({len(sources)})", makefile_path)
    return sources


def parse_nnue_names(eval_h_path: Path) -> list[str]:
    text = eval_h_path.read_text(encoding="utf-8")
    names = []
    for macro in ("EvalFileDefaultName", "EvalFileDefaultNameBig", "EvalFileDefaultNameSmall"):
        m = re.search(rf'#define\s+{macro}\s+"(nn-[0-9a-f]+\.nnue)"', text)
        if m and m.group(1) not in names:
            names.append(m.group(1))
    if not names:
        names = list(dict.fromkeys(re.findall(r"nn-[0-9a-f]{12}\.nnue", text)))
    if not names:
        die("Could not find default NNUE filename in src/evaluate.h", eval_h_path)
    return names


def download_and_verify_nnue(nnue_name: str, out_dir: Path) -> Path:
    dest = out_dir / nnue_name
    expected_prefix = nnue_name.removeprefix("nn-").removesuffix(".nnue")
    url = f"https://tests.stockfishchess.org/api/nn/{nnue_name}"
    print(f"[build-sf20-dev] Downloading {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "best-cheat-sf20-builder"})
    h = hashlib.sha256()
    with urllib.request.urlopen(req, timeout=180) as resp, dest.open("wb") as fh:
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            fh.write(chunk)
            h.update(chunk)
    digest = h.hexdigest()
    if not digest.startswith(expected_prefix):
        die(f"NNUE SHA-256 mismatch for {nnue_name}: got {digest[:12]}, expected {expected_prefix}")
    print(f"[build-sf20-dev] Verified {nnue_name} ({dest.stat().st_size} bytes, sha256={digest[:12]})")
    return dest


def patch_thread_cpp(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    # Never spawn OS threads in single-threaded WASM builds.
    patched, n_ctor = re.subn(
        r"stdThread\s*\(\s*&Thread::idle_loop\s*,\s*this\s*\)",
        "stdThread()",
        text,
    )
    if n_ctor == 0:
        die("Could not find stdThread(&Thread::idle_loop, this) in src/thread.cpp", path)

    # Guard stdThread.join() when non-joinable.
    patched = re.sub(
        r"(?<!if \(stdThread\.joinable\(\)\) )stdThread\.join\(\)\s*;",
        "if (stdThread.joinable()) stdThread.join();",
        patched,
    )

    # Initialize worker synchronously instead of relying on idle_loop()/custom job thread wakeup.
    m_job = re.search(r"void\s+Thread::run_custom_job\s*\([^)]*?\b([A-Za-z_]\w*)\s*\)\s*\{", patched)
    if m_job:
        jparam = m_job.group(1)
        patched = replace_method_body(
            patched,
            r"void\s+Thread::run_custom_job\s*\([^)]*\)\s*\{",
            f"    if ({jparam}) {jparam}();\n    searching = false;",
            "Thread::run_custom_job",
            path,
        )

    # Run search synchronously on the Web Worker thread.
    patched = replace_method_body(
        patched,
        r"void\s+Thread::start_searching\s*\(\s*\)\s*\{",
        "    assert(worker != nullptr);\n    searching = true;\n    worker->start_searching();\n    searching = false;",
        "Thread::start_searching",
        path,
    )

    # Never wait on a condition variable when start_searching/run_custom_job ran synchronously.
    patched = replace_method_body(
        patched,
        r"void\s+Thread::wait_for_search_finished\s*\(\s*\)(?:\s*const)?\s*\{",
        "    // Single-threaded WASM runs synchronously.",
        "Thread::wait_for_search_finished",
        path,
    )

    # Force ThreadPool::set to allocate at most 1 thread.
    m_set = re.search(r"void\s+ThreadPool::set\s*\([^)]*\)\s*\{", patched)
    if not m_set:
        die("Could not find ThreadPool::set in src/thread.cpp", path)
    brace_open = patched.find("{", m_set.end() - 1)
    m_req = re.search(r"size_t\s+requested\s*=\s*[^;]+;", patched[brace_open:brace_open + 400])
    if m_req:
        start = brace_open + m_req.end()
        patched = patched[:start] + "\n    requested = std::min<size_t>(requested, 1);" + patched[start:]
    else:
        patched = patched[:brace_open + 1] + "\n    if (options.count(\"Threads\")) { /* clamped via ThreadPool::set */ }" + patched[brace_open + 1:]

    # Ensure Thread::Thread constructor constructs worker inline if it used wait_for_search_finished + run_custom_job.
    # Also replace Thread::clear() only if it uses custom jobs (already synchronous above).
    if "wait_for_search_finished();" in patched and "worker = " not in patched:
        print("[build-sf20-dev] Note: Thread::worker assigned via run_custom_job (now synchronous).")

    path.write_text(patched, encoding="utf-8")
    print("[build-sf20-dev] Patched src/thread.cpp for synchronous single-threaded execution.")


def patch_uci_cpp(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    helper = """
#ifdef __EMSCRIPTEN__
#include <cstdlib>
extern "C" char* bc_wait_line(void);
static bool bc_getline(std::string& out) {
    char* line = bc_wait_line();
    if (!line) return false;
    out.assign(line);
    std::free(line);
    return true;
}
#endif
"""
    ns_idx = text.find("namespace Stockfish")
    if ns_idx < 0:
        die("Could not find namespace Stockfish in src/uci.cpp", path)
    text = text[:ns_idx] + helper + "\n" + text[ns_idx:]

    patched, count = re.subn(
        r"if\s*\(\s*cli\.argc\s*==\s*1\s*&&\s*!(?:std::)?getline\s*\(\s*std::cin\s*,\s*cmd\s*\)\s*\)",
        "if (cli.argc == 1 && !bc_getline(cmd))",
        text,
    )
    if count == 0:
        die("Could not find getline(std::cin, cmd) in UCIEngine::loop()", path)
    path.write_text(patched, encoding="utf-8")
    print("[build-sf20-dev] Patched src/uci.cpp to read UCI commands via Asyncify bc_wait_line().")


def patch_search_cpp(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    helper = """
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
extern "C" int bc_yield_and_poll(void);
static double bc_last_yield_ms = 0.0;
#endif
"""
    inc_idx = text.find("namespace Stockfish")
    if inc_idx < 0:
        die("Could not find namespace Stockfish in src/search.cpp", path)
    text = text[:inc_idx] + helper + "\n" + text[inc_idx:]

    pat = re.compile(r"(void\s+SearchManager::check_time\s*\(\s*Search::Worker&\s+(\w+)\s*\)\s*\{[^}]*?callsCnt\s*=\s*[^;]+;)", re.DOTALL)
    m = pat.search(text)
    if not m:
        die("Could not locate callsCnt reset in SearchManager::check_time()", path)
    wname = m.group(2)
    inject = (
        f"\n#ifdef __EMSCRIPTEN__\n"
        f"    double bc_now = emscripten_get_now();\n"
        f"    if (bc_now - bc_last_yield_ms >= 16.0) {{\n"
        f"        bc_last_yield_ms = bc_now;\n"
        f"        if (bc_yield_and_poll())\n"
        f"            {wname}.threads.stop.store(true, std::memory_order_relaxed);\n"
        f"    }}\n"
        f"#endif\n"
    )
    patched = text[:m.end(1)] + inject + text[m.end(1):]
    path.write_text(patched, encoding="utf-8")
    print("[build-sf20-dev] Patched src/search.cpp check_time() with 16ms gated Asyncify yield.")


def patch_engine_threads_option(path: Path) -> None:
    if not path.exists():
        return
    text = path.read_text(encoding="utf-8")
    patched, count = re.subn(
        r'options\.add\s*\(\s*"Threads"\s*,\s*Option\s*\(\s*1\s*,\s*1\s*,\s*[^,)]+',
        'options.add("Threads", Option(1, 1, 1',
        text,
    )
    if count:
        path.write_text(patched, encoding="utf-8")
        print(f"[build-sf20-dev] Clamped UCI Threads option max to 1 in {path.name}.")


def main() -> None:
    sf_dir = Path(os.environ.get("SF_DIR", "stockfish")).resolve()
    out_dir = Path(os.environ.get("OUT_DIR", "out")).resolve()
    lib_js = Path(os.environ.get("LIB_JS", "scripts/sf20-dev-library.js")).resolve()
    src_dir = sf_dir / "src"
    if not src_dir.is_dir():
        die(f"Stockfish src directory missing: {src_dir}")
    if not lib_js.is_file():
        die(f"Emscripten JS library missing: {lib_js}")
    out_dir.mkdir(parents=True, exist_ok=True)

    sf_commit = subprocess.check_output(["git", "-C", str(sf_dir), "rev-parse", "HEAD"], text=True).strip()
    nnue_names = parse_nnue_names(src_dir / "evaluate.h")
    print(f"[build-sf20-dev] Stockfish commit={sf_commit}, NNUE={nnue_names}")

    nnue_paths = [download_and_verify_nnue(name, out_dir) for name in nnue_names]
    sources = parse_makefile_sources(src_dir / "Makefile", src_dir)
    print(f"[build-sf20-dev] Compiling {len(sources)} C++ sources with em++ ...")

    patch_thread_cpp(src_dir / "thread.cpp")
    patch_uci_cpp(src_dir / "uci.cpp")
    patch_search_cpp(src_dir / "search.cpp")
    patch_engine_threads_option(src_dir / "engine.cpp")

    js_out = out_dir / "sf20-dev-single.js"
    cmd = [
        "em++",
        "-O3",
        "-DNDEBUG",
        "-std=c++17",
        "-fno-exceptions",
        "-Wno-c++26-extensions",
        "-Wno-c23-extensions",
        "-Wno-unused-command-line-argument",
        "-msimd128",
        "-DIS_64BIT",
        "-DNO_PREFETCH",
        "-DUSE_POPCNT",
        "-DNNUE_EMBEDDING_OFF",
        f"-I{src_dir}",
        *[str(p) for p in sources],
        "--js-library", str(lib_js),
        "-sMODULARIZE=1",
        "-sEXPORT_NAME=createSf20Dev",
        "-sENVIRONMENT=web,worker,node",
        "-sFILESYSTEM=1",
        "-sFORCE_FILESYSTEM=1",
        "-sALLOW_MEMORY_GROWTH=1",
        "-sINITIAL_MEMORY=67108864",
        "-sMAXIMUM_MEMORY=2147483648",
        "-sSTACK_SIZE=16777216",
        "-sASYNCIFY=1",
        "-sASYNCIFY_STACK_SIZE=1048576",
        '-sASYNCIFY_IMPORTS=["bc_wait_line","bc_yield_and_poll"]',
        '-sEXPORTED_RUNTIME_METHODS=["FS","callMain","UTF8ToString","stringToUTF8","lengthBytesUTF8"]',
        '-sEXPORTED_FUNCTIONS=["_main","_malloc","_free"]',
        "-o", str(js_out),
    ]
    subprocess.run(cmd, check=True)

    primary_nnue = nnue_paths[0]
    wasm_out = out_dir / "sf20-dev-single.wasm"
    manifest = {
        "schema": 1,
        "engine": "sf20_dev_single",
        "stockfishCommit": sf_commit,
        "builtAt": datetime.now(timezone.utc).isoformat(),
        "jsFile": js_out.name,
        "jsBytes": js_out.stat().st_size,
        "wasmFile": wasm_out.name,
        "wasmBytes": wasm_out.stat().st_size,
        "nnueFile": primary_nnue.name,
        "nnueBytes": primary_nnue.stat().st_size,
        "nnueUrl": f"https://tests.stockfishchess.org/api/nn/{primary_nnue.name}",
        "nnueFiles": [
            {
                "name": p.name,
                "bytes": p.stat().st_size,
                "url": f"https://tests.stockfishchess.org/api/nn/{p.name}",
            }
            for p in nnue_paths
        ],
    }
    (out_dir / "sf20-dev-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"[build-sf20-dev] Built {js_out.name} ({js_out.stat().st_size} B) + {wasm_out.name} ({wasm_out.stat().st_size} B)")


if __name__ == "__main__":
    main()