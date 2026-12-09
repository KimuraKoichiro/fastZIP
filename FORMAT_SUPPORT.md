# 対応形式

実行中のバックエンドの能力は `fastzip-cli formats --json` で取得できます。

| 形式 | 圧縮 | 自動解凍2モード | 備考 |
| --- | --- | --- | --- |
| ZIP、7z | 可 | 可 | ZIP64 は ZIP バックエンド。ZIP 内の APK/JAR 等は ZIP として扱う |
| TAR、TAR.GZ、TAR.BZ2、TAR.XZ、TAR.ZST、TAR.LZ4 | 可 | 可 | TAR のヘッダーチェックサムを検証。リンク・特殊エントリは自動解凍で拒否 |
| GZIP、BZIP2、XZ、Zstandard、LZ4 | 可 | 可 | 単一ストリーム |
| CPIO newc/crc | — | 可 | 通常ファイルとディレクトリ。CRC 形式では内容のバイト和を検証 |
| ISO 9660 | — | — | 上流の一覧・指定先解凍 |
| WIM | — | — | イメージ情報の閲覧のみ |
| RAR/RAR5 | — | — | マジック判定。従来の一覧・解凍・検査には明示的な絶対パスまたは所定の場所の RAR アダプターが必要 |

TAR.LZMA、単独 LZMA、CPIO odc、LHA、CAB、AR、DEB、RPM、MSI、XAR、Compress、SFX の汎用オフセット走査はこの開発版の対応表に含みません。ZIP64 の 4 GiB 超データ、分割アーカイブの全組み合わせ、空 TAR の判別は検証対象として残っています。
