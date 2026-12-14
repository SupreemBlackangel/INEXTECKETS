CREATE TABLE IF NOT EXISTS ticket_removals (
  ticket_id INTEGER PRIMARY KEY REFERENCES tickets(id),
  actor_id INTEGER NOT NULL REFERENCES users(id),
  removed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ticket_attachments (
  id TEXT PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id),
  actor_id INTEGER NOT NULL REFERENCES users(id),
  slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 5),
  name TEXT NOT NULL,
  media_type TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 1048576),
  contents TEXT NOT NULL,
  UNIQUE(ticket_id, slot)
);
