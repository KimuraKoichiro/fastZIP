"""Invoke the DLL's two COM commands against a Windows Shell multi-selection."""
import gzip
from pathlib import Path
import subprocess
import tempfile
import time

release = Path("target/release").resolve()
example = release / "examples/check_commands.exe"
for mode in ("here", "folder"):
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        paths = []
        for name in ("更新 ファイル", "firmware.bin"):
            path = root/name
            path.write_bytes(gzip.compress(b"from shell"))
            paths.append(path)
        subprocess.run([example, release/"fastzip_shell.dll", mode, *paths], check=True, timeout=20)
        outputs = [root/"更新 ファイル.out", root/"firmware"]
        if mode == "folder":
            outputs = [root/"更新 ファイル (1)"/"更新 ファイル.out", root/"firmware"/"firmware"]
        deadline = time.monotonic() + 20
        while not all(p.is_file() for p in outputs) and time.monotonic() < deadline:
            time.sleep(.05)
        assert all(p.read_bytes() == b"from shell" for p in outputs)
        assert all(gzip.decompress(p.read_bytes()) == b"from shell" for p in paths)
