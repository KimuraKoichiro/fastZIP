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

## 再開時チェックポイント

正式な公開フォーク KimuraKoichiro/fastZIP を確認。origin に開発ブランチを Push し、同フォーク内に PR #1 を作成した。上流との差分を維持している。

上流 CLI 回帰テストは Linux で 66/66 成功。改修後の CLI 回帰テストも 66/66 成功。公開 CLI の受け入れテストは明示的な再帰展開を含め 15/15 成功（後続変更の再検証が必要）。Tauri フロントエンドは TypeScript と Vite のビルドに成功。Windows GNU/LLVM ターゲットで CLI のクロスビルドを確認。Windows 11 実機の操作、メニュー遅延、RWM との同時動作は未検証。

新規実装には入力内容判定、ここ／フォルダ解凍、連番フォルダ、通常と再帰の分離、CPIO newc/crc、ディレクトリハンドルを使用した出力処理、形式別能力表、Windows COM DLL、別プロセスの進捗・パスワード入力、静的メニュー用ランチャーを含む。配布前に最新コミットでの Windows CI と生成パッケージの確認が必要。

## 0.4.0-alpha.1 検証

配布候補 3b5862e を Push。FastZIP の SFX は実行せずフッターで範囲を限定して解凍する。ハッシュ機能は CRC32、MD5、SHA-1、SHA-256、SHA-512、BLAKE3 を実装。Linux の CLI 受け入れテスト 21 件と Windows x64 GNU/LLVM のターゲット検査に成功。最新の Windows MSVC 配布候補は Actions run 48267021278。旧コミット e9aa69d は Windows MSVC の Release ビルドと配布物生成に成功したが、最新版の公開判定には後続の CI が必要。

SFX 判別の先読み後に通常アーカイブのファイルハンドルを巻き戻す修正を追加。先読みが従来の GZIP 系の処理に影響したため、改修後の回帰テストを再実行する。
