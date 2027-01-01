# BountyDesk

BountyDesk is a Windows 11 app for managing bug bounty programs, findings, and payouts. Your data stays on your device. No account required.

![BountyDesk dashboard](docs/overview.png)

## Features

- Track program scope, exclusions, and disclosure policies.
- Move findings through a customizable board from discovery to payout.
- Keep Markdown notes with version history and attach evidence up to 25 MB per file.
- Track pending and confirmed rewards by currency.
- Preview and redact reports before exporting to Markdown, JSON, or PDF.

![Findings board](docs/board.png)

## Build from source

Install Node.js 22.12+ with npm, Rust stable with the Windows MSVC toolchain, Visual Studio C++ Build Tools with the Windows SDK, and WebView2. See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
npm ci
npm run tauri -- dev
```

To build the Windows installer, run `npm run tauri -- build --bundles nsis`. The installer is saved in `src-tauri/target/release/bundle/nsis/` by default.

## Data and backups

The desktop app stores records and attachments in an **unencrypted local SQLite database**. Create encrypted backups in Settings. Restoring a backup replaces the entire workspace.

The browser version (`npm run dev`) stores data separately. Clearing site data deletes the browser workspace.

## License

[MIT](LICENSE) · Copyright WQZX. Geist and Geist Mono are distributed under SIL OFL 1.1. Lucide uses ISC and MIT licensing. Third-party dependencies retain their respective licenses.
