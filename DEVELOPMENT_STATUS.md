# FastZIP Next Generation 開発記録

上流は cccccyccccc/fastZIP の 682acba（0.3.0、GPL-3.0）、互換性調査対象は RustWindowsMenu の c6db342（0.4.2、MIT）。上流の Tauri 2、Rust CLI、Inno Setup、言語リソースを継承する。

1. 準備 — 履歴付き取得済み。GitHub CLI の認証名は KimuraKoichiro。フォーク作成 API は HTTP 403 Resource not accessible by integration。フォーク先の照会は HTTP 404。
2. コア — 拡張子依存の ArchiveFormat::detect と内部ルートを省く既存の出力先推定を確認。新モードでは内容判定と安全な出力先の確保が必要。
3. 多形式 — 上流には Rust コーデック、RAR 外部アダプタ、日本語 CP932 選択がある。新モードでの個別検証が必要。
4. Windows — 既存インストーラーは従来の静的レジストリ verb を使用。RustWindowsMenu の rwm-core/src/shell.rs と rwm-cli/src/menu_cache.rs では選択とクリップボードの状態をキャッシュキーに使用。実機未検証。
5. GUI — Tauri と既存フロントエンドを保持。新モードの接続、進捗と設定の検証が必要。
6. 品質 — クリーンな上流での CLI テストを開始。Windows 11 の実機はこの Linux 環境にない。
7. 配布 — Windows ビルド、パッケージ、チェックサム未確認。
8. 公開 — Fork 権限が必要。Push、Actions、Release 未実施。
