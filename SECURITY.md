# Security Policy

## Supported Versions

Security fixes are applied on the latest `main` branch (`0.3.x`).

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for suspected security vulnerabilities involving path traversal, symlink/hardlink escape, memory safety, or privilege escalation.

Instead, report vulnerabilities privately through [GitHub Security Advisories](https://github.com/cccccyccccc/fastZIP/security/advisories/new) with:

- A description of the vulnerability and affected component (Rust core, Tauri IPC, CLI, or installer).
- Minimal reproduction steps or a proof-of-concept archive/command.
- Your OS and FastZIP version / commit SHA.

## Security Design Notes

- **Archive Extraction:** Paths are sanitized to prevent directory traversal outside the target output folder.
- **AMSI Integration:** On Windows, optional scanning (`--scan` / UI toggle) submits extracted file buffers through the Windows Antimalware Scan Interface before writing to disk.
- **External RAR Adapter:** RAR extraction is strictly isolated to the external `unrar.exe` / `rar.exe` executable and fails closed when unavailable.

## Next Generation 自動解凍の制限

自動モードの上限はアーカイブ1件あたり展開データ 8 GiB、エントリ10万件、名前の合計32 MiB、内部パス128階層、再帰展開4段です。再帰内では容量と件数を共有します。新しい自動モードの保護対象には予約名、ADS、相対パス逸脱、リンク、既存出力、Unicode 正規化および大文字小文字の衝突を含みます。SFX を実行して判別する処理はありません。

展開ファイルを番号付きで作業ディレクトリに保存してから出力先に配置します。作業領域と公開先は同一ボリュームです。公開中の I/O 障害では配置済みファイルが残る場合があります。従来の上書きモードや外部アダプターは新しい自動モードと異なる処理経路を使用します。

分割圧縮では既存セットの上書きを拒否し、新しい出力名が必要です。公開時は先頭ボリュームを最後に配置します。単一アーカイブは同一ファイルシステム上のステージング後に置き換えます。
