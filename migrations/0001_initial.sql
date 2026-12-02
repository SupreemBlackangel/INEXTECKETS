PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT UNIQUE NOT NULL COLLATE NOCASE,name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN('requester','technician','admin')),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),password_hash TEXT);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS login_attempts(key TEXT PRIMARY KEY,count INTEGER NOT NULL,until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tickets(
 id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),description TEXT NOT NULL CHECK(length(description) BETWEEN 1 AND 10000),
 priority TEXT NOT NULL CHECK(priority IN('low','normal','high','urgent')),status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','in_progress','closed')),
 requester_id INTEGER NOT NULL REFERENCES users(id),assignee_id INTEGER REFERENCES users(id),version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),closed_at TEXT,
 last_actor_id INTEGER NOT NULL REFERENCES users(id),change_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS tickets_requester ON tickets(requester_id,id);
CREATE INDEX IF NOT EXISTS tickets_assignee ON tickets(assignee_id,id);
CREATE INDEX IF NOT EXISTS tickets_created ON tickets(created_at);
CREATE INDEX IF NOT EXISTS tickets_status ON tickets(status);
CREATE TABLE IF NOT EXISTS ticket_events(id INTEGER PRIMARY KEY AUTOINCREMENT,ticket_id INTEGER NOT NULL REFERENCES tickets(id),actor_id INTEGER NOT NULL REFERENCES users(id),action TEXT NOT NULL,before_json TEXT,after_json TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE INDEX IF NOT EXISTS events_ticket ON ticket_events(ticket_id,id);
CREATE INDEX IF NOT EXISTS events_month ON ticket_events(created_at,action);
CREATE TRIGGER IF NOT EXISTS ticket_created AFTER INSERT ON tickets BEGIN
 INSERT INTO ticket_events(ticket_id,actor_id,action,after_json,reason,created_at) VALUES(NEW.id,NEW.last_actor_id,'created',json_object('status',NEW.status,'priority',NEW.priority,'assignee_id',NEW.assignee_id),'',NEW.created_at);
END;
CREATE TRIGGER IF NOT EXISTS ticket_changed AFTER UPDATE ON tickets BEGIN
 INSERT INTO ticket_events(ticket_id,actor_id,action,before_json,after_json,reason,created_at) VALUES(NEW.id,NEW.last_actor_id,
 CASE WHEN OLD.status='closed' AND NEW.status='open' THEN 'reopened' WHEN NEW.status='closed' AND OLD.status<>'closed' THEN 'closed' WHEN NEW.status<>OLD.status THEN 'status_changed' WHEN NEW.assignee_id IS NOT OLD.assignee_id THEN 'assigned' ELSE 'priority_changed' END,
 json_object('status',OLD.status,'priority',OLD.priority,'assignee_id',OLD.assignee_id),json_object('status',NEW.status,'priority',NEW.priority,'assignee_id',NEW.assignee_id),NEW.change_reason,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON ticket_events BEGIN SELECT RAISE(ABORT,'audit immutable'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON ticket_events BEGIN SELECT RAISE(ABORT,'audit immutable'); END;
CREATE TABLE IF NOT EXISTS user_events(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_id INTEGER NOT NULL REFERENCES users(id),target_id INTEGER NOT NULL REFERENCES users(id),action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TRIGGER IF NOT EXISTS users_audit_no_update BEFORE UPDATE ON user_events BEGIN SELECT RAISE(ABORT,'audit immutable'); END;
CREATE TRIGGER IF NOT EXISTS users_audit_no_delete BEFORE DELETE ON user_events BEGIN SELECT RAISE(ABORT,'audit immutable'); END;
