# savakan-gg

start.gg大会の進行管理を支援するデスクトップアプリです。イベント情報をローカルに保存し、ブラケット運用から配信連携までをまとめて行えます。

## 特長

- **大会運営を一元管理** — start.ggイベントの取り込みに加え、ローカルイベントの作成、試合結果の記録・報告に対応
- **柔軟なブラケット運用** — 複数フェーズ、シングル／ダブルエリミネーション、総当たりに対応
- **配信をサポート** — 試合情報を表示するオーバーレイをカスタマイズし、配信ソフトと連携
- **プレイヤー情報を活用** — アイテムリスト、プレイヤー情報、利用統計、プレイヤーカードを管理
- **運営端末間で連携** — ローカルネットワークで呼び出しや申請・報告を共有
- **データを持ち運び** — スナップショットやアイテムリストをJSONで入出力
- **日本語・英語に対応**

具体的な機能・操作方法は[Wiki](https://github.com/bodyscrap/savakan-gg/wiki)を参照してください。

## はじめ方

### 必要なもの

- start.ggと同期する場合は、対象のtournament / eventがstart.gg上に作成済みで、seedが確定していること
- start.gg APIを利用する場合は、[APIトークン](https://start.gg/admin/profile/developer)

ローカルイベントはアプリ内で作成できます。

### 起動まで

1. アプリを起動し、「スナップショット」画面でAPIトークンを設定します。
2. start.ggのtournamentからeventを取得するか、ローカルイベントを作成します。
3. イベントを選択し、ブラケットやプレイヤー情報を管理します。
4. 必要に応じてオーバーレイやローカルネットワーク連携を利用します。

スナップショットはJSONでエクスポート／インポートでき、別の端末へ移行できます。アプリの設定やイベントデータは端末内に保存されるため、必要に応じてバックアップしてください。

## 技術スタック

- Frontend: React + TypeScript + Vite
- Desktop: Tauri v2
- Backend: Rust
- GraphQL Client: graphql-client
- State / persistence: Tauri file I/O + localStorage

## 開発・起動

Node.js 22.12以上の22系、24系、または26以上と、現行のstable Rustを使用してください。依存関係のバージョンはnpmとCargoのロックファイルで管理します。

```bash
npm ci
npm run tauri dev
```

ビルド確認:

```bash
npm run build
cd src-tauri && cargo check
```

## 実装上の注意

- デスクトップ版ではTauriのdialogプラグインが`window.confirm`を非同期処理に置き換えます。確認が必要な操作は必ず`await window.confirm(...)`で結果を待ち、キャンセル時には削除・上書き・送信などを実行しないでください。
- start.ggのスキーマ変更時は、GraphQL定義と`src-tauri/src/graphql`配下の定義を更新してください。
- ROUND ROBIN、phaseGroup、phase間進出の処理手順は[docs/phase-group-progression.md](docs/phase-group-progression.md)を参照してください。
- Player IDやDQ申請は本人確認のための検証情報として扱い、適切な運用に合わせて利用してください。

## 参考

- アプリ本体: `src/app/App.tsx`
- Rustバックエンド: `src-tauri/src/lib.rs`
- Rustモデル定義: `src-tauri/src/models.rs`
- GraphQL定義: `src-tauri/src/graphql/`
