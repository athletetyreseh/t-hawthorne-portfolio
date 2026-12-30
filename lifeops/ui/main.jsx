import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutDashboard,
  CalendarDays,
  Clock3,
  Users,
  Folder,
  Settings,
  Bell,
  FileText,
  Bot,
  Activity,
  Plus,
  Search,
  ArrowUpRight,
  ChevronRight,
  Menu,
  X,
  ShieldCheck,
  TriangleAlert,
  Timer,
  Inbox,
  Check,
  LogOut,
  Building2,
  CalendarClock,
  Tags,
  History,
  Paperclip,
  Trash2,
  ListChecks,
  RefreshCw,
} from "lucide-react";
import { DateTime } from "luxon";
import {
  parseEntry,
  review,
  active,
  policy,
  inspect,
  dates,
} from "../engine.js";
import "./style.css";
const siteId = new URLSearchParams(location.search).get("site") || "";
const siteQuery = siteId ? "?site=" + encodeURIComponent(siteId) : "";
const consoleLink = "/onwatch/lifeops/agent/" + siteQuery;
const agent = location.pathname.includes("/agent"),
  base = "/lifeops/api/v1/";
async function api(path, data, method = "POST", token) {
  const res = await fetch(base + path, {
    method: data ? method : "GET",
    headers: {
      ...(siteId ? { "X-LifeOps-Site": siteId } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data
        ? {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          }
        : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const out = await res.json();
  if (!res.ok)
    throw Error(
      out.error +
        (res.status === 409
          ? " · Reload and compare revisions before saving."
          : ""),
    );
  return out;
}
const nav = {
  Overview: LayoutDashboard,
  Upcoming: CalendarClock,
  Overdue: Timer,
  Calendar: CalendarDays,
  Timeline: Clock3,
  "All records": Folder,
  "Follow-ups": ListChecks,
  People: Users,
  Organizations: Building2,
  Staff: ShieldCheck,
  Categories: Tags,
  Documents: Paperclip,
  Notifications: Bell,
  Agents: Bot,
  Activity: History,
  Settings: Settings,
};
const collections = {
  People: "people",
  Organizations: "organizations",
  Categories: "categories",
  Documents: "attachments",
  Staff: "people",
};
const titles = {
  records: "obligation",
  people: "person",
  organizations: "organization",
  categories: "category",
  handoffs: "handoff",
  types: "record type",
  workspaces: "workspace",
  proposals: "proposal",
  settings: "settings",
};
const views = {
  "Next 7 days": "upcoming",
  Overview: "unresolved",
  Upcoming: "upcoming",
  Overdue: "overdue",
  "Follow-ups": "followups",
  "Needs dates": "missing",
  Prepare: "prepare",
  Daily: "daily",
  Weekly: "weekly",
};
const label = (s) =>
  s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
const local = (t) => new Date(t).toLocaleString();
function Logo() {
  return (
    <a className="logo" href="/onwatch/" aria-label="Return to OnWatch">
      <span>
        <Layers size={23} />
      </span>
      OnWatch · LifeOps
    </a>
  );
}
function Login({ act }) {
  return (
    <div className="welcome">
      <section>
        <Logo />
        <div className="orbit">
          <CalendarClock size={50} />
        </div>
        <p className="eyebrow">
          {agent ? "Agent access" : "Private workspace"}
        </p>
        <h1>{agent ? "Connect to LifeOps" : "Your operations center"}</h1>
        <p>
          {agent
            ? "Manage shared obligations through this console, REST or MCP. Each agent needs its own scoped credential."
            : "Track deadlines, renewals and follow-ups across your personal and professional workspaces."}
        </p>
        {agent ? (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let code = e.target.code.value;
                act(async () => {
                  await api("exchange", {}, "POST", code);
                  location.reload();
                });
              }}
            >
              <input
                name="code"
                type="password"
                placeholder="One-time access code"
                required
              />
              <button className="primary">Connect</button>
            </form>
            <Docs />
          </>
        ) : (
          <a
            className="primary"
            href={siteId ? "/onwatch/" : "/private/lifeops-session"}
          >
            {siteId ? "Sign in through OnWatch" : "Sign in with Cloudflare"}{" "}
            <ArrowUpRight />
          </a>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const key = e.currentTarget.member.value.trim();
            e.currentTarget.reset();
            act(async () => {
              const result = await api("site-login", {}, "POST", key);
              location.assign("/onwatch/lifeops/?site=" + result.site);
            });
          }}
        >
          <label>
            OnWatch site access
            <input
              name="member"
              type="password"
              autoComplete="off"
              placeholder="Personal OnWatch key"
              required
            />
          </label>
          <button className="primary">Open site workspace</button>
        </form>
        <footer>
          <a href={consoleLink}>{agent ? "Owner sign-in" : "Agent access"}</a>
          <a href="/onwatch/">OnWatch</a>
        </footer>
      </section>
    </div>
  );
}
function Docs() {
  return (
    <div className="docs">
      <p>
        REST · /lifeops/api/v1/
        <br />
        MCP · /lifeops/mcp/
        <br />
        Discovery · GET capabilities
      </p>
      <a href="/lifeops/guide.html">Integration guide ↗</a> ·{" "}
      <a href="/lifeops/openapi.json">OpenAPI ↗</a>
    </div>
  );
}
function App() {
  const [me, setMe] = useState(),
    [rows, setRows] = useState([]),
    [page, go] = useState(agent ? "Agents" : "Overview"),
    [space, setSpace] = useState(""),
    [q, search] = useState(""),
    [sort, setSort] = useState("Urgency"),
    [category, filter] = useState(""),
    [msg, tell] = useState(""),
    [modal, show] = useState(),
    [open, toggle] = useState(false),
    [alerts, notify] = useState([]),
    [health, report] = useState({}),
    [events, log] = useState([]),
    [agents, agentsSet] = useState([]),
    [picked, pick] = useState([]),
    [month, move] = useState(
      DateTime.now().setZone("America/Phoenix").startOf("month"),
    ),
    [busy, wait] = useState(false);
  async function act(fn) {
    try {
      wait(true);
      tell("");
      await fn();
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  async function refresh() {
    const cap = await api("capabilities");
    const getAll = async (kind) => {
      let a = [],
        p;
      do {
        p = (await api(kind + "?offset=" + a.length)).items;
        a.push(...p);
      } while (p.length === 200);
      return a;
    };
    const kinds = [
      "workspaces",
      "categories",
      "types",
      "people",
      "organizations",
      "records",
      "proposals",
      "handoffs",
      ...(cap.owner ? ["settings"] : []),
      ...(cap.scopes.includes("files") ? ["attachments"] : []),
    ];
    const [data, h, n, a, g] = await Promise.all([
      Promise.all(kinds.map(getAll)),
      api("health"),
      api("alerts"),
      api("activity"),
      cap.owner ? api("agents") : [],
    ]);
    setRows(data.flat());
    setMe(cap);
    report(h);
    notify(n);
    log(a.items);
    agentsSet(g);
  }
  useEffect(() => {
    if (me !== undefined && !me) return;
    if (!me)
      refresh().catch(async (e) => {
        if (/Sign in|expired/.test(e.message)) {
          try {
            if (!siteId) {
              const r = await fetch("/private/lifeops-session", {
                method: "POST",
                redirect: "manual",
              });
              if (r.status === 204) {
                await refresh();
                return;
              }
            } else {
              const result = await api("site-login", {});
              if (result.site === siteId) {
                await refresh();
                return;
              }
            }
          } catch {}
        }
        setMe(null);
        if (!/Sign in|expired/.test(e.message)) tell(e.message);
      });
    const i = setInterval(() => {
      if (!document.hidden && me)
        refresh().catch((e) => {
          if (/Sign in|expired/.test(e.message)) location.reload();
          else tell(e.message);
        });
    }, 120000);
    return () => clearInterval(i);
  }, [!!me]);
  if (!me)
    return (
      <>
        {me === null ? (
          <Login act={act} />
        ) : (
          <div className="welcome">
            <Logo />
          </div>
        )}
        {msg && (
          <button className="toast" onClick={() => tell("")}>
            {msg}
          </button>
        )}
      </>
    );
  const spaces = rows.filter((r) => r.kind === "workspaces"),
    items = (k) =>
      rows.filter((x) => x.kind === k && (!space || space === x.space)),
    find = (id) => rows.find((x) => x.id === id);
  const current = space || spaces[0]?.id,
    global = find("global"),
    get = policy(rows);
  const list = review(
    rows,
    views[page] || "unresolved",
    page === "Upcoming" ? 60 : page === "Next 7 days" ? 7 : 365,
    Date.now(),
    Date.now() - (page === "Weekly" ? 7 : 1) * 86400000,
  ).filter((x) => !space || space === x.space);
  const overdue = list.filter((x) => x.days !== null && x.days < 0),
    due = list.filter((x) => x.days !== null && x.days >= 0 && x.days <= 7),
    missing = list.filter((x) => x.missing);
  const backup = health.checks?.find((x) => x.id === "backup");
  const check = health.checks?.find((x) => x.id === "monitor"),
    stale =
      !check ||
      Date.now() - check.at > 900000 ||
      !backup ||
      Date.now() - backup.at > 93600000;
  const inbox = alerts.filter((a) => (!space || a.space === space) && !a.ack);
  const navigate = (p) => {
    go(p);
    search("");
    toggle(false);
    pick([]);
    filter("");
    window.scrollTo(0, 0);
  };
  const add = (kind = "records", data = {}) =>
    show({ kind, space: current, data });
  async function save(route, b, m) {
    await api(route, b, m);
    show(null);
    pick([]);
    await refresh();
  }
  const change = (r, a, extra = {}) =>
    act(() =>
      save(r.kind + "/" + r.id + "/" + a, { version: r.version, ...extra }),
    );
  const edit = (r, patch) =>
    act(() =>
      save(r.kind + "/" + r.id, { ...patch, version: r.version }, "PATCH"),
    );
  const matches = (r) =>
    (!category || r.data.category === category) &&
    (!q || JSON.stringify(r.data).toLowerCase().includes(q.toLowerCase()));
  const filtered = (
    q
      ? rows.filter((r) => !space || space === r.space)
      : collections[page]
        ? items(collections[page]).filter(
            (r) => page !== "Staff" || r.data.employee,
          )
        : page === "All records"
          ? items("records")
          : list
  ).filter(matches);
  if (sort === "Date")
    filtered.sort(
      (a, b) =>
        (inspect(a, get(a)).days ?? 999999) -
        (inspect(b, get(b)).days ?? 999999),
    );
  if (sort === "Title")
    filtered.sort((a, b) => a.data.title.localeCompare(b.data.title));
  const cards = (arr) =>
    arr.length ? (
      arr.map((r) => {
        const d = r.data,
          details = inspect(r, get(r)),
          days = details.days;
        return (
          <div className="row" key={r.id}>
            {r.kind === "records" && (
              <input
                type="checkbox"
                aria-label={"Select " + d.title}
                checked={picked.includes(r.id)}
                onChange={() =>
                  pick(
                    picked.includes(r.id)
                      ? picked.filter((x) => x !== r.id)
                      : [...picked, r.id],
                  )
                }
              />
            )}
            <button className="record" onClick={() => show(r)}>
              <strong>{d.title}</strong>
              <small>
                {find(r.space)?.data.title} ·{" "}
                {find(d.category)?.data.title || titles[r.kind] || r.kind}{" "}
                {d.nextAction && " · " + d.nextAction}
              </small>
            </button>
            {r.kind === "records" && (
              <>
                <select
                  aria-label="Priority"
                  value={d.priority || "normal"}
                  disabled={!active(d)}
                  onChange={(e) => edit(r, { priority: e.target.value })}
                >
                  {["low", "normal", "high", "urgent"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <span
                  className={
                    "pill " +
                    (days < 0
                      ? "red"
                      : days !== null && days <= 7
                        ? "amber"
                        : "")
                  }
                >
                  {d.deleted
                    ? "Trash"
                    : !active(d)
                      ? d.status
                      : days === null
                        ? "Needs date"
                        : days === 0
                          ? "Today"
                          : days < 0
                            ? -days + "d late"
                            : days + "d left"}
                </span>
              </>
            )}
            <button aria-label="Details" onClick={() => show(r)}>
              <ChevronRight />
            </button>
          </div>
        );
      })
    ) : (
      <div className="empty">
        <Inbox />
        <strong>Nothing here yet</strong>
        <small>New items will appear here.</small>
      </div>
    );
  const panel = (name, content) => (
    <section>
      <h3>{name}</h3>
      {content}
    </section>
  );
  const form = modal && (
    <Editor
      {...{ modal, show, rows, spaces, me, save, act, change, busy, events }}
    />
  );
  const stats = [
    ["Overdue", overdue.length, TriangleAlert, "red"],
    ["Next 7 days", due.length, CalendarClock, "amber"],
    ["Needs dates", missing.length, Clock3, "blue"],
    ["Open items", list.length, Layers, "green"],
  ];
  return (
    <div className="shell">
      <aside className={open ? "open" : ""}>
        <Logo />
        {me.site && <strong>{me.site}</strong>}
        <button className="close" onClick={() => toggle(false)}>
          <X />
        </button>
        <select
          aria-label="Workspace"
          value={space}
          onChange={(e) => {
            setSpace(e.target.value);
            navigate("Overview");
          }}
        >
          <option value="">All workspaces</option>
          {spaces.map((s) => (
            <option key={s.id} value={s.id}>
              {s.data.title}
            </option>
          ))}
        </select>
        {Object.entries(nav).map(([n, I], i) => (
          <React.Fragment key={n}>
            {[0, 7, 12].includes(i) && (
              <p className="eyebrow">
                {i === 0 ? "Operations" : i === 7 ? "Directory" : "System"}
              </p>
            )}
            <button
              className={page === n ? "selected" : ""}
              onClick={() => navigate(n)}
            >
              <I />
              {n}
              {n === "Notifications" && !!inbox.length && <b>{inbox.length}</b>}
            </button>
          </React.Fragment>
        ))}
        <button
          onClick={() =>
            act(async () => {
              await api("end", {});
              await fetch("/onwatch/device?logout=1", { method: "POST" });
              location.replace("/cdn-cgi/access/logout");
            })
          }
        >
          <LogOut /> Sign out
        </button>
      </aside>
      <main>
        <header>
          <button className="mobile" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <label className="search">
            <Search />
            <input
              placeholder="Search LifeOps"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button aria-label="Refresh" onClick={() => act(refresh)}>
            <RefreshCw />
          </button>
          <button
            aria-label="Notifications"
            onClick={() => navigate("Notifications")}
          >
            <Bell />
            {inbox.length || ""}
          </button>
          <button className="primary" onClick={() => add()}>
            <Plus />
            Quick add
          </button>
        </header>
        <article>
          <div className="heading">
            <div>
              <p className="eyebrow">
                {DateTime.now()
                  .setZone(global?.data.policy?.zone || me.defaults.zone)
                  .toFormat("cccc, LLLL d")}
              </p>
              <h1>{q ? "Search results" : page}</h1>
            </div>
            <span className={"pill " + (stale ? "red" : "green")}>
              ● {stale ? "Check monitor" : "Monitoring active"}
            </span>
          </div>
          {(health.failed > 0 || stale) && (
            <p className="warning">
              Monitoring needs attention · {health.failed || 0} failed
              deliveries. Check Settings.
            </p>
          )}
          {!q && page === "Overview" && (
            <>
              <div className="stats">
                {stats.map(([n, v, I, c], i) => (
                  <button
                    key={n}
                    onClick={() =>
                      navigate(
                        [
                          "Overdue",
                          "Next 7 days",
                          "Needs dates",
                          "All records",
                        ][i],
                      )
                    }
                  >
                    <I className={c} />
                    <strong>{v}</strong>
                    {n}
                  </button>
                ))}
              </div>
              <div className="tools">
                {["Daily", "Weekly", "Prepare", "Follow-ups"].map((x) => (
                  <button key={x} onClick={() => navigate(x)}>
                    {x}
                    {["Daily", "Weekly"].includes(x) ? " briefing" : ""}
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
            </>
          )}
          {(q ||
            views[page] ||
            page === "All records" ||
            collections[page]) && (
            <>
              <div className="tools">
                <select
                  aria-label="Category filter"
                  value={category}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">All categories</option>
                  {items("categories").map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.data.title}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  {["Urgency", "Date", "Title"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                {collections[page] && page !== "Documents" && (
                  <button
                    onClick={() =>
                      add(
                        collections[page],
                        page === "Staff" ? { employee: true } : {},
                      )
                    }
                  >
                    <Plus /> New {titles[collections[page]]}
                  </button>
                )}
                {picked.length > 0 &&
                  ["complete", "trash"].map((a) => (
                    <button
                      key={a}
                      onClick={() =>
                        act(async () => {
                          if (
                            !confirm(
                              a + " " + picked.length + " selected records?",
                            )
                          )
                            return;
                          const res = await api("bulk", {
                            confirm: "BULK",
                            items: picked.map((id) => ({
                              id,
                              action: a,
                              data: { version: find(id).version, confirm: id },
                            })),
                          });
                          pick([]);
                          await refresh();
                          tell(
                            res.results.filter((r) => r.error).length +
                              " failed",
                          );
                        })
                      }
                    >
                      {a} ({picked.length})
                    </button>
                  ))}
              </div>
              {page === "Staff" && !me.employee ? (
                <p className="warning">
                  Employee storage is disabled pending employer authorization.
                </p>
              ) : (
                panel(
                  page === "Overview"
                    ? "Needs attention"
                    : page === "Upcoming"
                      ? "Next 60 days"
                      : filtered.length + " items",
                  cards(filtered),
                )
              )}
              {page === "Overview" && (
                <div className="grid">
                  {panel(
                    "Pending handoffs",
                    <>
                      {cards(items("handoffs").filter((x) => active(x.data)))}
                      <button onClick={() => add("handoffs")}>
                        <Plus /> Add handoff
                      </button>
                    </>,
                  )}
                  {panel(
                    "Ready for review",
                    cards(items("proposals").filter((x) => active(x.data))),
                  )}
                </div>
              )}
            </>
          )}
          {!q && ["Calendar", "Timeline"].includes(page) && (
            <Schedule {...{ list, page, month, move, show, add }} />
          )}
          {!q &&
            page === "Notifications" &&
            panel(
              "Delivery history",
              alerts
                .filter((a) => !space || space === a.space)
                .map((a) => (
                  <div key={a.id} className="row">
                    <button
                      className="record"
                      onClick={() => show(find(a.item))}
                    >
                      {a.message}
                      <small>
                        {local(a.created)} · {a.state}
                      </small>
                    </button>
                    {!a.ack && (
                      <button
                        onClick={() =>
                          act(() => save("alerts/item/ack", { id: a.id }))
                        }
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                )),
            )}
          {!q &&
            page === "Activity" &&
            panel(
              "Recent revisions",
              events
                .filter((e) => !space || e.space === space)
                .map((e) => (
                  <details key={e.seq}>
                    <summary>
                      {e.data.title} · {e.action} · v{e.version} ·{" "}
                      {local(e.updated)}
                    </summary>
                    <pre>{JSON.stringify(e, null, 2)}</pre>
                  </details>
                )),
            )}
          {!q && page === "Agents" && (
            <>
              {me.owner && panel("Agent access", <Gate act={act} />)}
              {!me.owner && <a href={consoleLink}>Agent console</a>}
              <details>
                <summary>
                  Advanced integrations and individual credentials
                </summary>
                <Docs />
                {me.owner && (
                  <>
                    <AgentForm {...{ spaces, me, act, refresh }} />
                    {agents.map((a) => (
                      <div className="row" key={a.id}>
                        <span>
                          {a.name} · {a.kind}
                          <small>
                            {a.scopes} · Expires {local(a.expires)}
                          </small>
                        </span>
                        {a.revoked ? (
                          "Revoked"
                        ) : (
                          <button
                            onClick={() =>
                              act(() => save("agents/" + a.id, {}))
                            }
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </details>
              {panel(
                "Shared queue",
                cards(
                  [...items("handoffs"), ...items("proposals")].filter((x) =>
                    active(x.data),
                  ),
                ),
              )}
            </>
          )}
          {!q && page === "Settings" && (
            <>
              {panel(
                "Workspace configuration",
                <>
                  <div className="tools">
                    {["workspaces", "types", "categories"].map((k) => (
                      <button key={k} onClick={() => add(k)}>
                        <Plus />
                        {titles[k]}
                      </button>
                    ))}
                    {me.owner && (
                      <button
                        onClick={() =>
                          global
                            ? show(global)
                            : add("settings", {
                                title: "Global reminders",
                                policy: me.defaults,
                              })
                        }
                      >
                        Reminder defaults
                      </button>
                    )}
                  </div>
                  {cards([...spaces, ...items("types")])}
                </>,
              )}
              {me.owner &&
                panel(
                  "Notifications and data",
                  <SettingsPanel
                    {...{ act, me, rows, refresh, tell, current }}
                  />,
                )}
              {panel(
                "Service health",
                <>
                  {health.checks?.map((x) => (
                    <p key={x.id}>
                      {x.id} · {x.detail} · {local(x.at)}
                    </p>
                  ))}
                  <p>
                    Email {me.email ? "configured" : "disabled"} ·{" "}
                    {health.failed} failed deliveries
                  </p>
                </>,
              )}
            </>
          )}
        </article>
      </main>
      {form}
      {msg && (
        <button className="toast" onClick={() => tell("")}>
          {msg}
          <X />
        </button>
      )}
    </div>
  );
}
function Schedule({ list, page, month, move, show, add }) {
  const entries = list
    .flatMap((r) => r.deadlines.map((d) => ({ ...d, r })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const tile = (x) => (
    <button key={x.r.id + x.field} onClick={() => show(x.r)}>
      {page === "Timeline" && x.date + " · "}
      {x.r.data.title} · {x.field}
    </button>
  );
  if (page === "Timeline") return <section>{entries.map(tile)}</section>;
  return (
    <section>
      <div className="heading">
        <button onClick={() => move(month.minus({ months: 1 }))}>‹</button>
        <h3>{month.toFormat("LLLL yyyy")}</h3>
        <button onClick={() => move(month.plus({ months: 1 }))}>›</button>
      </div>
      <div className="calendar">
        {"Mon Tue Wed Thu Fri Sat Sun".split(" ").map((x) => (
          <small key={x}>{x}</small>
        ))}
        {Array.from({ length: month.daysInMonth }, (_, i) => {
          const date = month.plus({ days: i }).toISODate();
          return (
            <div
              key={i}
              style={{ gridColumnStart: i === 0 ? month.weekday : undefined }}
            >
              <button onClick={() => add("records", { due: date })}>
                {i + 1}
              </button>
              {entries.filter((x) => x.date === date).map(tile)}
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Editor({
  modal: r,
  show,
  rows,
  spaces,
  me,
  save,
  act,
  change,
  busy,
  events,
}) {
  const { kind, id, data: d } = r;
  const [history, historySet] = useState([]);
  useEffect(() => {
    if (id)
      api("history?id=" + id)
        .then((x) => historySet(x.items))
        .catch(() => {});
  }, [id]);
  const record = ["records", "proposals", "handoffs"].includes(kind);
  const [entry, enter] = useState("");
  const [space, select] = useState(r.space),
    [unit, repeat] = useState(d.rule?.unit || "");
  if (id?.startsWith("onwatch-cert-")) {
    return (
      <div className="shade">
        <section className="editor" role="dialog" aria-modal="true">
          <div className="heading">
            <h2>{d.title}</h2>
            <button onClick={() => show(null)}>Close</button>
          </div>
          <p>{d.expiration ? "Expires " + d.expiration : "No active expiration"}</p>
          <a href="/onwatch/#certifications">Edit in OnWatch Certifications</a>
        </section>
      </div>
    );
  }
  const field = (k, type = "text", v = d[k]) => (
    <label key={k}>
      {label(k)}
      <input
        name={k}
        type={type}
        defaultValue={v ?? ""}
        required={k === "title"}
      />
    </label>
  );
  const choice = (k, opts) => (
    <label key={k}>
      {label(k)}
      <select name={k} defaultValue={d[k]}>
        <option value="">—</option>
        {opts.map((x) => (
          <option key={x.id || x} value={x.id || x}>
            {x.data?.title || x}
          </option>
        ))}
      </select>
    </label>
  );
  const opts = (k) =>
    rows.filter((x) => x.space === space && x.kind === k && !x.data.deleted);
  const json = (k, v) => (
    <label key={k}>
      {label(k)} · JSON
      <textarea name={k} defaultValue={JSON.stringify(v || {}, null, 2)} />
    </label>
  );
  function submit(e) {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    act(async () => {
      for (const k of ["policy", "custom", "fields"])
        if (k in b) b[k] = JSON.parse(b[k] || "{}");
      for (const k of ["preparation", "consequence"]) if (k in b) b[k] = +b[k];
      if (record) {
        for (const k of [...dates, "snooze"]) if (!b[k]) b[k] = null;
        if (id && dates.some((k) => d[k] && d[k] !== b[k])) {
          if (!confirm("Confirm changes to existing dates?")) return;
          b.confirm = id;
        }
        b.rule = unit
          ? {
              unit,
              every: +b.every,
              ...(unit === d.rule?.unit ? { anchors: d.rule.anchors } : {}),
            }
          : null;
        delete b.every;
        if (!b.status) delete b.status;
      }
      if (d.employee) b.employee = true;
      if (
        !me.owner &&
        kind === "records" &&
        !me.scopes.includes("resolve") &&
        !id
      ) {
        if (!b.snooze) delete b.snooze;
        if (!Object.keys(b.policy || {}).length) delete b.policy;
      }
      if (id)
        for (const k of Object.keys(b))
          if (
            (b[k] ?? "") === (d[k] ?? "") ||
            JSON.stringify(b[k]) === JSON.stringify(d[k]) ||
            (["policy", "custom"].includes(k) &&
              !d[k] &&
              !Object.keys(b[k]).length)
          )
            delete b[k];
      if (kind === "attachments") return;
      await save(
        kind + (id ? "/" + id : ""),
        { ...b, space, version: r.version },
        id ? "PATCH" : "POST",
      );
    });
  }
  return (
    <div className="shade">
      <section className="editor" role="dialog" aria-modal="true">
        <div className="heading">
          <h2>
            {id ? "Edit" : "New"} {titles[kind] || kind}
          </h2>
          <button onClick={() => show(null)}>
            <X />
          </button>
        </div>
        {!id && kind === "records" && (
          <div className="tools">
            <input
              placeholder="Registration expires March 15, 2030"
              aria-label="Describe an obligation"
              value={entry}
              onChange={(e) => enter(e.target.value)}
            />
            <button
              disabled={!entry.trim()}
              onClick={() => show({ ...r, space, data: parseEntry(entry) })}
            >
              Read date
            </button>
          </div>
        )}
        {d.clarify && <p className="warning">{d.clarify}</p>}
        <form key={JSON.stringify(d)} onSubmit={submit}>
          {field("title")}
          {!id && !["workspaces", "settings"].includes(kind) && (
            <label>
              Workspace
              <select value={space} onChange={(e) => select(e.target.value)}>
                {spaces.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.data.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {record && (
            <>
              <div className="grid">
                {dates.map((x) => field(x, "date"))}
                {choice("category", opts("categories"))}
                {choice("priority", ["normal", "high", "urgent", "low"])}
              </div>
              {field("nextAction")}
              <details open={!!id}>
                <summary>Details and responsibility</summary>
                {field("description")}
                <div className="grid">
                  {choice("status", ["open", "in progress", "waiting"])}
                  {choice("person", opts("people"))}
                  {choice("organization", opts("organizations"))}
                  {choice("type", opts("types"))}
                  {field("subcategory")}
                  {field("assigned")}
                  {field("source")}
                  {choice("related", opts("records"))}
                  {field("clarify")}
                </div>
                {json("custom", d.custom)}
              </details>
              <details open={!!unit}>
                <summary>Recurrence and reminders</summary>
                <div className="grid">
                  <label>
                    Repeat
                    <select
                      value={unit}
                      onChange={(e) => repeat(e.target.value)}
                    >
                      <option value="">Never</option>
                      {["days", "weeks", "months", "years", "businessDays"].map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </select>
                  </label>
                  {field("every", "number", d.rule?.every || 1)}
                  {field("snooze", "date")}
                  {field("preparation", "number")}
                  {field("consequence", "number")}
                </div>
                {json("policy", d.policy)}
                <small>Example · {'{"intervals":[30,7,1,0]}'}</small>
              </details>
            </>
          )}
          {["categories", "workspaces", "settings"].includes(kind) &&
            json("policy", d.policy)}
          {["people", "organizations", "types", "categories"].includes(kind) &&
            json("fields", d.fields)}
          {kind !== "attachments" && (
            <button className="primary" disabled={busy}>
              <Check /> Save
            </button>
          )}
        </form>
        {id && record && (
          <>
            <div className="tools">
              {active(d) && (
                <>
                  <button onClick={() => change(r, "complete")}>
                    Complete
                  </button>
                  {kind === "records" && (
                    <button
                      onClick={() => {
                        let s = prompt(
                          "Next expiration (YYYY-MM-DD). Leave blank if unknown.",
                        );
                        if (s !== null)
                          change(r, "renew", { expiration: s || null });
                      }}
                    >
                      Renew
                    </button>
                  )}
                  {kind === "proposals" && me.owner && (
                    <button onClick={() => change(r, "approve")}>
                      Approve
                    </button>
                  )}
                  {me.owner && (
                    <button
                      onClick={() =>
                        confirm("Cancel obligation?") &&
                        change(r, "cancel", { confirm: id })
                      }
                    >
                      Cancel
                    </button>
                  )}
                </>
              )}
              {me.owner && (
                <button
                  onClick={() =>
                    confirm(d.deleted ? "Restore?" : "Move to trash?") &&
                    change(r, d.deleted ? "restore" : "trash", { confirm: id })
                  }
                >
                  {d.deleted ? "Restore" : "Move to trash"}
                </button>
              )}
            </div>
            <button
              onClick={() => {
                const note = prompt("Add note");
                if (note) change(r, "note", { note });
              }}
            >
              Add note
            </button>
            {d.notes?.map((n, i) => (
              <p key={i}>{n.text}</p>
            ))}
            {kind === "records" && me.scopes.includes("files") && (
              <label>
                Attach PDF, JPEG or PNG
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file)
                      act(async () => {
                        if (file.size > 8000000) throw Error("8 MB limit");
                        const reader = new FileReader();
                        const content = await new Promise((ok, no) => {
                          reader.onload = () => ok(reader.result.split(",")[1]);
                          reader.onerror = no;
                          reader.readAsDataURL(file);
                        });
                        await save("attachments", {
                          title: file.name,
                          record: id,
                          space,
                          content,
                        });
                      });
                  }}
                />
              </label>
            )}
          </>
        )}
        {kind === "attachments" &&
          (d.safe ? (
            <a href={base + "attachments/" + id + "/download" + siteQuery}>
              Download untrusted file
            </a>
          ) : (
            me.owner && (
              <button
                onClick={() =>
                  confirm("Release unscanned attachment for download?") &&
                  change(r, "release", { confirm: id })
                }
              >
                Release from quarantine
              </button>
            )
          ))}
        {id && (
          <details>
            <summary>History · version {r.version}</summary>
            <pre>
              {JSON.stringify(
                history.length ? history : events.filter((e) => e.id === id),
                null,
                2,
              )}
            </pre>
          </details>
        )}
      </section>
    </div>
  );
}
function AgentForm({ spaces, me, act, refresh }) {
  const [secret, reveal] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        act(async () => {
          const out = await api("agents", {
            name: f.get("name"),
            spaces: f.getAll("spaces"),
            scopes: f.getAll("scopes"),
            code: !!f.get("code"),
          });
          reveal(out.secret);
          await refresh();
        });
      }}
    >
      <input name="name" required placeholder="Agent name" />
      {[
        ["spaces", spaces],
        ["scopes", me.scopes],
      ].map(([name, arr]) => (
        <div key={name} className="tools">
          {arr.map((x) => (
            <label key={x.id || x}>
              <input
                type="checkbox"
                name={name}
                value={x.id || x}
                defaultChecked={x === "read"}
              />
              {x.data?.title || x}
            </label>
          ))}
        </div>
      ))}
      <label>
        <input name="code" type="checkbox" /> One-time browser code
      </label>
      <button className="primary">Issue credential</button>
      {secret && <pre>Copy once · {secret}</pre>}
    </form>
  );
}
function SettingsPanel({ act, me, rows, refresh, tell, current }) {
  function download(ics) {
    if (!confirm("Export sensitive information for all workspaces?")) return;
    const text = ics
      ? [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//LifeOps//EN",
          ...rows
            .filter((r) => r.kind === "records" && active(r.data))
            .flatMap((r) =>
              dates
                .filter((k) => r.data[k])
                .flatMap((k) => [
                  "BEGIN:VEVENT",
                  "UID:" + r.id + k + "@t-hawthorne.com",
                  "DTSTAMP:" + DateTime.utc().toFormat("yyyyMMdd'T'HHmmss'Z'"),
                  "DTSTART;VALUE=DATE:" + r.data[k].replaceAll("-", ""),
                  "SUMMARY:" +
                    k +
                    " · " +
                    r.data.title.replace(/[\r\n,;\\]/g, " "),
                  "END:VEVENT",
                ]),
            ),
          "END:VCALENDAR",
          "",
        ].join("\r\n")
      : JSON.stringify(rows, null, 2);
    const a = document.createElement("a");
    a.download = "lifeops." + (ics ? "ics" : "json");
    a.href = URL.createObjectURL(new Blob([text]));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <>
      <div className="tools">
        <button
          onClick={() =>
            act(async () => {
              if ((await Notification.requestPermission()) !== "granted")
                throw Error("Push permission required");
              const reg =
                await navigator.serviceWorker.register("/lifeops/sw.js");
              if (!reg.active)
                await new Promise((ok, no) => {
                  const w = reg.installing || reg.waiting;
                  if (!w) return no(Error("Try again"));
                  w.addEventListener("statechange", () => {
                    if (w.state === "activated") ok();
                    if (w.state === "redundant") no(Error("Worker failed"));
                  });
                });
              const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: me.push,
              });
              await api("subscriptions", sub);
              tell("Push enabled");
            })
          }
        >
          Enable push
        </button>
        <button onClick={() => download(false)}>Export JSON</button>
        <button onClick={() => download(true)}>Calendar export</button>
      </div>
      <label>
        Import JSON for review
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files[0];
            if (f)
              act(async () => {
                const src = JSON.parse(await f.text()),
                  items = (src.records || src)
                    .filter((r) => !r.kind || r.kind === "records")
                    .map((r) => {
                      const d = r.data || r.payload || r;
                      return {
                        kind: "proposals",
                        data: {
                          title: d.title || d.name,
                          space: current,
                          description: d.description,
                          source: f.name,
                          due: d.due || null,
                          expiration: d.expiration || null,
                          renewal: d.renewal || null,
                          followUp: d.followUp || null,
                          custom: { original: d },
                        },
                      };
                    });
                if (
                  !confirm(
                    "Import " +
                      items.length +
                      " proposals into " +
                      current +
                      "?",
                  )
                )
                  return;
                let failed = 0;
                for (let i = 0; i < items.length; i += 25)
                  failed += (
                    await api("bulk", { items: items.slice(i, i + 25) })
                  ).results.filter((r) => r.error).length;
                await refresh();
                tell(failed + " failed");
              });
          }}
        />
      </label>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

function Gate({ act }) {
  const [linked, setLinked] = useState(false);
  const [enabled, set] = useState(null);
  useEffect(() => {
    api("access-code")
      .then((r) => {
        set(r.enabled);
        setLinked(r.linked);
      })
      .catch(() => {});
  }, []);
  function update(data) {
    act(async () => {
      const r = await api("access-code", data);
      set(r.enabled);
      setLinked(r.linked);
      alert(
        r.enabled
          ? "Agent code saved. Previous shared sessions are closed."
          : "Shared access disabled.",
      );
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const pin = e.currentTarget.pin.value;
        if (
          confirm(
            siteId
              ? "Allow agents with this code to manage this site’s LifeOps and OnWatch operations? Prior code sessions will end."
              : "Allow anyone with this code to manage all private LifeOps workspaces? Prior code sessions will end.",
          )
        ) {
          update({ pin, onwatchKey: e.currentTarget.onwatchKey?.value.trim() });
          e.currentTarget.reset();
        }
      }}
    >
      <h3>
        Shared agent code ·{" "}
        {enabled === null ? "Checking" : enabled ? "On" : "Off"}
      </h3>
      <p>
        {siteId
          ? "One code connects any agent to this site’s LifeOps and OnWatch operations. The OnWatch Agent supervisor appears in Access."
          : "One code connects any agent to all of your private LifeOps workspaces. For a team, open LifeOps from that site’s OnWatch navigation."}{" "}
        Sessions last four hours.
      </p>
      <div className="tools">
        <a href={consoleLink}>Open agent console ↗</a>
        <button
          type="button"
          onClick={() =>
            act(async () => {
              await navigator.clipboard.writeText(
                location.origin + consoleLink,
              );
              alert("Agent link copied");
            })
          }
        >
          Copy agent link
        </button>
      </div>
      <input
        name="pin"
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        required
        pattern="[0-9]{6}"
        maxLength={6}
        placeholder="New six-digit code"
      />
      {!siteId && (
        <details>
          <summary>Optional link to a dedicated OnWatch member</summary>{" "}
          <label>
            OnWatch connection · {linked ? "Linked" : "Off"}
            <input
              type="password"
              name="onwatchKey"
              autoComplete="new-password"
              placeholder="Optional dedicated member key"
            />
          </label>
          <small>
            Use a dedicated non-manager OnWatch member authorized for agent
            access. Saving without a key disconnects OnWatch. All code holders
            share that member’s site permissions.
          </small>
        </details>
      )}
      <div className="tools">
        <button className="primary">Save code</button>
        {enabled && (
          <button
            type="button"
            onClick={() =>
              confirm("End shared access?") && update({ disable: true })
            }
          >
            Disable code
          </button>
        )}
      </div>
    </form>
  );
}
