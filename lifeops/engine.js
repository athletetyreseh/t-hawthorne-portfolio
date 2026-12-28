import { DateTime as DT } from "luxon";
export const defaults = {
  zone: "America/Phoenix",
  intervals: [90, 60, 30, 14, 7, 3, 1, 0],
  quietStart: 21,
  quietEnd: 7,
  overdueEvery: 1,
  escalate: 3,
  holidays: [],
  business: false,
};
export const dates = ["due", "expiration", "renewal", "followUp"];
export const active = (d) =>
  !d.deleted && !["completed", "cancelled", "renewed"].includes(d.status);
export const unpack = (r) => ({ ...r, data: JSON.parse(r.data) });
export const day = (s, zone) => DT.fromISO(s, { zone }).startOf("day");
export const work = (t, p) =>
  t.weekday <= 5 && !p.holidays.includes(t.toISODate());
export function policy(rows) {
  const index = new Map(rows.map((r) => [r.id, r.data]));
  return (r) => ({
    ...defaults,
    ...index.get("global")?.policy,
    ...index.get(r.space)?.policy,
    ...index.get(r.data.category)?.policy,
    ...r.data.policy,
  });
}
export function advance(s, rule, p) {
  let t = day(s, p.zone);
  if (rule.unit === "businessDays") {
    for (let i = 0; i < rule.every;) {
      t = t.plus({ days: 1 });
      if (work(t, p)) i++;
    }
  } else {
    t = t.plus({ [rule.unit]: rule.every });
    if (["months", "years"].includes(rule.unit))
      t = t.set({
        day: Math.min(rule.anchor || day(s, p.zone).day, t.daysInMonth),
      });
  }
  return t.toISODate();
}
export function finish(d, action, p, now) {
  const result = {
    ...d,
    status: action === "renew" ? "renewed" : "completed",
    resolved: now,
  };
  if (!d.rule) return result;
  const next = {
    ...d,
    rule: { ...d.rule, anchors: { ...d.rule.anchors } },
    status: "open",
    snooze: null,
    occurrence: (d.occurrence || 1) + 1,
    lastResolution: result,
  };
  delete result.lastResolution;
  for (const k of dates)
    if (d[k]) {
      next.rule.anchors[k] ??= day(d[k], p.zone).day;
      next[k] = advance(d[k], { ...d.rule, anchor: next.rule.anchors[k] }, p);
    }
  return next;
}
export function inspect(r, p, now = Date.now()) {
  const d = r.data,
    t = DT.fromMillis(now, { zone: p.zone }),
    today = t.startOf("day"),
    iso = t.toISODate();
  const deadlines = dates
    .filter((k) => d[k])
    .map((k) => {
      const target = day(d[k], p.zone),
        days = Math.round(target.diff(today, "days").days);
      let left = days;
      if (p.business && days > 0 && days < 1500) {
        left = 0;
        for (let x = today; x < target; x = x.plus({ days: 1 }))
          if (work(x, p)) left++;
      }
      return { field: k, date: d[k], days, left };
    })
    .sort((a, b) => a.days - b.days);
  const first = deadlines[0],
    days = first?.days ?? null;
  const missing = !first || !!d.clarify;
  const quiet =
    p.quietStart > p.quietEnd
      ? t.hour >= p.quietStart || t.hour < p.quietEnd
      : t.hour >= p.quietStart && t.hour < p.quietEnd;
  const score =
    (days === null ? 15 : days < 0 ? 120 : Math.max(0, 65 - days)) +
    ({ urgent: 60, high: 30, low: -10 }[d.priority] || 0) +
    (d.consequence || 0) * 5 +
    (d.preparation || 0);
  const notices = [];
  if (active(d) && !quiet && (!d.snooze || d.snooze <= iso)) {
    for (const a of deadlines) {
      let threshold = [
        ...new Set([...p.intervals, ...(d.preparation ? [d.preparation] : [])]),
      ]
        .sort((x, y) => x - y)
        .find((n) => n >= a.left);
      if (a.days < 0)
        threshold =
          -1 - Math.floor((-a.days - 1) / p.overdueEvery) * p.overdueEvery;
      if (threshold == null) continue;
      if (a.days > 0 && threshold === 0) threshold = "business";
      const urgent = a.days <= -p.escalate || d.priority === "urgent";
      notices.push({
        id: [
          r.id,
          a.field,
          a.date,
          threshold,
          d.snooze || "",
          d.occurrence || 1,
        ].join("/"),
        space: r.space,
        item: r.id,
        message:
          (urgent ? "Urgent · " : "") +
          d.title +
          " · " +
          a.field +
          " " +
          a.date,
      });
    }
    if (missing)
      notices.push({
        id: r.id + "/clarify/" + Math.floor(today.toMillis() / 604800000),
        space: r.space,
        item: r.id,
        message: d.title + " · Needs clarification",
      });
  }
  return {
    days,
    deadlines,
    missing,
    score,
    notices,
    today: iso,
    quiet,
    prepare: deadlines.some(
      (x) => x.days >= 0 && x.left <= (d.preparation || 0),
    ),
  };
}
export function review(
  rows,
  view = "unresolved",
  limit = 60,
  now = Date.now(),
  seen = 0,
) {
  const get = policy(rows);
  return rows
    .filter((r) => r.kind === "records" && !r.data.deleted)
    .map((r) => ({ ...r, ...inspect(r, get(r), now) }))
    .filter((r) => {
      const d = r.data;
      if (view === "renewed")
        return d.status === "renewed" || d.lastResolution?.status === "renewed";
      if (!active(d)) return false;
      switch (view) {
        case "today":
          return (r.days !== null && r.days <= 0) || r.prepare;
        case "upcoming":
          return r.deadlines.some((x) => x.days >= 0 && x.days <= limit);
        case "expiring":
          return r.deadlines.some(
            (x) => x.field === "expiration" && x.days >= 0 && x.days <= limit,
          );
        case "overdue":
          return r.days !== null && r.days < 0;
        case "missing":
          return r.missing;
        case "prepare":
          return r.prepare;
        case "followups":
          return !!d.followUp || d.status === "waiting";
        case "daily":
        case "weekly":
          return (
            (!d.snooze || d.snooze <= r.today) &&
            (r.prepare ||
              (r.days !== null && r.days <= (view === "weekly" ? 7 : 0)) ||
              r.updated > seen ||
              d.priority === "urgent" ||
              r.notices.some((n) => !seen))
          );
        default:
          return true;
      }
    })
    .sort((a, b) => b.score - a.score);
}
// Quick entry accepts explicit calendar dates only. Agent clients can submit richer proposals.
export function parseEntry(input) {
  const text = input.trim();
  const m = text.match(
    /^(.+?)\s+(expires?|due|renew(?:s|al)?|follow[ -]?up)(?: on)?\s+(.+)$/i,
  );
  if (!m) return { title: text };
  const field = /^exp/i.test(m[2])
    ? "expiration"
    : /^renew/i.test(m[2])
      ? "renewal"
      : /^follow/i.test(m[2])
        ? "followUp"
        : "due";
  const raw = m[3].replace(/\.$/, "");
  const value = [
    "yyyy-MM-dd",
    "LLLL d, yyyy",
    "LLLL d yyyy",
    "LLL d, yyyy",
    "LLL d yyyy",
  ]
    .map((f) => DT.fromFormat(raw, f, { locale: "en-US", zone: "UTC" }))
    .find((t) => t.isValid);
  return value
    ? { title: m[1], [field]: value.toISODate() }
    : {
        title: m[1],
        clarify: "Confirm the full " + field + " date for “" + raw + "”.",
        source: text,
      };
}
