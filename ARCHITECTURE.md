# 自動解凍の処理経路

Explorer の新メニューはパッケージマニフェストでファイル・ディレクトリ用の IExplorerCommand を登録します。ファイル用は2つの解凍、開く、ZIP・7z 圧縮の順で子コマンドを列挙します。ディレクトリ用は圧縮操作を列挙します。GetState は選択配列の有無を確認し、アーカイブを開きません。Invoke は IShellItemArray のファイルシステムパスを UTF-16 の長さ付き配列にし、子プロセスの標準入力パイプに渡します。シェル DLL はアーカイブライブラリに依存しません。従来の静的 verb は選択ごとにウィンドウを持たない fastzip-action を呼び出します。

GUI の Tauri コマンド、シェルワーカー、CLI の自動モードは src/archive/auto_extract.rs を使用します。probe.rs がヘッダーを調べ、外側のストリームを限定的に解凍して TAR チェックサムを検証します。capabilities.rs は GUI の自動解凍ボタンと CLI の形式表に使われます。

解凍データは出力先と同じファイルシステムの一時ディレクトリに数値名で保存します。全エントリを読み終えてパス名の衝突を調べてから公開します。子ディレクトリをハンドル相対で開き、既存のリンクをたどりません。完成したファイルは上書きできないハードリンク操作で配置します。この方式には NTFS などハードリンク対応の出力先が必要です。公開途中の I/O エラーでは配置済みの完全なファイルが残る場合があります。

RustWindowsMenu v0.4.2（c6db342）の rwm-core/src/shell.rs は Shell の QueryContextMenu で HMENU を組み立て、GetMenuItemInfoW でラベルや階層を取得し、InvokeCommand で実行します。rwm-cli/src/menu_cache.rs は選択キー、クリップボードのシーケンス、TTL と LRU を用います。FastZIP はメニュー描画時に形式判定結果をキャッシュしません。実際の選択受け渡し、アイコン表示、登録更新後の再表示は RustWindowsMenu を導入した Windows 11 上で確認する必要があります。
