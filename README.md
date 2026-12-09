# FastZIP Next Generation

Windows 向けの FastZIP 0.4.0-alpha.1 開発版です。ファイル名を変更せず、エクスプローラー、GUI、CLI からアーカイブを解凍できます。上流の Rust エンジンと Tauri 2 の GUI を継承しています。[上流 FastZIP](https://github.com/cccccyccccc/fastZIP) ・ [English](README.en.md)

## 2種類の自動解凍

| 操作 | backup.tar.gz の解凍先 |
| --- | --- |
| 自動判別してここに解凍 | 元ファイルの隣に bin/app、config/settings.ini などを配置 |
| 自動判別してフォルダに解凍 | 新しい backup フォルダ内に同じ構造で配置 |

内部に同名のルートフォルダがあっても保持します。拡張子なしの UPDATE は元ファイルを残し、UPDATE (1) に解凍します。名前が使用中なら UPDATE (2) へ進みます。firmware.bin の実体が TAR.GZ なら中間 TAR を残さず解凍します。自動解凍では既存ファイルとの衝突をエラーとして表示します。

## ダウンロードとインストール

[このフォークの Releases](https://github.com/KimuraKoichiro/fastZIP/releases) で配布版と SHA256SUMS.txt を確認できます。Setup はユーザー単位のインストーラーです。Portable は全ファイルを同じフォルダに解凍して fastzip.exe を起動します。未署名の開発版です。Windows 11 新メニューの登録条件と従来メニューの登録・解除はビルドガイドに記載しています。[ビルドとインストール](BUILD.md)

## CLI

```powershell
fastzip-cli detect firmware.bin --json
fastzip-cli extract UPDATE --here
fastzip-cli extract backup.tar.gz firmware.bin --to-folder
fastzip-cli extract archive.zip --recursive
fastzip-cli compress .\source --format zip --output backup.zip
fastzip-cli list backup.zip
fastzip-cli test backup.zip
fastzip-cli checksum firmware.bin --algo sha256
fastzip-cli formats --json
```

自動解凍は ZIP、7z、TAR、GZIP、BZIP2、XZ、Zstandard、LZ4、各ストリームで圧縮した TAR、SVR4 CPIO に対応します。暗号化 ZIP・7z の CLI 入力には --password-stdin を使用できます。通常解凍では内部の別アーカイブをファイルとして保持します。[形式別の対応範囲](FORMAT_SUPPORT.md)

## 検証状況

Windows 11 の Explorer と RustWindowsMenu の実機表示は未検証です。Windows CI の対象、受け入れテスト結果、既知の制限を検証記録に記載しています。[検証記録](TEST_REPORT.md) ・ [設計と互換性調査](ARCHITECTURE.md) ・ [開発状況](DEVELOPMENT_STATUS.md)

GPL-3.0。上流の履歴と著作権表示を保持しています。[ライセンス](LICENSE) ・ [依存コンポーネント](THIRD_PARTY_LICENSES.md)
