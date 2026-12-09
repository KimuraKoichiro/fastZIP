# ビルドとインストール

Windows x64 ネイティブ版のビルドには Visual Studio C++ Build Tools、Windows SDK、Rust stable (MSVC)、Node.js 22、pnpm 10、Python 3、Inno Setup 6 が必要です。GUI には WebView2 ランタイムを使用します。CLI の圧縮・解凍はオフラインで動作します。

リポジトリのルートで次を実行します。

```powershell
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build
cargo build --locked --release --workspace
python tools/tests/auto_extract.py target/release/fastzip-cli.exe
./installer/Package-Next.ps1
```

生成先は `dist/next/` です。Setup はユーザー単位でインストールできます。ポータブル版は ZIP 全体を同じフォルダに展開します。ポータブル版の起動だけでシェル登録は行いません。

従来メニューの登録・解除は、ポータブル版のフォルダで `fastzip-cli shell install`、`fastzip-cli shell uninstall` を実行します。新メニューの登録は Windows 11 上で `./Register-FastZIPMenu.ps1`、解除は `./Register-FastZIPMenu.ps1 -Uninstall` です。未署名の開発パッケージの登録には、開発者モードとローカルポリシーの許可が必要です。スクリプトはこれらの設定を変更しません。

Linux でコアだけを開発する場合は以下を使います。

```sh
cargo build --locked -p fastzip --no-default-features --bin fastzip-cli
cargo test --locked -p fastzip --no-default-features --bin fastzip-cli
python3 tools/tests/auto_extract.py target/debug/fastzip-cli
```

GUI を含む Linux ビルドに必要な GTK/WebKit パッケージは既存の CI ワークフローに記載しています。
