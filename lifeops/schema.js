// Isolated site schema from 0001_core, without personal seed data.
export const ddl = [
  "CREATE TABLE items(\n id TEXT PRIMARY KEY, space TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),\n version INTEGER NOT NULL DEFAULT 1, actor TEXT NOT NULL, creator TEXT NOT NULL,\n created INTEGER NOT NULL, updated INTEGER NOT NULL, action TEXT NOT NULL, request TEXT UNIQUE, fingerprint TEXT,\n UNIQUE(space,kind,fingerprint))",
  "CREATE INDEX by_space ON items(space,kind,updated)",
  "CREATE TABLE events(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT,space TEXT,kind TEXT,data TEXT,version INTEGER,actor TEXT,updated INTEGER,action TEXT,request TEXT UNIQUE)",
  "CREATE INDEX changes ON events(space,seq)",
  "CREATE TRIGGER added AFTER INSERT ON items BEGIN\n INSERT INTO events(id,space,kind,data,version,actor,updated,action,request) VALUES(new.id,new.space,new.kind,new.data,new.version,new.actor,new.updated,new.action,new.request);\nEND",
  "CREATE TRIGGER edited AFTER UPDATE ON items BEGIN\n INSERT INTO events(id,space,kind,data,version,actor,updated,action,request) VALUES(new.id,new.space,new.kind,new.data,new.version,new.actor,new.updated,new.action,new.request);\nEND",
  "CREATE TABLE credentials(hash TEXT PRIMARY KEY,id TEXT,name TEXT,spaces TEXT,scopes TEXT,expires INTEGER,revoked INTEGER DEFAULT 0,kind TEXT,last INTEGER,cursor INTEGER DEFAULT 0)",
  "CREATE TABLE limits(id TEXT PRIMARY KEY,n INTEGER)",
  "CREATE TABLE alerts(id TEXT PRIMARY KEY,space TEXT,item TEXT,message TEXT,created INTEGER,ack INTEGER DEFAULT 0,state TEXT DEFAULT 'pending',attempt INTEGER DEFAULT 0,next INTEGER DEFAULT 0)",
  "CREATE INDEX pending ON alerts(state,next)",
  "CREATE TABLE deliveries(id TEXT,channel TEXT,status TEXT,at INTEGER,PRIMARY KEY(id,channel,at))",
  "CREATE TABLE subscriptions(id TEXT PRIMARY KEY,data TEXT)",
  "CREATE TABLE health(id TEXT PRIMARY KEY,at INTEGER,detail TEXT)",
  "CREATE TABLE audit(at INTEGER,actor TEXT,operation TEXT,target TEXT)",
];
