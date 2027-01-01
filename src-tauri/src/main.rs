#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod backup;
mod database;
#[cfg(test)]
mod tests;
use database::{err, Record, Result, Snapshot, Version};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};
use tauri_plugin_dialog::DialogExt;
struct Workspace(Mutex<Connection>);
impl Workspace {
    fn run<T>(&self, op: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        let mut db = self
            .0
            .lock()
            .map_err(|_| "Workspace is unavailable.".to_string())?;
        op(&mut db)
    }
}
#[tauri::command]
fn load(state: State<Workspace>) -> Result<Snapshot> {
    state.run(|db| database::snapshot(db))
}
#[tauri::command]
fn save_record(state: State<Workspace>, record: Record) -> Result<Snapshot> {
    state.run(|db| database::save(db, record))
}
#[tauri::command]
fn delete_record(state: State<Workspace>, id: String) -> Result<Snapshot> {
    state.run(|db| database::remove(db, &id))
}
#[tauri::command]
fn search(state: State<Workspace>, text: String) -> Result<Vec<String>> {
    state.run(|db| database::search(db, &text))
}
#[tauri::command]
fn history(state: State<Workspace>, id: String) -> Result<Vec<Version>> {
    state.run(|db| database::history(db, &id))
}
#[tauri::command]
fn attach(state: State<Workspace>, request: Request) -> Result<Snapshot> {
    let get = |key: &str| {
        request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .map(str::to_string)
            .ok_or("Missing attachment details.".to_string())
    };
    let name = String::from_utf8(
        base64::Engine::decode(&base64::engine::general_purpose::STANDARD, get("x-name")?)
            .map_err(err)?,
    )
    .map_err(err)?;
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Expected file bytes.".into());
    };
    state.run(|db| database::attach(db, get("x-owner")?, name, data))
}
#[tauri::command]
fn evidence_bytes(state: State<Workspace>, id: String) -> Result<Response> {
    state.run(|db| database::bytes(db, &id).map(Response::new))
}
#[tauri::command]
fn detach(state: State<Workspace>, id: String) -> Result<Snapshot> {
    state.run(|db| database::detach(db, &id))
}
#[tauri::command]
async fn encrypted_backup(
    app: AppHandle,
    password: String,
    restore: bool,
) -> Result<Option<Snapshot>> {
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = app
            .dialog()
            .file()
            .add_filter("BountyDesk backup", &["bdbackup"]);
        let selected = if restore {
            dialog.blocking_pick_file()
        } else {
            dialog
                .set_file_name("BountyDesk.bdbackup")
                .blocking_save_file()
        };
        let Some(file) = selected else {
            return Ok(None);
        };
        let path = file.into_path().map_err(err)?;
        let state = app.state::<Workspace>();
        if restore {
            let archive = backup::decrypt(password, &path)?;
            state.run(|db| database::restore(db, archive)).map(Some)
        } else {
            state.run(|db| backup::backup(db, password, &path))?;
            Ok(None)
        }
    })
    .await
    .map_err(err)?
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&folder)?;
            let db =
                database::open(&folder.join("workspace.sqlite3")).map_err(std::io::Error::other)?;
            app.manage(Workspace(Mutex::new(db)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load,
            save_record,
            delete_record,
            search,
            history,
            attach,
            evidence_bytes,
            detach,
            encrypted_backup
        ])
        .run(tauri::generate_context!())
        .expect("BountyDesk could not start");
}
