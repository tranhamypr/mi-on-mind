-- Additive only. Existing records, media, orders, account data and R2 are retained.
CREATE TABLE IF NOT EXISTS record_revisions (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,
 saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS record_revisions_lookup ON record_revisions(kind,id,seq DESC);
CREATE TRIGGER IF NOT EXISTS records_revision_before_update
 BEFORE UPDATE OF data ON records WHEN OLD.data IS NOT NEW.data
 BEGIN
   INSERT INTO record_revisions(kind,id,data) VALUES(OLD.kind,OLD.id,OLD.data);
 END;
CREATE TABLE IF NOT EXISTS record_drafts (
 kind TEXT NOT NULL,id TEXT NOT NULL,base_version INTEGER,version TEXT NOT NULL,
 form TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(kind,id)
);
CREATE TABLE IF NOT EXISTS ebook_payment_links (
 code INTEGER PRIMARY KEY,checkout_url TEXT NOT NULL,created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ebook_purchase_locks (
 item TEXT PRIMARY KEY,holder TEXT NOT NULL,expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ebook_order_kinds (code INTEGER PRIMARY KEY,kind TEXT NOT NULL);
