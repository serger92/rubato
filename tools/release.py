#!/usr/bin/env python3
"""Writes the list of app files and their fingerprints into sw.js. Run before each release.
With --check, only says whether the list is up to date."""
import hashlib, json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FILES = """index.html style.css theme.js app.js pwa.js i18n.js backup.js audio-edit.js manifest.webmanifest
vendor/worker-shim.js vendor/ace.worker.js vendor/lamejs.js fonts/archivo-latin.woff2 fonts/archivo-latin-ext.woff2 examples/examples.json
icons/icon-192.png icons/icon-512.png icons/maskable-512.png icons/apple-touch-icon.png icons/favicon-48.png""".split()

for f in ["app.js", "pwa.js", "backup.js", "audio-edit.js", "i18n.js"]:  # an import missing from the list would break offline use
    for m in re.findall(r'from "\./([^"]+)"', open(os.path.join(ROOT, f), encoding="utf8").read()):
        if m not in FILES: sys.exit(f"{f} imports {m}, which is not in the list in tools/release.py")
got = {f: hashlib.sha256(open(os.path.join(ROOT, f), "rb").read()).hexdigest()[:16] for f in FILES}
path = os.path.join(ROOT, "sw.js")
old = open(path, encoding="utf8").read()
block = "/* files:start */\nconst FILES = " + json.dumps(got, indent=2) + ";\n/* files:end */"
new = re.sub(r"/\* files:start \*/.*?/\* files:end \*/", lambda _: block, old, flags=re.S)
if "--check" in sys.argv: sys.exit(0 if new == old else "sw.js is out of date: run python3 tools/release.py")
open(path, "w", encoding="utf8").write(new)
print("sw.js", "unchanged" if new == old else "updated", f"({len(got)} files)")
