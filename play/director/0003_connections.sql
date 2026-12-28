CREATE TABLE director_connections (
  project TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  owner TEXT NOT NULL,
  revision TEXT NOT NULL,
  sealed TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE director_env_reviews (
  project TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  owner TEXT NOT NULL,
  proof TEXT NOT NULL,
  expires INTEGER NOT NULL
);
