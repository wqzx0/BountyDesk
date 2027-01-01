use super::{backup, database::*};
use rusqlite::Connection;
use serde_json::json;
use uuid::Uuid;
fn db() -> Connection {
    open(std::path::Path::new(":memory:")).unwrap()
}
fn note() -> Record {
    Record {
        id: Uuid::new_v4().to_string(),
        kind: "note".into(),
        title: "Local notes".into(),
        data: json!({"folder":"Research","body":"A fictional résumé"}),
        updated: String::new(),
    }
}
#[test]
fn note_history_and_search() {
    let mut db = db();
    let mut row = save(&mut db, note()).unwrap().records.remove(0);
    assert_eq!(search(&db, "resume").unwrap(), vec![row.id.clone()]);
    let stale = row.clone();
    row.data["body"] = json!("Revised");
    save(&mut db, row.clone()).unwrap();
    assert!(save(&mut db, stale).is_err());
    assert_eq!(
        history(&db, &row.id).unwrap()[0].data["body"],
        "A fictional résumé"
    );
    assert!(search(&db, "resume").unwrap().is_empty());
    assert_eq!(search(&db, "revi").unwrap().len(), 1);
    assert!(search(&db, "a\" OR foo").is_ok());
}
#[test]
fn evidence_survives_and_cascades() {
    let mut db = db();
    let row = save(&mut db, note()).unwrap().records.remove(0);
    let file = attach(&mut db, row.id.clone(), "sample.png".into(), &[1, 2, 3])
        .unwrap()
        .evidence
        .remove(0);
    assert_eq!(bytes(&db, &file.id).unwrap(), [1, 2, 3]);
    assert!(attach(&mut db, row.id.clone(), "../test".into(), &[1]).is_err());
    remove(&mut db, &row.id).unwrap();
    assert!(bytes(&db, &file.id).is_err());
    assert!(search(&db, "local").unwrap().is_empty());
}
#[test]
fn invalid_restore_rolls_back() {
    let mut db = db();
    let row = save(&mut db, note()).unwrap().records.remove(0);
    let mut value = serde_json::to_value(archive(&db).unwrap()).unwrap();
    value["records"][0]["kind"] = json!("bad");
    assert!(restore(&mut db, serde_json::from_value(value).unwrap()).is_err());
    assert_eq!(snapshot(&db).unwrap().records[0].id, row.id);
}
#[test]
fn encrypted_round_trip() {
    let mut db = db();
    let row = save(&mut db, note()).unwrap().records.remove(0);
    let photo = attach(&mut db, row.id.clone(), "test.bin".into(), &[7, 8, 9])
        .unwrap()
        .evidence
        .remove(0);
    let file = std::env::temp_dir().join(Uuid::new_v4().to_string());
    let pass = "local test passphrase".to_string();
    backup::backup(&db, pass.clone(), &file).unwrap();
    assert!(backup::decrypt("incorrect".into(), &file).is_err());
    let archive = backup::decrypt(pass, &file).unwrap();
    std::fs::remove_file(file).unwrap();
    remove(&mut db, &row.id).unwrap();
    restore(&mut db, archive).unwrap();
    assert_eq!(bytes(&db, &photo.id).unwrap(), [7, 8, 9]);
    assert_eq!(search(&db, "fictional").unwrap().len(), 1);
}
