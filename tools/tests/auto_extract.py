"""Public CLI acceptance tests. Run with python tools/tests/auto_extract.py path/to/fastzip-cli."""
import gzip
import hashlib
import io
import json
from pathlib import Path
import os
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile

CLI = Path(sys.argv.pop(1)).resolve()


class AutoExtract(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.entries = {"bin/app": b"123", "config/settings.ini": b"cfg", "version.txt": b"1"}

    def cli(self, *args, ok=True):
        result = subprocess.run([CLI, *args], capture_output=True, timeout=30)
        self.assertEqual(result.returncode == 0, ok, result.stderr.decode(errors="replace"))
        return result.stdout

    def zip(self, name="UPDATE", entries=None):
        path = self.root / name
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
            for key, value in (entries or self.entries).items():
                archive.writestr(key, value)
        return path

    def tar(self, name="backup.tar.gz", entries=None):
        path = self.root / name
        with tarfile.open(path, "w:gz") as archive:
            for key, value in (entries or self.entries).items():
                item = tarfile.TarInfo(key)
                item.size = len(value)
                archive.addfile(item, io.BytesIO(value))
        return path

    def verify(self, folder):
        for key, value in self.entries.items():
            self.assertEqual((folder/key).read_bytes(), value)

    def extract(self, path, flag, **kwargs):
        before = hashlib.sha256(path.read_bytes()).digest()
        self.cli("extract", path, "--auto", flag, **kwargs)
        self.assertEqual(hashlib.sha256(path.read_bytes()).digest(), before)

    def test_001_extensionless_zip(self):
        path = self.zip()
        self.assertEqual(json.loads(self.cli("detect", path, "--json"))["format"], "zip")
        self.extract(path, "--here")
        self.verify(self.root)

    def test_002_firmware(self):
        path = self.tar("firmware.bin")
        self.assertEqual(json.loads(self.cli("detect", path, "--json"))["format"], "tar_gz")
        self.extract(path, "--to-folder")
        self.verify(self.root/"firmware")
        self.assertFalse(list(self.root.rglob("*.tar")))

    def test_003_wrong_suffix(self):
        path = self.root/"sample.zip"
        path.write_bytes(gzip.compress(b"single"))
        self.extract(path, "--here")
        self.assertEqual((self.root/"sample").read_bytes(), b"single")

    def test_004_here(self):
        self.extract(self.tar(), "--here")
        self.verify(self.root)
        self.assertFalse((self.root/"backup").exists())

    def test_005_folder(self):
        self.extract(self.tar(), "--to-folder")
        self.verify(self.root/"backup")
        self.assertFalse((self.root/"backup.tar").exists())

    def test_006_extensionless_folder(self):
        self.extract(self.zip(), "--to-folder")
        self.verify(self.root/"UPDATE (1)")

    def test_007_collision(self):
        keep = self.root/"UPDATE (1)"
        keep.mkdir()
        self.extract(self.zip(), "--to-folder")
        self.verify(self.root/"UPDATE (2)")
        self.assertEqual(list(keep.iterdir()), [])

    def test_008_internal_root(self):
        self.extract(self.zip("work.zip", {"work/日本語.txt":b"ok"}), "--to-folder")
        self.assertEqual((self.root/"work/work/日本語.txt").read_bytes(), b"ok")

    def test_009_nested_zip(self):
        nested = self.zip().read_bytes()
        self.extract(self.tar(entries={"inner.zip":nested}), "--to-folder")
        self.assertEqual((self.root/"backup/inner.zip").read_bytes(), nested)
        self.assertEqual(len(list((self.root/"backup").iterdir())), 1)

    def test_009_explicit_recursion(self):
        nested = self.zip().read_bytes()
        self.cli("extract", self.tar(entries={"inner.zip":nested}), "--recursive")
        self.verify(self.root/"backup/inner")

    def test_010_unknown(self):
        path = self.root/"fake.zip"
        path.write_bytes(b"unknown file")
        self.extract(path, "--to-folder", ok=False)
        self.assertEqual(list(self.root.iterdir()), [path])

    def test_mode_conflict(self):
        self.cli("extract", self.zip(), "--here", "--to-folder", ok=False)

    def test_reserved_names(self):
        for name in ["NUL.txt", "good:stream", "../outside", "D:/outside", "/absolute"]:
            with self.subTest(name=name):
                self.extract(self.zip(entries={name:b"x"}), "--to-folder", ok=False)

    def test_existing_file(self):
        dest = self.root/"version.txt"
        dest.write_bytes(b"keep")
        self.extract(self.zip(), "--here", ok=False)
        self.assertEqual(dest.read_bytes(), b"keep")

    def test_all_writable_formats(self):
        src = self.root/"日本語.txt"
        src.write_bytes(b"hello from FastZIP" * 200)
        for ext in ("zip","7z","tar","tar.gz","tar.bz2","tar.xz","tar.zst","tar.lz4","gz","bz2","xz","zst","lz4"):
            with self.subTest(ext=ext):
                dest = self.root/ext
                dest.mkdir()
                archive = dest/("input."+ext)
                self.cli("compress", src, "--output", archive)
                renamed = dest/"wrong.dat"
                archive.rename(renamed)
                self.extract(renamed, "--to-folder")
                files = [p for p in (dest/"wrong").rglob("*") if p.is_file()]
                self.assertEqual([p.read_bytes() for p in files], [src.read_bytes()])

    def test_cpio_newc_and_crc(self):
        def record(name, data, crc):
            raw_name = name.encode() + bytes(1)
            fields = [1, 0o100644, 0, 0, 1, 0, len(data), 0, 0, 0, 0, len(raw_name), sum(data) if crc else 0]
            head = (b"070702" if crc else b"070701") + "".join(f"{n:08x}" for n in fields).encode() + raw_name
            return head + bytes(-len(head)%4) + data + bytes(-len(data)%4)
        for flag in (True, False):
            with self.subTest(crc=flag):
                path = self.root/f"{flag}.pkg"
                path.write_bytes(record("etc/config", b"value", flag)+record("TRAILER!!!", b"", flag))
                self.cli("list", path)
                self.cli("test", path)
                self.extract(path, "--to-folder")
                self.assertEqual((self.root/str(flag)/"etc/config").read_bytes(), b"value")

    def test_collision_before_publish(self):
        for alternate in ("FILE.txt","e\u0301.txt"):
            first = "file.txt" if alternate.isascii() else "é.txt"
            path = self.zip(entries={first:b"one", alternate:b"two"})
            self.extract(path, "--to-folder", ok=False)
            self.assertEqual(list(self.root.iterdir()), [path])

    def test_linked_output_directory(self):
        outside = self.root/"other"
        outside.mkdir()
        link = self.root/"bin"
        try:
            link.symlink_to(outside, target_is_directory=True)
        except OSError:
            if os.name != "nt":
                raise
            subprocess.run(["cmd", "/d", "/c", "mklink", "/J", str(link), str(outside)], check=True)
        self.extract(self.zip(), "--here", ok=False)
        self.assertEqual(list(outside.iterdir()), [])

    def test_fastzip_self_extractor_payload(self):
        archive = self.zip().read_bytes()
        path = self.root/"firmware.exe"
        path.write_bytes(b"MZ"+bytes(138)+archive+b"FSTZPSFX"+bytes(4)+len(archive).to_bytes(8,"little"))
        self.extract(path, "--to-folder")
        self.verify(self.root/"firmware")

    def test_password_stdin(self):
        src = self.root/"input"
        src.write_bytes(b"protected")
        for fmt in ("zip", "7z"):
            path = self.root/("locked."+fmt)
            self.cli("compress",src,"--output",path,"--password","test-only")
            result = subprocess.run([CLI,"extract",path,"--to-folder","--password-stdin"],
                                    input=b"test-only\n",capture_output=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stderr)
            dest = "locked" if fmt=="zip" else "locked (1)"
            self.assertEqual((self.root/dest/"input").read_bytes(),b"protected")

    def test_truncated_stream(self):
        path = self.tar()
        path.write_bytes(path.read_bytes()[:-5])
        self.extract(path, "--to-folder", ok=False)
        self.assertEqual(list(self.root.iterdir()), [path])


if __name__ == "__main__":
    unittest.main()
