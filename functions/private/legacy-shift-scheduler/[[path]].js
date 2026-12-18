import { authenticateAccessRequest } from "../../_shared/auth.js";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff"
};

export async function onRequest({ request, env }) {
  // Never use the shared development authentication bypass for this page.
  const auth = await authenticateAccessRequest({ request, env: { ...env, SCHEDULER_DEV_BYPASS: "false" } });
  if (auth.response) return auth.response;
  if (!auth.isOwner) return new Response("Owner access required", { status: 403, headers });
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  url.pathname = "/tools/shift-scheduler/";
  url.search = "";
  const asset = await env.ASSETS.fetch(new Request(url, { method: request.method }));
  if (!asset.ok || !asset.headers.get("Content-Type")?.includes("text/html")) {
    return new Response("Schedule temporarily unavailable", { status: 503, headers });
  }
  return new Response(asset.body, {
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" }
  });
}
