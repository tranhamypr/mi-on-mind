export const PHYSICAL_SQL=[
 "CREATE TABLE IF NOT EXISTS mi_physical_books (id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT NOT NULL,category TEXT NOT NULL,condition_label TEXT NOT NULL,description TEXT NOT NULL,image TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=2000),stock INTEGER NOT NULL CHECK(stock>=0),status TEXT NOT NULL CHECK(status IN ('draft','published')),version INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mi_physical_config (id INTEGER PRIMARY KEY CHECK(id=1),shipping INTEGER NOT NULL CHECK(shipping>=0))",
 "INSERT OR IGNORE INTO mi_physical_config VALUES(1,0)",
 "CREATE TABLE IF NOT EXISTS mi_physical_orders (code INTEGER PRIMARY KEY,token_hash TEXT UNIQUE NOT NULL,book_id TEXT NOT NULL,title TEXT NOT NULL,price INTEGER NOT NULL,qty INTEGER NOT NULL CHECK(qty>0),shipping INTEGER NOT NULL,amount INTEGER NOT NULL,buyer TEXT NOT NULL,phone TEXT NOT NULL,address TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('PENDING','PROCESSING','PAID','CANCELLED','EXPIRED','FAILED')),shipping_status TEXT NOT NULL DEFAULT 'NEW' CHECK(shipping_status IN ('NEW','PACKING','SHIPPED','DELIVERED')),checkout_url TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,expires INTEGER NOT NULL,updated INTEGER NOT NULL)",
 "CREATE INDEX IF NOT EXISTS mi_physical_pending ON mi_physical_orders(status,expires)",
 "CREATE TABLE IF NOT EXISTS mi_physical_stock_log (seq INTEGER PRIMARY KEY AUTOINCREMENT,book_id TEXT NOT NULL,delta INTEGER NOT NULL,remaining INTEGER NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL)",
 "CREATE TRIGGER IF NOT EXISTS mi_physical_reserve BEFORE INSERT ON mi_physical_orders BEGIN SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM mi_physical_books WHERE id=NEW.book_id AND status='published' AND stock>=NEW.qty AND price=NEW.price) OR NEW.shipping!=(SELECT shipping FROM mi_physical_config WHERE id=1) THEN RAISE(ABORT,'stock_or_price_changed') END; UPDATE mi_physical_books SET stock=stock-NEW.qty,version=version+1,updated=NEW.created WHERE id=NEW.book_id; INSERT INTO mi_physical_stock_log(book_id,delta,remaining,reason,created) SELECT id,-NEW.qty,stock,'Đặt hàng #'||NEW.code,NEW.created FROM mi_physical_books WHERE id=NEW.book_id; END",
 "CREATE TRIGGER IF NOT EXISTS mi_physical_release AFTER UPDATE OF status ON mi_physical_orders WHEN OLD.status IN ('PENDING','PROCESSING') AND NEW.status IN ('CANCELLED','EXPIRED','FAILED') BEGIN UPDATE mi_physical_books SET stock=stock+NEW.qty,version=version+1,updated=NEW.updated WHERE id=NEW.book_id; INSERT INTO mi_physical_stock_log(book_id,delta,remaining,reason,created) SELECT id,NEW.qty,stock,'Hoàn tồn #'||NEW.code,NEW.updated FROM mi_physical_books WHERE id=NEW.book_id; END",
 "CREATE TABLE IF NOT EXISTS mi_checkout_rate (bucket TEXT PRIMARY KEY,n INTEGER NOT NULL,expires INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mi_payment_meta (code INTEGER PRIMARY KEY,scope TEXT NOT NULL,link_id TEXT NOT NULL DEFAULT '',review TEXT NOT NULL DEFAULT '',updated INTEGER NOT NULL,release_note TEXT NOT NULL DEFAULT '',released_at INTEGER NOT NULL DEFAULT 0)",
 "CREATE INDEX IF NOT EXISTS mi_payment_review_idx ON mi_payment_meta(scope,review,updated)",
 "CREATE INDEX IF NOT EXISTS mi_physical_book_status_idx ON mi_physical_orders(book_id,status)"
];
const ready=new WeakSet();
export async function ensurePhysical(db){if(ready.has(db))return;await db.batch(PHYSICAL_SQL.filter(x=>x.startsWith("CREATE TABLE")).map(x=>db.prepare(x)));await db.batch(PHYSICAL_SQL.filter(x=>!x.startsWith("CREATE TABLE")).map(x=>db.prepare(x)));ready.add(db)}

export const PHYSICAL_TABLES={mi_physical_books:'id,title,author,category,condition_label,description,image,price,stock,status,version,updated',mi_physical_config:'id,shipping',mi_physical_orders:'code,token_hash,book_id,title,price,qty,shipping,amount,buyer,phone,address,status,shipping_status,checkout_url,created,expires,updated',mi_physical_stock_log:'seq,book_id,delta,remaining,reason,created',mi_checkout_rate:'bucket,n,expires',mi_payment_meta:'code,scope,link_id,review,updated,release_note,released_at'};
export async function physicalSchemaGaps(db){
 const gaps=[];
 for(const [table,columns] of Object.entries(PHYSICAL_TABLES)){
  const rows=(await db.prepare('SELECT name FROM pragma_table_info(?)').bind(table).all()).results;
  if(!rows.length)gaps.push('bảng '+table);else {const names=new Set(rows.map(r=>r.name));for(const c of columns.split(','))if(!names.has(c))gaps.push('cột '+table+'.'+c)}
 }
 for(const name of ['mi_physical_reserve','mi_physical_release'])if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name=?").bind(name).first())gaps.push('trigger '+name);
 for(const name of ['mi_physical_pending','mi_payment_review_idx','mi_physical_book_status_idx'])if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name=?").bind(name).first())gaps.push('index '+name);
 if(!gaps.length&&!await db.prepare('SELECT id FROM mi_physical_config WHERE id=1').first())gaps.push('cấu hình phí giao hàng');
 return gaps;
}
