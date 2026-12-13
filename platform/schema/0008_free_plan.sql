-- Workers Free plan (owner decision 13 Dec 2026): files kept in D1 when there is no R2 bucket, and peppered password hashes.
CREATE TABLE file_meta (key TEXT PRIMARY KEY, size INTEGER NOT NULL, content_type TEXT, created_at TEXT NOT NULL);
CREATE TABLE file_blobs (key TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (key, part));
ALTER TABLE users ADD COLUMN pw_v INTEGER NOT NULL DEFAULT 1;   -- 1: PBKDF2 of the password; 2: PBKDF2 of HMAC(pepper, password)
