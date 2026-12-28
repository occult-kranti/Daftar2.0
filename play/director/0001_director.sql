CREATE TABLE companies (id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,ceo TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(owner,name));
--> statement-breakpoint
CREATE TABLE projects (id TEXT PRIMARY KEY,company TEXT NOT NULL REFERENCES companies(id),name TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(company,name));
--> statement-breakpoint
CREATE TABLE boards (project TEXT NOT NULL REFERENCES projects(id),employee TEXT NOT NULL,version INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(project,employee));
--> statement-breakpoint
CREATE TABLE chats (id INTEGER PRIMARY KEY,project TEXT NOT NULL REFERENCES projects(id),role TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX chats_project ON chats(project,id);
--> statement-breakpoint
CREATE TABLE missions (id TEXT PRIMARY KEY,project TEXT NOT NULL REFERENCES projects(id),spec TEXT NOT NULL,state TEXT NOT NULL,cursor INTEGER DEFAULT 0,total INTEGER NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL,lease TEXT,expires INTEGER DEFAULT 0,issue TEXT,output TEXT,receipt TEXT,pinned INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE INDEX missions_active ON missions(state,updated);
--> statement-breakpoint
CREATE INDEX missions_project ON missions(project,created);
--> statement-breakpoint
CREATE TABLE handoffs (mission TEXT NOT NULL REFERENCES missions(id),step INTEGER NOT NULL,employee TEXT NOT NULL,phase INTEGER NOT NULL,round INTEGER NOT NULL,text TEXT NOT NULL,provider TEXT NOT NULL,duration INTEGER NOT NULL,usage TEXT,PRIMARY KEY(mission,step));
