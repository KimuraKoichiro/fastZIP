# 検証記録

上流 682acba と開発版で Linux CLI の単体テストを実行し、いずれも 66 件が成功しました。公開 CLI を呼ぶ Python テストでは TEST-001〜010、明示的なネスト解凍、競合、予約名、リンク先、破損、パスワード標準入力、CPIO newc/crc、13 種類の書き込み形式の往復を含む 20 件が成功しました。テストは一時領域にその都度生成したアーカイブを使用します。

Windows x64 MSVC では初期コミット e9aa69d の Release ビルド、当時の CLI テスト、インストーラー・ポータブル・CLI ZIP の生成とアップロードを確認しました。これは Windows 11 Explorer の動作確認ではありません。[初期ビルド](https://github.com/KimuraKoichiro/fastZIP/actions/runs/48262268267)

初回 Linux ワークスペース CI でテスト用 ZIP が2バイトの `PK` しか持たず、内容判定の導入後に起動引数テストが失敗しました。テストデータを有効な空 ZIP の終端レコードに変更しました。

Windows 11 実機、RustWindowsMenu、UNC、4 GiB 超、実際のディスク枯渇、Windows の操作画面のスクリーンショットは未検証です。Explorer 全体のコールド・ウォーム遅延は未測定です。COM メソッドの計測と Explorer の表示速度は別々に扱います。
