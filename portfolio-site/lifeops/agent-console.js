const by = (id) => document.getElementById(id);
const siteId = new URLSearchParams(location.search).get("site") || "";
const base = "/lifeops/agent/api/";
const print = (data) =>
  (by("result").textContent = JSON.stringify(data, null, 2));
async function call(path, method = "GET", data, key, token) {
  if (!/^[a-z0-9_/-]+(\?[^#]*)?$/i.test(path))
    throw Error("Use a relative resource path");
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(siteId ? { "X-LifeOps-Site": siteId } : {}),
      ...(method === "GET"
        ? {}
        : {
            "Content-Type": "application/json",
            "Idempotency-Key": key || crypto.randomUUID(),
          }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: method === "GET" ? undefined : JSON.stringify(data),
  });
  if (
    r.status === 401 &&
    !["join", "exchange", "capabilities", "start"].includes(path)
  ) {
    location.reload();
    return;
  }
  const result = r.headers.get("Content-Disposition")
    ? {
        download:
          base + path + (siteId ? "?site=" + encodeURIComponent(siteId) : ""),
      }
    : await r.json();
  if (!r.ok)
    throw Object.assign(Error(result.error), { result, status: r.status });
  return result;
}
async function openConsole() {
  const start = await call("start");
  const me = start.capabilities;
  by("entry").hidden = true;
  by("console").hidden = false;
  by("status").textContent = [
    me.site || "Private LifeOps",
    me.actor,
    me.scopes.join(", "),
  ].join(" · ");
  by("key").value = crypto.randomUUID();
  print(start);
}
for (const b of document.querySelectorAll("[data-key]"))
  b.onclick = () => {
    const p = by("pin"),
      k = b.dataset.key;
    p.value =
      k === "Clear"
        ? ""
        : k === "⌫"
          ? p.value.slice(0, -1)
          : (p.value + k).slice(0, 6);
    p.focus();
  };
by("login").onsubmit = async (e) => {
  e.preventDefault();
  const pin = by("pin").value;
  by("pin").value = "";
  by("message").textContent = "Checking access…";
  try {
    await call("join", "POST", { pin });
    await openConsole();
  } catch (err) {
    by("message").textContent = err.message;
  }
};
for (const path of [
  "start",
  "briefings?view=daily",
  "changes",
  "records",
  "onwatch/capabilities",
  "onwatch/context",
]) {
  const button = document.createElement("button");
  button.textContent = path;
  button.onclick = () => {
    by("method").value = "GET";
    by("path").value = path;
    by("command").requestSubmit();
  };
  by("reads").append(button);
}
by("command").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const method = by("method").value;
    const result = await call(
      by("path").value.trim(),
      method,
      method === "GET" ? null : JSON.parse(by("payload").value),
      by("key").value,
    );
    print(result);
    if (method !== "GET") by("key").value = crypto.randomUUID();
  } catch (err) {
    print(err.result || { error: err.message });
  }
};
by("logout").onclick = async () => {
  await call("logout", "POST", {});
  location.reload();
};
openConsole().catch((e) => {
  if (by("console").hidden) {
    by("entry").hidden = false;
    by("pin").focus();
  } else print({ error: e.message });
  if (e.status !== 401) by("message").textContent = e.message;
});
by("individual").onsubmit = async (e) => {
  e.preventDefault();
  const field = e.currentTarget.querySelector("input"),
    code = field.value.trim();
  field.value = "";
  try {
    await call("exchange", "POST", {}, null, code);
    await openConsole();
  } catch (err) {
    by("message").textContent = err.message;
  }
};
