-- V5.13.1: additive only; run after migration-v5.13-physical.sql. Never drops data.
CREATE TABLE IF NOT EXISTS mi_payment_meta (
 code INTEGER PRIMARY KEY, scope TEXT NOT NULL, link_id TEXT NOT NULL DEFAULT '',
 review TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL,
 release_note TEXT NOT NULL DEFAULT '', released_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mi_payment_review_idx ON mi_payment_meta(scope,review,updated);
CREATE INDEX IF NOT EXISTS mi_physical_book_status_idx ON mi_physical_orders(book_id,status);
