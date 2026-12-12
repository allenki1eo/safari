CREATE TABLE IF NOT EXISTS runner_profiles (
  pid INTEGER PRIMARY KEY, emblem TEXT NOT NULL DEFAULT '🐾', region TEXT, club TEXT
);
CREATE TABLE IF NOT EXISTS running_clubs (
  code TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE INDEX IF NOT EXISTS club_members ON runner_profiles(club);
CREATE TABLE IF NOT EXISTS friendships (
  lo INTEGER NOT NULL, hi INTEGER NOT NULL, sender INTEGER NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(lo,hi)
);
CREATE INDEX IF NOT EXISTS friend_recipient ON friendships(hi);
CREATE TABLE IF NOT EXISTS weekend_runs (
  saturday TEXT NOT NULL, pid INTEGER NOT NULL, region TEXT, club TEXT, score INTEGER NOT NULL,
  PRIMARY KEY(saturday,pid)
);
CREATE TABLE IF NOT EXISTS live_rooms (
  code TEXT PRIMARY KEY, created INTEGER NOT NULL, start INTEGER,
  host INTEGER NOT NULL, guest INTEGER, invite INTEGER,
  a INTEGER NOT NULL DEFAULT 0, b INTEGER NOT NULL DEFAULT 0,
  a_done INTEGER NOT NULL DEFAULT 0, b_done INTEGER NOT NULL DEFAULT 0,
  winner INTEGER, closed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS room_host ON live_rooms(host,created);
CREATE INDEX IF NOT EXISTS room_guest ON live_rooms(guest,created);
CREATE INDEX IF NOT EXISTS room_invite ON live_rooms(invite,created);
