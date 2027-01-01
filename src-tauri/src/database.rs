use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::Path;
use uuid::Uuid;

pub type Result<T> = std::result::Result<T, String>;
pub const MAX_FILE: usize = 25 * 1024 * 1024;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn now() -> String {
    Utc::now().to_rfc3339()
}
const SCHEMA: &str = r#"
PRAGMA foreign_keys=ON;
PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,data TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY,owner TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE, title TEXT NOT NULL, data TEXT NOT NULL, saved TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,name TEXT NOT NULL,bytes BLOB NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,kind TEXT NOT NULL, action TEXT NOT NULL, title TEXT NOT NULL, stamp TEXT NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(id UNINDEXED, title, body, tokenize='unicode61 remove_diacritics 2');
"#;
#[derive(Clone, Serialize, Deserialize)]
pub struct Record {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub data: Value,
    pub updated: String,
}
#[derive(Serialize, Deserialize)]
pub struct Evidence {
    pub id: String,
    pub owner: String,
    pub name: String,
    pub size: usize,
    pub created: String,
}
#[derive(Serialize, Deserialize)]
pub struct Event {
    pub kind: String,
    pub action: String,
    pub title: String,
    pub stamp: String,
}
#[derive(Serialize, Deserialize)]
pub struct Version {
    pub owner: String,
    pub title: String,
    pub data: Value,
    pub saved: String,
}
#[derive(Serialize)]
pub struct Snapshot {
    pub records: Vec<Record>,
    pub evidence: Vec<Evidence>,
    pub events: Vec<Event>,
}
pub fn open(path: &Path) -> Result<Connection> {
    let db = Connection::open(path).map_err(err)?;
    db.execute_batch(SCHEMA).map_err(err)?;
    Ok(db)
}
fn query<T>(
    db: &Connection,
    sql: &str,
    read: impl FnMut(&rusqlite::Row) -> rusqlite::Result<T>,
) -> Result<Vec<T>> {
    let mut stmt = db.prepare(sql).map_err(err)?;
    let rows = stmt.query_map([], read).map_err(err)?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(err)
}
fn parse(row: &rusqlite::Row, n: usize) -> rusqlite::Result<Value> {
    let text: String = row.get(n)?;
    serde_json::from_str(&text).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(n, rusqlite::types::Type::Text, Box::new(e))
    })
}
pub fn snapshot(db: &Connection) -> Result<Snapshot> {
    Ok(Snapshot {
        records: query(
            db,
            "SELECT id,kind,title,data,updated FROM records ORDER BY updated DESC",
            |r| {
                Ok(Record {
                    id: r.get(0)?,
                    kind: r.get(1)?,
                    title: r.get(2)?,
                    data: parse(r, 3)?,
                    updated: r.get(4)?,
                })
            },
        )?,
        evidence: query(
            db,
            "SELECT id,owner,name,length(bytes),created FROM evidence ORDER BY created DESC",
            |r| {
                Ok(Evidence {
                    id: r.get(0)?,
                    owner: r.get(1)?,
                    name: r.get(2)?,
                    size: r.get(3)?,
                    created: r.get(4)?,
                })
            },
        )?,
        events: query(
            db,
            "SELECT kind,action,title,stamp FROM events ORDER BY id DESC LIMIT 200",
            |r| {
                Ok(Event {
                    kind: r.get(0)?,
                    action: r.get(1)?,
                    title: r.get(2)?,
                    stamp: r.get(3)?,
                })
            },
        )?,
    })
}
pub fn history(db: &Connection, owner: &str) -> Result<Vec<Version>> {
    let mut stmt = db
        .prepare("SELECT owner,title,data,saved FROM versions WHERE owner=? ORDER BY id DESC")
        .map_err(err)?;
    let rows = stmt
        .query_map([owner], |r| {
            Ok(Version {
                owner: r.get(0)?,
                title: r.get(1)?,
                data: parse(r, 2)?,
                saved: r.get(3)?,
            })
        })
        .map_err(err)?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(err)
}
pub fn search(db: &Connection, text: &str) -> Result<Vec<String>> {
    let term = text
        .split_whitespace()
        .map(|s| format!("\"{}\"*", s.replace('"', "\"\"")))
        .collect::<Vec<_>>()
        .join(" AND ");
    if term.is_empty() {
        return Ok(vec![]);
    }
    let mut stmt = db
        .prepare("SELECT id FROM search WHERE search MATCH ? ORDER BY rank")
        .map_err(err)?;
    let rows = stmt.query_map([term], |r| r.get(0)).map_err(err)?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(err)
}
fn event(db: &Connection, kind: &str, action: &str, title: &str) -> Result<()> {
    db.execute(
        "INSERT INTO events(kind,action,title,stamp) VALUES(?,?,?,?)",
        params![kind, action, title, now()],
    )
    .map_err(err)?;
    Ok(())
}
fn valid_id(id: &str) -> bool {
    Uuid::parse_str(id).is_ok()
}
fn valid_record(db: &Connection, r: &Record) -> Result<()> {
    if !valid_id(&r.id)
        || r.title.trim().is_empty()
        || r.title.len() > 1024
        || !r.data.is_object()
        || r.data.to_string().len() > 2_000_000
    {
        return Err("Invalid record.".into());
    }
    let keys: &[&str] = match r.kind.as_str() {
        "program" => &[
            "platform",
            "url",
            "scope",
            "excluded",
            "restrictions",
            "disclosure",
            "range",
            "notes",
            "tags",
            "state",
        ],
        "project" => &["program", "state", "notes"],
        "finding" => &[
            "program",
            "project",
            "description",
            "severity",
            "vector",
            "score",
            "cwe",
            "component",
            "steps",
            "impact",
            "remediation",
            "date",
            "amount",
            "currency",
            "payment",
            "paid",
            "stage",
        ],
        "note" => &["folder", "body"],
        "settings" => &["columns", "template", "redact"],
        _ => return Err("Unknown record type.".into()),
    };
    if keys.iter().any(|key| !r.data[key].is_string())
        || r.data.as_object().unwrap().len() != keys.len()
    {
        return Err("Invalid record fields.".into());
    }
    for key in ["program", "project"] {
        if let Some(id) = r.data[key].as_str().filter(|v| !v.is_empty()) {
            let valid: bool = db
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM records WHERE id=? AND kind=?)",
                    params![id, key],
                    |row| row.get(0),
                )
                .map_err(err)?;
            if !valid {
                return Err("The linked record is missing.".into());
            }
        }
    }
    if r.kind == "program"
        && (!["Active", "Archived"].contains(&r.data["state"].as_str().unwrap())
            || !["HackerOne", "Bugcrowd", "Intigriti", "Custom"]
                .contains(&r.data["platform"].as_str().unwrap()))
    {
        return Err("Invalid program.".into());
    }
    if r.kind == "project" {
        let mismatch:bool=db.query_row("SELECT EXISTS(SELECT 1 FROM records WHERE kind='finding' AND json_extract(data,'$.project')=? AND json_extract(data,'$.program')!=?)",params![r.id,r.data["program"].as_str().unwrap()],|row|row.get(0)).map_err(err)?;
        if mismatch {
            return Err("Unlink findings before changing this project's program.".into());
        }
    }
    if r.kind == "finding" {
        let field = |k: &str| r.data[k].as_str().unwrap();
        if field("program").is_empty()
            || !["Critical", "High", "Medium", "Low", "Informational"].contains(&field("severity"))
            || !["Confirmed", "Pending", "None"].contains(&field("payment"))
            || field("currency").len() != 3
            || !field("currency").bytes().all(|b| b.is_ascii_uppercase())
            || !field("amount")
                .parse::<u64>()
                .is_ok_and(|n| n <= 999999999999)
            || (!field("score").is_empty()
                && !field("score")
                    .parse::<f64>()
                    .is_ok_and(|v| (0.0..=10.0).contains(&v)))
        {
            return Err("Invalid finding or reward.".into());
        }
        for k in ["paid", "date"] {
            if !field(k).is_empty()
                && chrono::NaiveDate::parse_from_str(field(k), "%Y-%m-%d").is_err()
            {
                return Err("Invalid date.".into());
            }
        }
        if field("payment") == "Confirmed" && field("paid").is_empty() {
            return Err("Enter the confirmation date.".into());
        }
        if !field("project").is_empty() {
            let program: String = db
                .query_row(
                    "SELECT json_extract(data,'$.program') FROM records WHERE id=?",
                    [field("project")],
                    |row| row.get(0),
                )
                .map_err(err)?;
            if program != field("program") {
                return Err("The project belongs to a different program.".into());
            }
        }
    }
    if r.kind == "settings" {
        let columns: Vec<String> =
            serde_json::from_str(r.data["columns"].as_str().unwrap()).map_err(err)?;
        if columns.len() < 8
            || columns.len() > 32
            || columns
                .iter()
                .any(|s| s.trim().is_empty() || s.chars().count() > 80)
            || columns
                .iter()
                .collect::<std::collections::HashSet<_>>()
                .len()
                != columns.len()
        {
            return Err("Invalid board columns.".into());
        }
    }
    Ok(())
}
fn write(tx: &Transaction, r: &Record) -> Result<()> {
    valid_record(tx, r)?;
    tx.execute("INSERT INTO records VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,data=excluded.data,updated=excluded.updated",params![r.id,r.kind,r.title,r.data.to_string(),r.updated]).map_err(err)?;
    tx.execute("DELETE FROM search WHERE id=?", [&r.id])
        .map_err(err)?;
    let body = r
        .data
        .as_object()
        .unwrap()
        .values()
        .filter_map(Value::as_str)
        .collect::<Vec<_>>()
        .join(" ");
    tx.execute(
        "INSERT INTO search VALUES(?,?,?)",
        params![r.id, r.title, body],
    )
    .map_err(err)?;
    Ok(())
}
pub fn save(db: &mut Connection, mut record: Record) -> Result<Snapshot> {
    let tx = db.transaction().map_err(err)?;
    let old: Option<(String, String, String, String)> = tx
        .query_row(
            "SELECT kind,title,data,updated FROM records WHERE id=?",
            [&record.id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()
        .map_err(err)?;
    let mut action = "Created";
    if let Some((kind, title, data, updated)) = old {
        if kind != record.kind || updated != record.updated {
            return Err("This record changed. Reopen it before saving.".into());
        }
        if kind == "note" {
            tx.execute(
                "INSERT INTO versions(owner,title,data,saved) VALUES(?,?,?,?)",
                params![record.id, title, data, updated],
            )
            .map_err(err)?;
        }
        action = "Updated";
    }
    record.updated = now();
    write(&tx, &record)?;
    event(&tx, &record.kind, action, &record.title)?;
    tx.commit().map_err(err)?;
    snapshot(db)
}
pub fn remove(db: &mut Connection, id: &str) -> Result<Snapshot> {
    let tx = db.transaction().map_err(err)?;
    let (kind, title): (String, String) = tx
        .query_row("SELECT kind,title FROM records WHERE id=?", [id], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })
        .map_err(err)?;
    if kind == "program" || kind == "settings" {
        return Err("Programs can be archived in place.".into());
    }
    let used: bool = tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM records WHERE json_extract(data,'$.project')=?)",
            [id],
            |r| r.get(0),
        )
        .map_err(err)?;
    if used {
        return Err("Unlink findings before removing this project.".into());
    }
    tx.execute("DELETE FROM records WHERE id=?", [id])
        .map_err(err)?;
    tx.execute("DELETE FROM search WHERE id=?", [id])
        .map_err(err)?;
    event(&tx, &kind, "Deleted", &title)?;
    tx.commit().map_err(err)?;
    snapshot(db)
}
pub fn insert_file(db: &Connection, e: &Evidence, bytes: &[u8]) -> Result<()> {
    if !valid_id(&e.id)
        || bytes.len() != e.size
        || bytes.is_empty()
        || bytes.len() > MAX_FILE
        || e.name.is_empty()
        || e.name.len() > 255
        || e.name.contains(['/', '\\', '\0'])
    {
        return Err("Invalid file. Maximum size is 25 MB.".into());
    }
    let owner: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM records WHERE id=? AND kind IN ('note','finding'))",
            [&e.owner],
            |r| r.get(0),
        )
        .map_err(err)?;
    if !owner {
        return Err("Save the note or finding before attaching evidence.".into());
    }
    db.execute(
        "INSERT INTO evidence VALUES(?,?,?,?,?)",
        params![e.id, e.owner, e.name, bytes, e.created],
    )
    .map_err(err)?;
    Ok(())
}
pub fn attach(db: &mut Connection, owner: String, name: String, bytes: &[u8]) -> Result<Snapshot> {
    let tx = db.transaction().map_err(err)?;
    let e = Evidence {
        id: Uuid::new_v4().to_string(),
        owner,
        name,
        size: bytes.len(),
        created: now(),
    };
    insert_file(&tx, &e, bytes)?;
    event(&tx, "evidence", "Attached", &e.name)?;
    tx.commit().map_err(err)?;
    snapshot(db)
}
pub fn bytes(db: &Connection, id: &str) -> Result<Vec<u8>> {
    db.query_row("SELECT bytes FROM evidence WHERE id=?", [id], |row| {
        row.get(0)
    })
    .map_err(err)
}
pub fn detach(db: &mut Connection, id: &str) -> Result<Snapshot> {
    let tx = db.transaction().map_err(err)?;
    let name: String = tx
        .query_row(
            "DELETE FROM evidence WHERE id=? RETURNING name",
            [id],
            |row| row.get(0),
        )
        .map_err(err)?;
    event(&tx, "evidence", "Removed", &name)?;
    tx.commit().map_err(err)?;
    snapshot(db)
}
#[derive(Serialize, Deserialize)]
pub struct Archive {
    version: u32,
    records: Vec<Record>,
    events: Vec<Event>,
    versions: Vec<Version>,
    files: Vec<(Evidence, String)>,
}
use base64::{engine::general_purpose::STANDARD, Engine};
pub fn archive(db: &Connection) -> Result<Archive> {
    let s = snapshot(db)?;
    let versions = query(
        db,
        "SELECT owner,title,data,saved FROM versions ORDER BY id",
        |r| {
            Ok(Version {
                owner: r.get(0)?,
                title: r.get(1)?,
                data: parse(r, 2)?,
                saved: r.get(3)?,
            })
        },
    )?;
    let mut files = vec![];
    for e in s.evidence {
        let data = STANDARD.encode(bytes(db, &e.id)?);
        files.push((e, data))
    }
    Ok(Archive {
        version: 1,
        records: s.records,
        events: s.events,
        versions,
        files,
    })
}
pub fn restore(db: &mut Connection, archive: Archive) -> Result<Snapshot> {
    if archive.version != 1 {
        return Err("Unsupported backup version.".into());
    }
    let tx = db.transaction().map_err(err)?;
    tx.execute_batch("DELETE FROM records; DELETE FROM search; DELETE FROM events;")
        .map_err(err)?;
    for kind in ["program", "project", "finding", "note", "settings"] {
        for r in archive.records.iter().filter(|r| r.kind == kind) {
            if tx
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM records WHERE id=?)",
                    [&r.id],
                    |row| row.get::<_, bool>(0),
                )
                .map_err(err)?
            {
                return Err("Duplicate record.".into());
            }
            write(&tx, r)?;
        }
    }
    if tx
        .query_row("SELECT count(*) FROM records", [], |row| {
            row.get::<_, usize>(0)
        })
        .map_err(err)?
        != archive.records.len()
    {
        return Err("Unknown backup records.".into());
    }
    for v in archive.versions {
        let note = Record {
            id: v.owner,
            kind: "note".into(),
            title: v.title,
            data: v.data,
            updated: v.saved,
        };
        valid_record(&tx, &note)?;
        tx.execute(
            "INSERT INTO versions(owner,title,data,saved) VALUES(?,?,?,?)",
            params![note.id, note.title, note.data.to_string(), note.updated],
        )
        .map_err(err)?;
    }
    for (e, data) in archive.files {
        insert_file(&tx, &e, &STANDARD.decode(data).map_err(err)?)?;
    }
    for e in archive.events.iter().rev() {
        tx.execute(
            "INSERT INTO events(kind,action,title,stamp) VALUES(?,?,?,?)",
            params![e.kind, e.action, e.title, e.stamp],
        )
        .map_err(err)?;
    }
    tx.commit().map_err(err)?;
    snapshot(db)
}
