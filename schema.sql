CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,updated TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(kind,id));
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY,mime TEXT NOT NULL,body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS metrics (day TEXT,kind TEXT,id TEXT,n INTEGER DEFAULT 0,PRIMARY KEY(day,kind,id));
CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY,hash TEXT NOT NULL,salt TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS ebook_orders (code INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL,title TEXT NOT NULL,amount INTEGER NOT NULL,filekey TEXT NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL,bookid TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reader_users (sub TEXT PRIMARY KEY,email TEXT NOT NULL,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reader_sessions (token TEXT PRIMARY KEY,sub TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reader_oauth (state TEXT PRIMARY KEY,verifier TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reader_orders (code INTEGER PRIMARY KEY,sub TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS reader_orders_sub ON reader_orders(sub);

CREATE TABLE IF NOT EXISTS reader_profiles (sub TEXT PRIMARY KEY,created INTEGER NOT NULL,last_login INTEGER NOT NULL);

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

-- V5.13 additive tables (no demo inventory).
CREATE TABLE IF NOT EXISTS mi_physical_books (id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT NOT NULL,category TEXT NOT NULL,condition_label TEXT NOT NULL,description TEXT NOT NULL,image TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=2000),stock INTEGER NOT NULL CHECK(stock>=0),status TEXT NOT NULL CHECK(status IN ('draft','published')),version INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mi_physical_config (id INTEGER PRIMARY KEY CHECK(id=1),shipping INTEGER NOT NULL CHECK(shipping>=0));
INSERT OR IGNORE INTO mi_physical_config VALUES(1,0);
CREATE TABLE IF NOT EXISTS mi_physical_orders (code INTEGER PRIMARY KEY,token_hash TEXT UNIQUE NOT NULL,book_id TEXT NOT NULL,title TEXT NOT NULL,price INTEGER NOT NULL,qty INTEGER NOT NULL CHECK(qty>0),shipping INTEGER NOT NULL,amount INTEGER NOT NULL,buyer TEXT NOT NULL,phone TEXT NOT NULL,address TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('PENDING','PROCESSING','PAID','CANCELLED','EXPIRED','FAILED')),shipping_status TEXT NOT NULL DEFAULT 'NEW' CHECK(shipping_status IN ('NEW','PACKING','SHIPPED','DELIVERED')),checkout_url TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,expires INTEGER NOT NULL,updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS mi_physical_pending ON mi_physical_orders(status,expires);
CREATE TABLE IF NOT EXISTS mi_physical_stock_log (seq INTEGER PRIMARY KEY AUTOINCREMENT,book_id TEXT NOT NULL,delta INTEGER NOT NULL,remaining INTEGER NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS mi_physical_reserve BEFORE INSERT ON mi_physical_orders BEGIN SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM mi_physical_books WHERE id=NEW.book_id AND status='published' AND stock>=NEW.qty AND price=NEW.price) OR NEW.shipping!=(SELECT shipping FROM mi_physical_config WHERE id=1) THEN RAISE(ABORT,'stock_or_price_changed') END; UPDATE mi_physical_books SET stock=stock-NEW.qty,version=version+1,updated=NEW.created WHERE id=NEW.book_id; INSERT INTO mi_physical_stock_log(book_id,delta,remaining,reason,created) SELECT id,-NEW.qty,stock,'Đặt hàng #'||NEW.code,NEW.created FROM mi_physical_books WHERE id=NEW.book_id; END;
CREATE TRIGGER IF NOT EXISTS mi_physical_release AFTER UPDATE OF status ON mi_physical_orders WHEN OLD.status IN ('PENDING','PROCESSING') AND NEW.status IN ('CANCELLED','EXPIRED','FAILED') BEGIN UPDATE mi_physical_books SET stock=stock+NEW.qty,version=version+1,updated=NEW.updated WHERE id=NEW.book_id; INSERT INTO mi_physical_stock_log(book_id,delta,remaining,reason,created) SELECT id,NEW.qty,stock,'Hoàn tồn #'||NEW.code,NEW.updated FROM mi_physical_books WHERE id=NEW.book_id; END;
CREATE TABLE IF NOT EXISTS mi_checkout_rate (bucket TEXT PRIMARY KEY,n INTEGER NOT NULL,expires INTEGER NOT NULL);

-- V5.13.1: additive only; run after migration-v5.13-physical.sql. Never drops data.
CREATE TABLE IF NOT EXISTS mi_payment_meta (
 code INTEGER PRIMARY KEY, scope TEXT NOT NULL, link_id TEXT NOT NULL DEFAULT '',
 review TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL,
 release_note TEXT NOT NULL DEFAULT '', released_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mi_payment_review_idx ON mi_payment_meta(scope,review,updated);
CREATE INDEX IF NOT EXISTS mi_physical_book_status_idx ON mi_physical_orders(book_id,status);
