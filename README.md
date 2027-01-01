# BountyDesk

A local-first Windows 11 workspace for organizing authorized research. Built by [WQZX](https://github.com/wqzx0) with Tauri 2, Rust, SQLite, React, TypeScript, Tailwind CSS, Zustand, Lucide and Recharts.

![Overview with fictional programs, reports and rewards](docs/overview.png)

## Workflow

1. **Programs** records the platform, URL, authorized scope, exclusions, restrictions, disclosure policy, reward range, notes and tags. Archive programs to retain their history. Create research projects under a program.
2. **Findings** stores your own report text, severity, CVSS vector and score, CWE, component, submission date and reward. Save a finding or note before attaching files. The app records CVSS values you enter.
3. **Board** supports dragging findings by their handles or changing status in the editor. Rename the eight built-in stages and add custom columns in Settings. Built-in stage identities remain stable for reporting.
4. **Notes** supports Markdown, checklists, code blocks, named folders, full-text search and restoration of previous versions. Changes to an existing note preserve its prior text and title.
5. **Evidence** stores local attachments up to 25 MB per file. Select an image to preview it or use the download control to save a copy.
6. **Earnings** separates confirmed and pending rewards by currency. Select a currency before viewing totals and charts. Confirmed amounts use confirmation dates. Pending amounts use submission dates. CSV includes the original currency on each row.
7. **Export report** previews Markdown, JSON or a raster PDF. Edit the report template in Settings. Redaction supports literal phrases and common email, IP and secret patterns. Review the output before sharing. Files stay local and the report lists attachment names.

![Board with fictional findings](docs/board.png)

## Install on Windows 11

Run the x64 NSIS installer and launch BountyDesk from the Start menu. The installer targets the current user. Windows needs Microsoft Edge WebView2 Runtime. The application opens with an empty workspace. The screenshots use fictional browser-test fixtures.

## Build from source

Install Node.js 22.12+ with npm, Rust stable with the Windows MSVC toolchain, Visual Studio C++ Build Tools with the Windows SDK, and WebView2. See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
npm ci
npm run tauri -- dev
```

For the standalone installer, run

```powershell
npm run tauri -- build --bundles nsis
```

The installer appears under `src-tauri/target/release/bundle/nsis/` unless you set `CARGO_TARGET_DIR`. The initial build downloads dependencies and NSIS tools. The desktop app uses local assets and requires no account.

### Browser workspace

Running `npm run dev` and opening `http://127.0.0.1:1420` uses IndexedDB in that browser profile. Browser records and attachments are separate from the desktop SQLite database. Clearing site data removes them. Use `npm run tauri -- dev` for the desktop workspace and encrypted backups.

## Privacy and backups

The database is `%LOCALAPPDATA%\com.wqzx.bountydesk\workspace.sqlite3`. SQLite stores the workspace and evidence locally in plaintext. Use device encryption to protect local files. BountyDesk has no telemetry, platform credential collection, target testing or automatic submissions.

Settings creates optional passphrase-encrypted `.bdbackup` files using age. Use at least 12 characters. Backups include records, evidence, note versions and the latest 200 activity entries. The maximum encrypted file size is 512 MB. A successful restore replaces the entire workspace in a transaction. Keep a separate backup and retain the passphrase.

## Tests

```powershell
npm test
cargo test --manifest-path src-tauri/Cargo.toml
npm run build
npx playwright install chromium
npm run test:browser
```

Rust tests use in-memory SQLite. Playwright uses fictional records through a test IPC adapter. Set `BOUNTYDESK_SCREENSHOTS=1` to refresh both screenshots. Ctrl+K focuses workspace search.

## License

[MIT](LICENSE) · Copyright WQZX. Geist and Geist Mono are distributed under SIL OFL 1.1. Lucide uses ISC and MIT licensing. Third-party dependencies retain their respective licenses.
