-- One D1 database. Every business relation is constrained to its workspace and departure.
CREATE TABLE IF NOT EXISTS workspaces (
 id TEXT PRIMARY KEY, root_json TEXT CHECK(root_json IS NULL OR json_valid(root_json)),
 revision INTEGER NOT NULL DEFAULT 0, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS state_revisions (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, saved_at TEXT NOT NULL, reason TEXT NOT NULL,
 PRIMARY KEY(workspace_id,revision)
);
CREATE TABLE IF NOT EXISTS revision_chunks (
 workspace_id TEXT NOT NULL, revision INTEGER NOT NULL, position INTEGER NOT NULL, data TEXT NOT NULL,
 PRIMARY KEY(workspace_id,revision,position),
 FOREIGN KEY(workspace_id,revision) REFERENCES state_revisions(workspace_id,revision) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS users (
workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
username TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.username')) VIRTUAL,
name TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.name')) VIRTUAL,
role TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.role')) VIRTUAL,
PRIMARY KEY(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS departures (
workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
code TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.code')) VIRTUAL,
departure_date TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.departureDate')) VIRTUAL,
PRIMARY KEY(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS jamaah (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
name TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.nama')) VIRTUAL,
passport TEXT GENERATED ALWAYS AS (json_extract(data_json,'$.paspor')) VIRTUAL,
PRIMARY KEY(workspace_id,departure_id,id),
FOREIGN KEY(workspace_id,departure_id) REFERENCES departures(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS attendance (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, jamaah_id TEXT NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
present INTEGER GENERATED ALWAYS AS (json_extract(data_json,'$.hadir')) VIRTUAL,
PRIMARY KEY(workspace_id,departure_id,jamaah_id),
FOREIGN KEY(workspace_id,departure_id,jamaah_id) REFERENCES jamaah(workspace_id,departure_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS bus_groups (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
PRIMARY KEY(workspace_id,departure_id,id),
FOREIGN KEY(workspace_id,departure_id) REFERENCES departures(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS bus_members (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, bus_id TEXT NOT NULL, jamaah_id TEXT NOT NULL, position INTEGER NOT NULL,
PRIMARY KEY(workspace_id,departure_id,bus_id,jamaah_id), UNIQUE(workspace_id,departure_id,jamaah_id),
FOREIGN KEY(workspace_id,departure_id,bus_id) REFERENCES bus_groups(workspace_id,departure_id,id) ON DELETE CASCADE,
FOREIGN KEY(workspace_id,departure_id,jamaah_id) REFERENCES jamaah(workspace_id,departure_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS rooms (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, city TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
capacity INTEGER GENERATED ALWAYS AS (json_extract(data_json,'$.capacity')) VIRTUAL,
PRIMARY KEY(workspace_id,departure_id,city,id),
FOREIGN KEY(workspace_id,departure_id) REFERENCES departures(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS room_members (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, city TEXT NOT NULL, room_id TEXT NOT NULL, jamaah_id TEXT NOT NULL, position INTEGER NOT NULL,
PRIMARY KEY(workspace_id,departure_id,city,room_id,jamaah_id), UNIQUE(workspace_id,departure_id,city,jamaah_id),
FOREIGN KEY(workspace_id,departure_id,city,room_id) REFERENCES rooms(workspace_id,departure_id,city,id) ON DELETE CASCADE,
FOREIGN KEY(workspace_id,departure_id,jamaah_id) REFERENCES jamaah(workspace_id,departure_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS baggage_items (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, jamaah_id TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
PRIMARY KEY(workspace_id,departure_id,jamaah_id,id),
FOREIGN KEY(workspace_id,departure_id,jamaah_id) REFERENCES jamaah(workspace_id,departure_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS baggage_events (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, jamaah_id TEXT NOT NULL, baggage_id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
PRIMARY KEY(workspace_id,departure_id,jamaah_id,baggage_id,position),
FOREIGN KEY(workspace_id,departure_id,jamaah_id,baggage_id) REFERENCES baggage_items(workspace_id,departure_id,jamaah_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS pilgrim_documents (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, jamaah_id TEXT NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
PRIMARY KEY(workspace_id,departure_id,jamaah_id),
FOREIGN KEY(workspace_id,departure_id,jamaah_id) REFERENCES jamaah(workspace_id,departure_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS scan_events (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
PRIMARY KEY(workspace_id,departure_id,position),
FOREIGN KEY(workspace_id,departure_id) REFERENCES departures(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS archive_files (
workspace_id TEXT NOT NULL, departure_id TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
PRIMARY KEY(workspace_id,departure_id,id),
FOREIGN KEY(workspace_id,departure_id) REFERENCES departures(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS jamaah_passport ON jamaah(workspace_id,passport);
CREATE INDEX IF NOT EXISTS departures_date ON departures(workspace_id,departure_date);
