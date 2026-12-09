FastZIP Next Generation の未署名プレビュー版です。拡張子なしの UPDATE や独自拡張子の firmware.bin を内容から判定できます。「ここに解凍」は元ファイルの隣、「フォルダに解凍」は複合拡張子を除いた新規フォルダへ展開します。内部のフォルダ構造と元データを保持します。

ZIP、7z、TAR 系、GZIP、BZIP2、XZ、Zstandard、LZ4、CPIO newc/crc に対応。Windows の従来メニュー、開発者モード向けの IExplorerCommand 登録、CLI、Tauri GUI から利用できます。自動解凍はファイル数・容量・再帰深度を制限し、既存ファイルとの衝突を拒否します。

インストーラーを実行するか、Portable ZIP 全体を同じフォルダに解凍してください。CLI ZIP はコマンドライン専用です。配布ファイルの SHA-256 は SHA256SUMS.txt に収録しています。

ハードリンク非対応の出力先では自動解凍できません。Windows 11 実機の新メニュー、RustWindowsMenu 有効時の操作、高 DPI・ダークモード表示、UNC での遅延は未検証です。署名済み MSIX は含みません。詳細は BUILD.md、FORMAT_SUPPORT.md、TEST_REPORT.md を参照してください。
