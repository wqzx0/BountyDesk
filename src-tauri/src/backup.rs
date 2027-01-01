use crate::database::{self, err, Archive, Result};
use age::{secrecy::SecretString, Decryptor, Encryptor};
use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;
pub fn encrypt(archive: Archive, password: String, path: &Path) -> Result<()> {
    if password.chars().count() < 12 {
        return Err("Use a passphrase of at least 12 characters.".into());
    }
    let encryptor = Encryptor::with_user_passphrase(SecretString::from(password));
    let parent = path.parent().ok_or("Choose a backup directory.")?;
    let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(err)?;
    let mut writer = encryptor.wrap_output(temp.as_file_mut()).map_err(err)?;
    serde_json::to_writer(&mut writer, &archive).map_err(err)?;
    writer.finish().map_err(err)?.flush().map_err(err)?;
    if temp.as_file().metadata().map_err(err)?.len() > 512 * 1024 * 1024 {
        return Err("Backup exceeds the 512 MB restore limit.".into());
    }
    temp.as_file().sync_all().map_err(err)?;
    temp.persist(path).map_err(err)?;
    Ok(())
}
pub fn decrypt(password: String, path: &Path) -> Result<Archive> {
    let file = File::open(path).map_err(err)?;
    if file.metadata().map_err(err)?.len() > 512 * 1024 * 1024 {
        return Err("Backup exceeds the 512 MB restore limit.".into());
    }
    let decryptor =
        Decryptor::new(file).map_err(|_| "This is not a valid encrypted backup.".to_string())?;
    if !decryptor.is_scrypt() {
        return Err("Expected a passphrase-encrypted backup.".into());
    }
    let identity = age::scrypt::Identity::new(SecretString::from(password));
    let reader = decryptor
        .decrypt(std::iter::once(&identity as &dyn age::Identity))
        .map_err(|_| "Incorrect passphrase or damaged backup.".to_string())?;
    serde_json::from_reader(reader.take(512 * 1024 * 1024))
        .map_err(|_| "Backup is damaged or exceeds the restore limit.".to_string())
}
pub fn backup(db: &rusqlite::Connection, password: String, path: &Path) -> Result<()> {
    encrypt(database::archive(db)?, password, path)
}
