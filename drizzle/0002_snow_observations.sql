DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE snow_snapshot (
  id INTEGER PRIMARY KEY,
  observed_at TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE snow_observations (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  prefecture TEXT NOT NULL,
  region TEXT,
  municipality TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  altitude_m REAL,
  depth_cm REAL,
  snowfall_3h_cm REAL,
  snowfall_6h_cm REAL,
  snowfall_24h_cm REAL,
  temp_c REAL
);
