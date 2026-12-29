import { siteEnv } from "./sites.js";
import { inspect, policy, review, active, unpack, defaults } from "./engine.js";
import { DateTime } from "luxon";
import {
  ApplicationServerKeys,
  generatePushHTTPRequest,
  setWebCrypto,
} from "webpush-webcrypto";
setWebCrypto(crypto);
const sql = (db, q, ...args) => db.prepare(q).bind(...args);
const list = async (...args) => (await sql(...args).all()).results;
const beat = (db, id, detail) =>
  sql(
    db,
    "INSERT OR REPLACE INTO health VALUES(?,?,?)",
    id,
    Date.now(),
    detail,
  ).run();
async function backup(env, date) {
  const db = env.LIFE;
  if (
    (await sql(db, "SELECT detail FROM health WHERE id='backup'").first())
      ?.detail === date
  )
    return;
  const manifest = {};
  for (const table of ["items", "events", "audit", "alerts", "deliveries"]) {
    let offset = 0;
    for (;;) {
      const page = await list(
        db,
        "SELECT * FROM " + table + " ORDER BY rowid LIMIT 100 OFFSET ?",
        offset,
      );
      if (!page.length) break;
      await env.FILES.put(
        "backup/" + date + "/" + table + "/" + offset,
        JSON.stringify(page),
      );
      offset += page.length;
      if (page.length < 100) break;
    }
    manifest[table] = offset;
  }
  await env.FILES.put("backup/" + date + "/manifest", JSON.stringify(manifest));
  await beat(db, "backup", date);
}
export async function tick(env, now = Date.now()) {
  const db = env.LIFE;
  const rows = (await list(db, "SELECT * FROM items")).map(unpack),
    get = policy(rows);
  const notices = rows
    .filter((r) => r.kind === "records" && active(r.data))
    .flatMap((r) => inspect(r, get(r), now).notices);
  const p = {
    ...defaults,
    ...rows.find((x) => x.id === "global")?.data.policy,
  };
  const t = DateTime.fromMillis(now, { zone: p.zone }),
    date = t.toISODate();
  if (t.hour >= 7 && !inspect({ data: {} }, p, now).quiet) {
    for (const view of t.weekday === 1 ? ["daily", "weekly"] : ["daily"]) {
      const entries = review(
        rows,
        view,
        60,
        now,
        now - (view === "daily" ? 1 : 7) * 86400000,
      );
      for (const w of rows.filter((x) => x.kind === "workspaces")) {
        const n = entries.filter((r) => r.space === w.id).length;
        if (n)
          notices.push({
            id: view + "/" + date + "/" + w.id,
            item: "",
            space: w.id,
            message: view + " briefing · " + n + " items to review",
          });
      }
    }
  }
  for (let i = 0; i < notices.length; i += 40)
    await db.batch(
      notices
        .slice(i, i + 40)
        .map((n) =>
          sql(
            db,
            "INSERT OR IGNORE INTO alerts(id,space,item,message,created) VALUES(?,?,?,?,?)",
            n.id,
            n.space,
            n.item,
            n.message,
            now,
          ),
        ),
    );
  for (const r of await list(
    db,
    "SELECT id FROM alerts WHERE state IN ('pending','queued','sending') AND next<=? ORDER BY created LIMIT 50",
    now,
  )) {
    await sql(
      db,
      "UPDATE alerts SET state='queued',next=? WHERE id=?",
      now + 900000,
      r.id,
    ).run();
    await env.ALERTS.send({ id: r.id });
  }
  await beat(db, "monitor", "ok");
  await sql(
    db,
    "DELETE FROM limits WHERE id<?",
    String(Math.floor(now / 60000) - 2),
  ).run();
  await sql(
    db,
    "DELETE FROM credentials WHERE kind IN ('session','device') AND expires<?",
    now,
  ).run();
  await backup(env, date);
}
async function deliver(env, id) {
  const db = env.LIFE;
  const a = await sql(
    db,
    "UPDATE alerts SET state='sending',attempt=attempt+1,next=? WHERE id=? AND state='queued' RETURNING *",
    Date.now() + 900000,
    id,
  ).first();
  if (!a) return;
  const set = (s, delay = 0) =>
    sql(
      db,
      "UPDATE alerts SET state=?,next=? WHERE id=?",
      s,
      Date.now() + delay,
      id,
    ).run();
  const record =
    a.item && (await sql(db, "SELECT * FROM items WHERE id=?", a.item).first());
  if (a.ack || (a.item && (!record || !active(unpack(record).data))))
    return set("suppressed");
  if (record) {
    const r = unpack(record),
      p = policy(
        (
          await list(
            db,
            "SELECT * FROM items WHERE kind IN ('settings','categories','workspaces')",
          )
        ).map(unpack),
      )(r);
    const detail = inspect(r, p);
    if (detail.quiet) return set("pending", 300000);
    if (!detail.notices.some((n) => n.id === a.id)) return set("suppressed");
  }
  let failed = false;
  async function send(channel, fn) {
    if (
      await sql(
        db,
        "SELECT 1 FROM deliveries WHERE id=? AND channel=? AND status='sent'",
        id,
        channel,
      ).first()
    )
      return;
    let status = "sent";
    try {
      const response = await fn();
      if (!response.ok) {
        if ([404, 410].includes(response.status) && channel !== "email") {
          await sql(db, "DELETE FROM subscriptions WHERE id=?", channel).run();
          status = "expired";
        } else throw Error("Delivery failed");
      }
    } catch {
      failed = true;
      status = "retry";
    }
    await sql(
      db,
      "INSERT OR REPLACE INTO deliveries VALUES(?,?,?,?)",
      id,
      channel,
      status,
      Date.now(),
    ).run();
  }
  for (const s of await list(db, "SELECT * FROM subscriptions"))
    await send(s.id, async () => {
      const keys = await ApplicationServerKeys.fromJSON(JSON.parse(env.VAPID));
      const { headers, endpoint, body } = await generatePushHTTPRequest({
        applicationServerKeys: keys,
        target: JSON.parse(s.data),
        payload: "Open LifeOps to review your obligations.",
        adminContact: "https://t-hawthorne.com/lifeops/",
        ttl: 86400,
        urgency: a.message.startsWith("Urgent") ? "high" : "normal",
      });
      return fetch(endpoint, {
        headers,
        body,
        method: "POST",
        redirect: "error",
      });
    });
  if (
    env.RESEND_KEY &&
    env.MAIL_TO &&
    env.MAIL_FROM &&
    env.EMAIL_ENABLED === "yes"
  )
    await send("email", () =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.RESEND_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [env.MAIL_TO],
          subject: "LifeOps · Attention requested",
          text: "Review your obligations at https://t-hawthorne.com/lifeops/",
        }),
      }),
    );
  await set(
    failed ? (a.attempt >= 6 ? "failed" : "pending") : "delivered",
    300000 * 2 ** Math.min(a.attempt, 6),
  );
}
export default {
  async scheduled(event, env) {
    try {
      const sites = await list(
        env.LIFE,
        "SELECT id FROM life_sites WHERE enabled=1",
      );
      for (let start = 0; start < sites.length; start += 50)
        await env.ALERTS.sendBatch(
          sites
            .slice(start, start + 50)
            .map((s) => ({ body: { operation: "reconcile", siteId: s.id } })),
        );
      await tick(env);
    } catch (e) {
      await beat(env.LIFE, "error", e.name);
      throw e;
    }
  },
  async queue(batch, env) {
    for (const msg of batch.messages) {
      const id = msg.body.siteId;
      if (
        id &&
        !(await sql(
          env.LIFE,
          "SELECT 1 FROM life_sites WHERE id=? AND enabled=1",
          id,
        ).first())
      ) {
        msg.ack();
        continue;
      }
      const target = id ? siteEnv(env, id) : env;
      if (msg.body.operation === "reconcile") await tick(target);
      else await deliver(target, msg.body.id);
      msg.ack();
    }
  },
};
