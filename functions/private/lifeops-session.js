// /private middleware verifies the Access JWT and derives the owner identity.
import { ownerEmailFor } from "../_shared/private-access.js";
import { hash } from "../_shared/onwatch.js";
export async function onRequest({ data, env, request }) {
  const url = new URL(request.url);
  const user = data?.privateUser;
  if (
    !user?.isAdmin ||
    user.email !== ownerEmailFor({ env }) ||
    url.hostname !== "t-hawthorne.com" ||
    !data?.accessExpires
  )
    return new Response("Owner sign-in required", { status: 403 });
  if (
    request.method !== "GET" &&
    (request.method !== "POST" || request.headers.get("Origin") !== url.origin)
  )
    return new Response(null, { status: 403 });
  const ttl = Math.min(
    30 * 86400,
    data.accessExpires - Math.floor(Date.now() / 1000),
  );
  if (ttl <= 0) return new Response(null, { status: 401 });
  const secret = crypto.randomUUID() + crypto.randomUUID();
  await env.LIFE.prepare(
    "INSERT INTO credentials(hash,id,name,spaces,scopes,expires,kind) VALUES(?,'owner','Owner','[]','[]',?,'session')",
  )
    .bind(await hash(secret), Date.now() + ttl * 1000)
    .run();
  const headers = {
    "Cache-Control": "private,no-store",
    "Set-Cookie":
      "__Secure-life=" +
      secret +
      "; Path=/lifeops/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
      ttl,
  };
  if (request.method === "GET")
    return new Response(null, {
      status: 303,
      headers: { ...headers, location: "/onwatch/lifeops/" },
    });
  return new Response(null, { status: 204, headers });
}
