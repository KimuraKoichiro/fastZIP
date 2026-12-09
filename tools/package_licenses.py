"""Collect notices from the locked Rust workspace and installed frontend packages."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

dest = Path(sys.argv[1])
root = Path(__file__).resolve().parents[1]
metadata = json.loads(subprocess.check_output(
    ["cargo","metadata","--locked","--format-version","1","--filter-platform","x86_64-pc-windows-msvc"],
    cwd=root))
dest.mkdir(parents=True, exist_ok=True)
index = []


def collect(kind, name, version, declared, base, files):
    prefix = Path(kind) / (name.replace("/", "_")+"-"+version)
    count = 0
    for path in files:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 2_000_000:
            continue
        if not path.name.lower().startswith(("license","licence","copying","notice","copyright","ofl.")):
            continue
        target = dest / prefix / path.relative_to(base)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
        count += 1
    index.append(dict(ecosystem=kind, name=name, version=version, license=declared, notice_files=count))


for package in metadata["packages"]:
    if package["source"]:
        base = Path(package["manifest_path"]).parent
        collect("cargo",package["name"],package["version"],package["license"],base,base.rglob("*"))

store = root / "frontend/node_modules/.pnpm"
for manifest in sorted(set(store.glob("*/node_modules/*/package.json")) | set(store.glob("*/node_modules/@*/*/package.json"))):
    base = manifest.parent
    if base.is_symlink() or base.parent.is_symlink():
        continue
    info = json.loads(manifest.read_text(encoding="utf-8"))
    collect("npm",info["name"],info["version"],info.get("license"),base,base.iterdir())

(dest/"inventory.json").write_text(json.dumps(index,ensure_ascii=False,indent=2),encoding="utf-8")
