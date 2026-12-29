export function agentPage() {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>OnWatch · LifeOps Agent</title>
<style>body{font:16px system-ui;background:#e8eef6;color:#183454;display:grid;place-items:center;min-height:95vh;margin:0}main{background:white;padding:32px;border:1px solid #bbc9d9;border-radius:14px;width:min(330px,85vw);box-shadow:0 12px 35px #18345418}h1{font-size:23px;margin-top:0}input,button{font:inherit;box-sizing:border-box}input{width:100%;padding:12px;text-align:center;font-size:28px;letter-spacing:8px;border:1px solid #9bafc7;border-radius:6px}.pad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:15px 0}button{padding:13px;border:1px solid #adbed2;border-radius:6px;background:#edf3fa;cursor:pointer}button[type=submit]{background:#214e7f;color:white;width:100%}p{line-height:1.5}#message{min-height:48px;font-size:14px}a{color:#214e7f}main{box-sizing:border-box;width:min(396px,93vw)}[hidden]{display:none!important}body:has(#console:not([hidden])){display:block;min-height:0;background:white;color:#111;margin:20px}#console{width:auto;padding:0;border:0;box-shadow:none;max-width:1200px}
#console{body{font:14px system-ui;margin:20px;color:#111;background:#fff;max-width:1200px}h1{font-size:20px}label{display:block;margin-top:12px}textarea,pre{font:13px ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}textarea{box-sizing:border-box;width:100%;min-height:210px}button,select,input{font:inherit;padding:6px;margin:4px 4px 4px 0}pre{background:#f4f4f4;padding:12px;max-height:60vh;overflow:auto}nav a{margin-right:16px}#status{font-weight:bold}}#console input{font:14px system-ui;text-align:left;letter-spacing:normal;width:min(460px,90%)}#console button{width:auto;font-size:14px;padding:8px}#console textarea{width:100%}#console pre{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><noscript>Enable JavaScript for the agent console or use the authenticated REST interface.</noscript><main id="entry" hidden><h1>OnWatch · LifeOps</h1><p>Enter your six-digit agent access code.</p><form method="post" id="login"><label for="pin">Access code</label><input id="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required autofocus><div class="pad">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "Clear", "0", "⌫"].map((k) => `<button type="button" data-key="${k}" aria-label="${k === "⌫" ? "Backspace" : k}">${k}</button>`).join("")}</div><button type="submit">Open LifeOps</button></form><p id="message" role="status" aria-live="polite">Five attempts per minute.</p><details><summary>Individual one-time code</summary><form id="individual"><input aria-label="Individual code" type="password" required autocomplete="off"><button type="submit">Connect</button></form></details><a href="/lifeops/guide">Agent contract</a></main>
<main id="console" hidden><h1>OnWatch · LifeOps Agent Console</h1>
<nav><a href="/lifeops/guide">Contract</a><a href="/lifeops/openapi.json">OpenAPI</a><code>MCP /lifeops/mcp/</code></nav>
<p id="status" role="status"></p><div id="reads"></div>
<p>OnWatch · GET onwatch/context for revision. POST onwatch/preview or onwatch/execute with {"expectedRevision": N, "command": {"op": "…"}}. On conflict reload context.</p><form id="command"><label>Method <select id="method"><option>GET</option><option>POST</option><option>PATCH</option></select></label>
<label>Resource <input id="path" value="queue?view=unresolved" required></label>
<label>JSON body<textarea id="payload" spellcheck="false">{}</textarea></label>
<label>Idempotency key <input id="key"></label><button type="submit">Execute</button><button id="logout" type="button">End session</button></form>
<pre id="result" aria-live="polite"></pre></main>
<script src="/lifeops/agent-console.js?v=site3"></script></body></html>`,
    {
      headers: {
        "content-type": "text/html;charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      },
    },
  );
}
