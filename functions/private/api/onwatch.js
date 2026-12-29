import {
  requireSameOrigin,
  ownerEmailFor,
} from "../../_shared/private-access.js";
import { remember, watchDb } from "../../_shared/onwatch-device.js";
import { bootstrap, reply } from "../../_shared/onwatch.js";
export async function onRequestPost(context) {
  const { request, env, data } = context;
  if (
    !requireSameOrigin(request) ||
    !data.privateUser?.isAdmin ||
    data.privateUser.email !== ownerEmailFor(context)
  )
    return reply({}, 403);
  try {
    const { site, name, organization, open, list } = await request.json();
    const db = watchDb(env);
    const email = data.privateUser.email;
    if (open || list) {
      const sql =
        "SELECT m.id,m.name,m.site,m.digest FROM ow_members m JOIN ow_owner_links o ON o.member=m.id WHERE o.email=? AND m.enabled=1 AND m.role='Site manager'";
      if (list) {
        try {
          const result = await db.prepare(sql).bind(email).all();
          return reply({
            sites: result.results.map(({ id, name, site }) => ({
              id,
              name,
              site,
            })),
          });
        } catch (e) {
          if (String(e).includes("no such table")) return reply({ sites: [] });
          throw e;
        }
      }
      const member = await db
        .prepare(sql + " AND m.id=?")
        .bind(email, open)
        .first();
      if (!member) return reply({}, 403);
      return await remember(request, env, member, reply({ active: true }));
    }
    if (
      organization !== undefined &&
      ![organization, site].every(
        (s) =>
          typeof s === "string" &&
          s.trim() &&
          s.length <= 55 &&
          !s.includes(" / "),
      )
    )
      return reply({}, 400);
    if (
      !organization &&
      !["Block 23", "CityScape", "Market Hall", "North Garage"].includes(site)
    )
      return reply({}, 400);
    const workspace = organization
      ? organization.trim() + " / " + site.trim()
      : site;
    return reply(await bootstrap(db, workspace, name, email));
  } catch (e) {
    return reply({}, e.status || 503);
  }
}
