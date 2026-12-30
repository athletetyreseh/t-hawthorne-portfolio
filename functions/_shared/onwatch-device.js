// A remembered browser only stores a random revocable session handle.
// Never return the original OnWatch key to a remembered browser.
import { hash, reply } from "./onwatch.js";
const cookieName = "__Host-ow-device";
const seconds = 30 * 24 * 3600;
const current = (req) =>
  (req.headers.get("Cookie") || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
export const watchDb = (env) =>
  env.LIFE_ISOLATE_WATCH === "yes" ? env.LIFE : env.SCHEDULER_DB;
export async function resolveDevice(request, env) {
  const cookie = current(request);
  const url = new URL(request.url);
  if (
    !cookie ||
    (request.headers.get("Origin") !== url.origin &&
      !(
        request.method === "GET" &&
        request.headers.get("Sec-Fetch-Site") === "same-origin"
      ))
  )
    return null;
  const row = await env.LIFE.prepare(
    "SELECT id,name FROM credentials WHERE hash=? AND kind='device' AND revoked=0 AND expires>?",
  )
    .bind(await hash(cookie), Date.now())
    .first();
  if (!row) return null;
  const m = await watchDb(env)
    .prepare(
      "SELECT id,digest,site,name,role,rights FROM ow_members WHERE enabled=1 AND id=?",
    )
    .bind(row.name)
    .first();
  return m && row.id === "device:" + (await hash(m.digest)) ? m : null;
}
export async function remember(request, env, member, response) {
  const old = current(request);
  if (old)
    await env.LIFE.prepare(
      "DELETE FROM credentials WHERE kind='device' AND hash=?",
    )
      .bind(await hash(old))
      .run();
  const token = member ? crypto.randomUUID() + crypto.randomUUID() : "";
  if (member)
    await env.LIFE.prepare(
      "INSERT INTO credentials(hash,id,name,spaces,scopes,expires,kind) VALUES(?,?,?,'[]','[]',?,'device')",
    )
      .bind(
        await hash(token),
        "device:" + (await hash(member.digest)),
        member.id,
        Date.now() + seconds * 1000,
      )
      .run();
  response.headers.append(
    "Set-Cookie",
    cookieName +
      "=" +
      token +
      "; Path=/; Max-Age=" +
      (member ? seconds : 0) +
      "; HttpOnly; Secure; SameSite=Strict",
  );
  return response;
}
export async function device({ request, env }) {
  const url = new URL(request.url);
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin)
    return reply({}, 403);
  if (url.searchParams.has("logout"))
    return remember(request, env, null, reply({ ok: true }));
  const key = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S{24,256})$/)?.[1];
  if (!key) return reply({ active: !!(await resolveDevice(request, env)) });
  const m = await watchDb(env)
    .prepare("SELECT id,digest FROM ow_members WHERE enabled=1 AND digest=?")
    .bind(await hash(key))
    .first();
  if (!m) return reply({ error: "Invalid or inactive OnWatch key" }, 403);
  return remember(request, env, m, reply({ active: true }));
}

export async function memberDigest(db,key){
  const digest=await hash(key)
  if(!key.startsWith('owm_'))return digest
  const row=await db.prepare('SELECT m.digest FROM ow_mobile t JOIN ow_members m ON m.id=t.member WHERE t.token=? AND t.expires>? AND m.enabled=1').bind(digest,Date.now()).first()
  if(!row)throw Object.assign(new Error('Sign in again'),{status:403})
  return row.digest
}

// A remembered site credential alone does not grant access to an account profile.
export async function profileSession(request,db){
  const cookie=request.headers.get('Cookie')?.split(';').map(part=>part.trim())
    .find(part=>part.startsWith('__Host-ow-account='))?.slice('__Host-ow-account='.length)
  if(!cookie)return null
  const row=await db.prepare('SELECT account FROM ow_sessions WHERE token=? AND expires>?')
    .bind(await hash(cookie),Date.now()).first()
  return row?.account||null
}
