CREATE TABLE director_accounts (
  owner TEXT PRIMARY KEY NOT NULL,
  daily INTEGER NOT NULL CHECK(daily BETWEEN 1 AND 360),
  epoch TEXT NOT NULL,
  sealed TEXT
);
--> statement-breakpoint
CREATE TABLE director_usage (
  owner TEXT NOT NULL REFERENCES director_accounts(owner),
  day TEXT NOT NULL,
  calls INTEGER NOT NULL CHECK(calls BETWEEN 1 AND 360),
  PRIMARY KEY(owner,day)
);
--> statement-breakpoint
CREATE TABLE director_bootstrap (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  owner TEXT NOT NULL REFERENCES director_accounts(owner),
  inbox TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE director_pulse (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  last_stamp INTEGER NOT NULL,
  accepted INTEGER NOT NULL
);
