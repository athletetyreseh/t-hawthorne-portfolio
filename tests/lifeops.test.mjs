import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { onRequest } from "../lifeops/api.js";
import { defaults, advance, finish, inspect } from "../lifeops/engine.js";
import worker, { tick } from "../lifeops/worker.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("lifeops/migrations/0001_core.sql", "utf8"));
const queue = [],
  files = new Map();
const env = {
  LIFE: {
    prepare(q) {
      let stmt = db.prepare(q);
      return {
        bind(...a) {
          return {
            first: async () => stmt.get(...a),
            all: async () => ({ results: stmt.all(...a) }),
            run: async () => ({ meta: stmt.run(...a) }),
          };
        },
      };
    },
    batch: (a) => Promise.all(a.map((x) => x.run())),
  },
  FILES: { put: (k, v) => files.set(k, v) },
  ALERTS: { send: (m) => queue.push(m) },
};
for (const id of ["owner", "a", "b", "reader"]) {
  db.prepare(
    "INSERT INTO credentials(hash,id,name,spaces,scopes,expires,kind) VALUES(?,?,?,?,?,?,?)",
  ).run(
    createHash("sha256").update(id).digest("hex"),
    id,
    id,
    '["personal"]',
    id === "reader"
      ? '["read"]'
      : '["read","write","resolve","structure","propose"]',
    Date.now() + 3600000,
    id === "owner" ? "session" : "agent",
  );
}
async function api(
  path,
  body,
  agent = "a",
  method = body ? "POST" : "GET",
  key = crypto.randomUUID(),
) {
  const request = new Request(
    "https://test/lifeops/" + (path === "mcp" ? path : "api/v1/" + path),
    {
      method,
      headers: {
        ...(agent === "owner"
          ? { Cookie: "__Secure-life=owner", Origin: "https://test" }
          : { Authorization: "Bearer " + agent }),
        "Idempotency-Key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  const res = await onRequest({ request, env });
  return { status: res.status, ...(await res.json()) };
}
test("time zones, month-end, leap day, holidays, quiet hours and escalation", () => {
  assert.equal(
    advance("2024-02-29", { unit: "years", every: 1 }, defaults),
    "2025-02-28",
  );
  assert.equal(
    advance(
      "2026-05-22",
      { unit: "businessDays", every: 1 },
      { ...defaults, holidays: ["2026-05-25"] },
    ),
    "2026-05-26",
  );
  const jan = { due: "2026-01-31", rule: { unit: "months", every: 1 } };
  const feb = finish(jan, "complete", defaults, 1);
  assert.equal(feb.due, "2026-02-28");
  assert.equal(finish(feb, "complete", defaults, 2).due, "2026-03-31");
  const r = { data: { expiration: "2026-07-01" } };
  assert.equal(inspect(r, defaults, Date.parse("2026-07-01T06:00Z")).days, 1);
  assert.equal(
    inspect(r, defaults, Date.parse("2026-07-01T06:00Z")).notices.length,
    0,
  );
  assert.match(
    inspect(r, defaults, Date.parse("2026-07-04T16:00Z")).notices[0].message,
    /Urgent/,
  );
  for (const n of defaults.intervals)
    assert.match(
      inspect(r, defaults, Date.parse("2026-07-01T16:00Z") - n * 86400000)
        .notices[0].id,
      new RegExp("/" + n + "/"),
    );
});
test("two agents share records, reject stale writes, isolate workspaces, maintain cursors", async () => {
  const data = {
    space: "personal",
    title: "License",
    expiration: "2030-01-02",
  };
  const r = await api("records", data, "a", "POST", "key");
  assert.ok(r.id, JSON.stringify(r));
  assert.equal((await api("records", data, "a", "POST", "key")).id, r.id);
  assert.equal((await api("records", data, "b")).status, 409);
  assert.equal((await api("records", data, "reader")).status, 403);
  assert.equal(
    (await api("records", { ...data, space: "professional" })).status,
    403,
  );
  const url = "records/" + r.id;
  const edits = await Promise.all(
    ["a", "b"].map((agent) =>
      api(url, { version: 1, nextAction: agent }, agent, "PATCH"),
    ),
  );
  assert.deepEqual(edits.map((e) => e.status).sort(), [200, 409]);
  const changes = await api("changes", undefined, "b");
  assert.ok(changes.items.some((e) => e.id === r.id));
  await api("cursor", { seq: changes.next }, "b");
  assert.equal((await api("changes", undefined, "b")).items.length, 0);
  assert.equal(
    (await api(url + "/renew", { version: 2, expiration: "2031-01-02" })).data
      .expiration,
    "2031-01-02",
  );
  assert.equal((await api("history?id=" + r.id)).items.length, 3);
  assert.equal(
    (
      await api("mcp", {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "lifeops_get", arguments: { path: url } },
      })
    ).result.isError,
    undefined,
  );
  assert.equal((await api("capabilities", undefined, "invalid")).status, 401);
});
test("monitor survives retries, acknowledgment leaves records open, owner can restore", async () => {
  const r = await api("records", {
    title: "Find missing date",
    space: "personal",
  });
  const time = Date.parse("2026-07-01T16:00Z");
  await tick(env, time);
  await tick(env, time);
  const alerts = await api("alerts");
  const a = Object.values(alerts).filter((x) => x.item === r.id);
  assert.equal(a.length, 1);
  await api("alerts/item/ack", { id: a[0].id });
  assert.ok((await api("queue?view=missing")).items.some((x) => x.id === r.id));
  await worker.queue(
    { messages: queue.map((body) => ({ body, ack() {} })) },
    env,
  );
  assert.ok(files.has("backup/2026-07-01/manifest"));
  assert.equal(
    (
      await api(
        "records/" + r.id + "/trash",
        { version: 1, confirm: r.id },
        "owner",
      )
    ).data.deleted,
    true,
  );
  assert.ok(
    !(await api("records/" + r.id + "/restore", { version: 2 }, "owner")).data
      .deleted,
  );
});
test("agent review, employee controls, protected edits, audit and bulk", async () => {
  const cat = db
    .prepare(
      "SELECT id FROM items WHERE json_extract(data,'$.employee')=1 LIMIT 1",
    )
    .get();
  assert.equal(
    (
      await api(
        "records",
        { title: "Synthetic", space: "professional", category: cat.id },
        "owner",
      )
    ).status,
    403,
  );
  const p = await api("proposals", { space: "personal", title: "Review me" });
  assert.equal(
    (await api("proposals/" + p.id + "/approve", { version: 1 })).status,
    403,
  );
  assert.ok(
    (await api("proposals/" + p.id + "/approve", { version: 1 }, "owner")).data
      .approved,
  );
  assert.equal(
    (
      await api("bulk", {
        items: [{ data: { space: "personal", title: "Test item" } }],
      })
    ).results.length,
    1,
  );
  assert.equal((await api("audit")).status, 403);
});
test("revocable credentials and JSON-only CSRF controls", async () => {
  const permission = await api(
    "agents",
    { name: "Simulated browser", spaces: ["personal"], scopes: ["read"] },
    "owner",
  );
  assert.ok(permission.secret);
  assert.equal(
    (await api("capabilities", undefined, permission.secret)).actor,
    permission.id,
  );
  await api("agents/" + permission.id, {}, "owner");
  assert.equal(
    (await api("capabilities", undefined, permission.secret)).status,
    401,
  );
  const res = await onRequest({
    env,
    request: new Request("https://test/lifeops/api/v1/records", {
      method: "POST",
      headers: { cookie: "__Secure-life=owner", Origin: "https://other" },
    }),
  });
  assert.equal(res.status, 403);
});
test("invalid dates rejected and unknown renewal remains visible", async () => {
  assert.equal(
    (
      await api("records", {
        title: "No guesses",
        space: "personal",
        expiration: "2030-02-30",
      })
    ).status,
    400,
  );
  const row = await api("records", {
    title: "Registration",
    space: "personal",
    expiration: "2030-01-03",
  });
  const renewed = await api("records/" + row.id + "/renew", { version: 1 });
  assert.ok(renewed.data.clarify);
  assert.equal(renewed.data.expiration, null);
});
test("failed delivery retries with send receipts and no duplicate sends", async () => {
  const old = global.fetch;
  let calls = 0;
  global.fetch = async () =>
    new Response(null, { status: ++calls === 1 ? 503 : 200 });
  try {
    const e = {
      ...env,
      RESEND_KEY: "simulation",
      MAIL_TO: "owner@example.invalid",
      MAIL_FROM: "test@example.invalid",
      EMAIL_ENABLED: "yes",
    };
    const batch = { messages: [{ body: { id: "retry" }, ack() {} }] };
    db.exec(
      "INSERT INTO alerts(id,space,item,message,created,state) VALUES('retry','personal','','test',1,'queued')",
    );
    await worker.queue(batch, e);
    assert.equal(
      db.prepare("SELECT state FROM alerts WHERE id='retry'").get().state,
      "pending",
    );
    db.exec("UPDATE alerts SET state='queued' WHERE id='retry'");
    await worker.queue(batch, e);
    await worker.queue(batch, e);
    assert.equal(calls, 2);
    assert.equal(
      db.prepare("SELECT state FROM alerts WHERE id='retry'").get().state,
      "delivered",
    );
  } finally {
    global.fetch = old;
  }
});
import { parseEntry } from "../lifeops/engine.js";
test("quick entry does not guess dates", () => {
  assert.equal(
    parseEntry("Registration expires March 15, 2030").expiration,
    "2030-03-15",
  );
  assert.ok(parseEntry("Certification expires March 15.").clarify);
  assert.ok(parseEntry("Report due 2026-02-29").clarify);
});
test("OnWatch console uses separate, revocable operational sessions", async () => {
  const req = (path, body, cookie = "", ip = "127.0.0.1") =>
    onRequest({
      env,
      request: new Request("https://test/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          Cookie: cookie,
          "CF-Connecting-IP": ip,
          Origin: "https://test",
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    });
  const base = "lifeops/agent/api/";
  assert.match(await (await req("onwatch/lifeops/agent/")).text(), /six-digit/);
  assert.equal((await req("lifeops/agent/")).status, 302);
  assert.equal(
    (await req(base + "records", null, "__Secure-life=owner")).status,
    401,
  );
  assert.equal((await req(base + "join", { pin: "012345" })).status, 503);
  assert.equal(
    (await api("access-code", { pin: "012345" }, "owner")).enabled,
    true,
  );
  for (let i = 0; i < 5; i++)
    assert.equal((await req(base + "join", { pin: "111111" })).status, 401);
  assert.equal((await req(base + "join", { pin: "012345" })).status, 429);
  const enter = async () => {
    const r = await req(base + "join", { pin: "012345" }, "", "127.0.0.2");
    assert.equal(r.status, 200);
    return r.headers.get("set-cookie").split(";")[0];
  };
  const a = await enter(),
    b = await enter();
  let r = await req(
    base + "records",
    { space: "professional", title: "Synthetic task" },
    a,
  );
  assert.equal(r.status, 200);
  const item = await r.json();
  assert.match(item.creator, /^join:/);
  assert.equal((await req(base + "records/" + item.id, null, b)).status, 200);
  assert.notEqual(
    (await (await req(base + "capabilities", null, b)).json()).actor,
    item.creator,
  );
  assert.equal((await req(base + "agents", null, a)).status, 403);
  assert.equal(
    (await req(base + "access-code", { disable: true }, a)).status,
    403,
  );
  assert.equal(
    (await api("access-code", { disable: true }, "owner")).enabled,
    false,
  );
  assert.equal((await req(base + "records", null, b)).status, 401);
});
import { bootstrap, workspace } from "../functions/_shared/onwatch.js";
test("Linked OnWatch agent previews and edits in one site only, handles conflicts and loses access on revocation", async () => {
  const store = new DatabaseSync(":memory:");
  const watch = (env.SCHEDULER_DB = {
    prepare(q) {
      return {
        q,
        args: [],
        bind(...args) {
          this.args = args;
          return this;
        },
        async first() {
          return store.prepare(q).get(...this.args);
        },
      };
    },
    async batch(stmts) {
      store.exec("BEGIN");
      try {
        const out = stmts.map(({ q, args }) =>
          /^SELECT/i.test(q)
            ? { results: store.prepare(q).all(...args) }
            : { meta: store.prepare(q).run(...args) },
        );
        store.exec("COMMIT");
        return out;
      } catch (e) {
        store.exec("ROLLBACK");
        throw e;
      }
    },
  });
  const manager = (await bootstrap(watch, "CityScape", "Synthetic owner")).key;
  const other = (await bootstrap(watch, "Market Hall", "Other site")).key;
  const member = (
    await workspace(watch, manager, {
      op: "invite",
      role: "Supervisor",
      name: "Synthetic agent",
    })
  ).key;
  const pin = "583734";
  assert.equal(
    (await api("access-code", { pin, onwatchKey: manager }, "owner")).status,
    403,
  );
  const config = await api("access-code", { pin, onwatchKey: member }, "owner");
  assert.equal(config.linked, true);
  let cookie = "";
  const send = (path, body) =>
    onRequest({
      env,
      request: new Request("https://test/lifeops/agent/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          Origin: "https://test",
          Cookie: cookie,
          "Content-Type": "application/json",
          "CF-Connecting-IP": "127.0.0.3",
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    });
  cookie = (await send("join", { pin })).headers
    .get("set-cookie")
    .split(";")[0];
  const read = async () => (await send("onwatch/context")).json();
  const before = await read();
  assert.equal(before.site, "CityScape");
  const edit = {
    expectedRevision: before.revision,
    command: {
      op: "inventory",
      type: 1,
      label: "Test radio",
      holder: "",
      previous: "",
    },
  };
  assert.equal(
    (await (await send("onwatch/preview", edit)).json()).valid,
    true,
  );
  assert.equal((await read()).revision, before.revision);
  assert.equal((await send("onwatch/execute", edit)).status, 200);
  assert.equal((await send("onwatch/execute", edit)).status, 409);
  const current = await read();
  assert.equal(current.tools.equipment.length, 1);
  assert.equal((await workspace(watch, other, {})).tools.equipment.length, 0);
  assert.equal(
    (
      await send("onwatch/execute", {
        expectedRevision: current.revision,
        command: { ...edit.command, label: "Second radio" },
      })
    ).status,
    200,
  );
  await workspace(watch, manager, {
    op: "access",
    id: current.id,
    role: "Guard",
    rights: [],
    enabled: false,
  });
  assert.equal((await send("onwatch/context")).status, 403);
});
import { siteEnv } from "../lifeops/sites.js";
test("two organizations with the same site label isolate data, codes, monitoring, and current membership", async () => {
  const tmp = new DatabaseSync(":memory:");
  tmp.exec(readFileSync("lifeops/migrations/0001_core.sql", "utf8"));
  tmp.exec(readFileSync("lifeops/migrations/0002_sites.sql", "utf8"));
  const local = {
    prepare(q) {
      return {
        q,
        args: [],
        bind(...args) {
          this.args = args;
          return this;
        },
        async first() {
          return tmp.prepare(q).get(...this.args);
        },
        async all() {
          return { results: tmp.prepare(q).all(...this.args) };
        },
        async run() {
          return { meta: tmp.prepare(q).run(...this.args) };
        },
      };
    },
    async batch(stmts) {
      tmp.exec("BEGIN");
      try {
        const rows = stmts.map(({ q, args }) =>
          /^SELECT/i.test(q)
            ? { results: tmp.prepare(q).all(...args) }
            : { meta: tmp.prepare(q).run(...args) },
        );
        tmp.exec("COMMIT");
        return rows;
      } catch (error) {
        tmp.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const messages = [];
  const e = {
    ...env,
    LIFE: local,
    SCHEDULER_DB: local,
    ALERTS: { send: (m) => messages.push(m) },
  };
  const one = (await bootstrap(local, "North / Main", "Owner A")).key,
    two = (await bootstrap(local, "South / Main", "Owner B")).key;
  const call = async (path, body, site = "", cookie = "", key = "") => {
    const r = await onRequest({
      env: e,
      request: new Request(
        "https://test/lifeops/" +
          (path.startsWith("agent/") ? "" : "api/v1/") +
          path,
        {
          method: body ? "POST" : "GET",
          headers: {
            "X-LifeOps-Site": site,
            Origin: "https://test",
            "Content-Type": "application/json",
            "CF-Connecting-IP": "192.0.2.1",
            "Idempotency-Key": crypto.randomUUID(),
            Cookie: cookie,
            ...(key ? { Authorization: "Bearer " + key } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        },
      ),
    });
    return {
      code: r.status,
      token: r.headers.get("set-cookie")?.split(";")[0],
      ...(await r.json()),
    };
  };
  const login = (k) => call("site-login", {}, "", "", k);
  const a = await login(one),
    b = await login(two);
  assert.ok(
    a.site && b.site && a.site !== b.site,
    JSON.stringify([a.code, b.code]),
  );
  assert.equal((await call("capabilities", null, b.site, a.token)).code, 401);
  const item = await call(
    "records",
    {
      space: "professional",
      title: "Synthetic",
      policy: { quietStart: 0, quietEnd: 0 },
    },
    a.site,
    a.token,
  );
  assert.equal(item.code, 200);
  assert.equal(
    (await call("records/" + item.id, null, b.site, b.token)).code,
    404,
  );
  assert.equal(
    (await call("workspaces", null, a.site, a.token)).items.length,
    1,
  );
  assert.equal(
    (await call("access-code", { pin: "345612" }, a.site, a.token)).linked,
    true,
  );
  assert.equal(
    (await call("agent/api/join", { pin: "345612" }, b.site)).code,
    503,
  );
  const g = await call("agent/api/join", { pin: "345612" }, a.site);
  assert.equal(
    (await call("agent/api/onwatch/context", null, a.site, g.token)).site,
    "North / Main",
  );
  assert.equal(
    (await call("agent/api/records", null, b.site, g.token)).code,
    401,
  );
  const member = (
    await workspace(local, one, {
      op: "invite",
      role: "Guard",
      name: "New member",
    })
  ).key;
  assert.equal((await login(member)).code, 403);
  const id = (await workspace(local, member, {})).id;
  await workspace(local, one, {
    op: "access",
    id,
    role: "Guard",
    rights: ["lifeops"],
    enabled: true,
  });
  const guard = await login(member);
  assert.equal(
    (await call("records", null, a.site, guard.token)).items.length,
    1,
  );
  assert.equal(
    (await call("access-code", { pin: "234501" }, a.site, guard.token)).code,
    403,
  );
  await workspace(local, one, {
    op: "access",
    id,
    role: "Guard",
    rights: [],
    enabled: true,
  });
  assert.equal((await call("records", null, a.site, guard.token)).code, 401);
  await tick(siteEnv(e, a.site));
  await tick(siteEnv(e, b.site));
  assert.ok(messages.some((x) => x.siteId === a.site));
  assert.ok(!messages.some((x) => x.siteId === b.site));
  assert.equal((await call("alerts", null, b.site, b.token))[0], undefined);
});
import { onRequest as ownerSignIn } from "../functions/private/lifeops-session.js";
import { device, resolveDevice } from "../functions/_shared/onwatch-device.js";
import { onRequestPost as webSync } from "../functions/onwatch/v1.js";
test("only the verified owner can resume and the browser session expires with Access", async () => {
  const request = new Request(
    "https://t-hawthorne.com/private/lifeops-session",
    { method: "POST", headers: { Origin: "https://t-hawthorne.com" } },
  );
  const data = {
    privateUser: { isAdmin: true, email: "owner@example.com" },
    accessExpires: Math.floor(Date.now() / 1000) + 1800,
  };
  const ownerEnv = { ...env, OWNER_EMAIL: "owner@example.com" };
  assert.equal(
    (await ownerSignIn({ request, env: ownerEnv, data: {} })).status,
    403,
  );
  const r = await ownerSignIn({ request, env: ownerEnv, data });
  assert.equal(r.status, 204);
  const cookie = r.headers.get("Set-Cookie");
  assert.match(cookie, /HttpOnly; Secure/);
  assert.ok(Number(cookie.match(/Max-Age=(\d+)/)[1]) <= 1800);
  const get = (path) =>
    onRequest({
      env,
      request: new Request("https://t-hawthorne.com/lifeops/" + path, {
        headers: { Cookie: cookie },
      }),
    });
  assert.equal((await (await get("api/v1/capabilities")).json()).owner, true);
  assert.equal((await get("agent/api/start")).status, 401);
  const end = await onRequest({
    env,
    request: new Request("https://t-hawthorne.com/lifeops/api/v1/end", {
      method: "POST",
      headers: { Origin: "https://t-hawthorne.com", Cookie: cookie },
    }),
  });
  assert.equal(end.status, 200);
  assert.equal((await get("api/v1/capabilities")).status, 401);
});
test("remembered browser and Android bearer share a workspace, sign-out invalidates the browser", async () => {
  const key = (await bootstrap(env.SCHEDULER_DB, "Device test", "Manager")).key;
  const req = (path, token, cookie = "") =>
    new Request("https://test/onwatch/" + path, {
      method: "POST",
      headers: {
        Origin: "https://test",
        Authorization: token,
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
  const r = await device({ env, request: req("device", "Bearer " + key) });
  const cookie = r.headers.get("Set-Cookie");
  assert.ok(cookie && !cookie.includes(key));
  assert.match(cookie, /Max-Age=2592000/);
  const remembered = req("v1", "Device", cookie);
  const native = await webSync({ env, request: req("v1", "Bearer " + key) });
  const browser = await webSync({ env, request: remembered });
  assert.equal(browser.status, 200);
  assert.deepEqual(await browser.json(), await native.json());
  await device({ env, request: req("device?logout=1", "", cookie) });
  assert.equal(await resolveDevice(remembered, env), null);
});
