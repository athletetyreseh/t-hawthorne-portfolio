import { ddl } from "./schema.js";
export const validSite = (id) => /^[0-9a-f]{32}$/.test(id);
const tables =
  /\b(items|events|credentials|limits|alerts|deliveries|subscriptions|health|audit)\b/g;
function prefix(id) {
  if (!validSite(id)) throw Error("Invalid site");
  return "lo_" + id + "_";
}
// Only internal constant SQL goes here. Every user value is a bound parameter.
export function siteEnv(env, id) {
  const ns = prefix(id);
  const files = env.FILES,
    dir = "sites/" + id + "/";
  const db = env.LIFE;
  return {
    ...env,
    siteId: id,
    EMAIL_ENABLED: "no",
    EMPLOYEE_APPROVED: "no",
    LIFE: {
      siteId: id,
      prepare(q) {
        const scoped = q.replace(tables, ns + "$1");
        if (scoped === q) throw Error("Unscoped site query");
        return db.prepare(scoped);
      },
      batch: (queries) => db.batch(queries),
    },
    FILES: {
      get: (k) => files.get(dir + k),
      put: (k, ...args) => files.put(dir + k, ...args),
    },
    ALERTS: { send: (data) => env.ALERTS.send({ ...data, siteId: id }) },
  };
}
export async function provision(db, name) {
  const lookup = () =>
    db
      .prepare("SELECT id,enabled FROM life_sites WHERE site=?")
      .bind(name)
      .first();
  let row = await lookup();
  if (row) return row;
  const id = crypto.randomUUID().replaceAll("-", ""),
    ns = prefix(id);
  const statements = ddl.map((q) =>
    db.prepare(
      q
        .replace(tables, ns + "$1")
        .replace(/(CREATE (?:INDEX|TRIGGER) )(\w+)/, "$1" + ns + "$2"),
    ),
  );
  statements.push(
    db
      .prepare("INSERT INTO life_sites(id,site,created) VALUES(?,?,?)")
      .bind(id, name, Date.now()),
  );
  statements.push(
    db
      .prepare(
        "INSERT INTO " +
          ns +
          "items(id,space,kind,data,actor,creator,created,updated,action) VALUES('professional','professional','workspaces',?,'system','system',0,0,'create')",
      )
      .bind(JSON.stringify({ title: name })),
  );
  try {
    await db.batch(statements);
  } catch (e) {
    row = await lookup();
    if (!row) throw e;
    return row;
  }
  return { id, enabled: 1 };
}
export async function siteAgent(db, site, manager) {
  const id = "service:" + manager.siteId;
  const read = () =>
    db
      .prepare(
        "SELECT digest,enabled,role FROM ow_members WHERE id=? AND site=?",
      )
      .bind(id, site)
      .first();
  let m = await read();
  if (!m) {
    const digest = crypto.randomUUID() + crypto.randomUUID();
    const value = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(digest),
    );
    const hex = Array.from(new Uint8Array(value), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    await db.batch([
      db
        .prepare(
          "INSERT OR IGNORE INTO ow_members SELECT ?,?,'OnWatch Agent',?,'Supervisor',?,1 WHERE EXISTS (SELECT 1 FROM ow_members WHERE id=? AND site=? AND role='Site manager' AND enabled=1)",
        )
        .bind(
          id,
          site,
          hex,
          JSON.stringify([
            "analytics",
            "reports",
            "review",
            "patrol",
            "schedule",
            "operations",
          ]),
          manager.id,
          site,
        ),
      db
        .prepare("UPDATE ow_versions SET version=version+1 WHERE site=?")
        .bind(site),
      db
        .prepare("INSERT INTO ow_audit VALUES(?,?,?,?,?)")
        .bind(site, manager.id, Date.now(), "connect-agent", id),
    ]);
    m = await read();
  }
  return m?.enabled && m.role !== "Site manager" ? m.digest : null;
}
