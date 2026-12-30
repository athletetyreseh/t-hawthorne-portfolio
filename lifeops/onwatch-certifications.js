import {siteEnv} from './sites.js'

// OnWatch owns the expiration date. Stable record IDs keep reminder history
// together when a manager renews a certification or clears its date.
export async function syncCertifications(env, workspace, siteId, watch) {
  const [version, credentials] = await watch.batch([
    watch.prepare('SELECT version FROM ow_versions WHERE site=?').bind(workspace),
    watch.prepare(`SELECT m.id,m.name,m.enabled,r.body
      FROM ow_members m JOIN ow_records r
      ON r.site=m.site AND r.kind='credentials' AND r.id=m.id
      WHERE m.site=?`).bind(workspace),
  ])
  const revision = version.results[0]?.version
  if (revision === undefined) return
  const life = siteEnv(env, siteId).LIFE
  const writes = []
  for (const member of credentials.results) {
    const dates = JSON.parse(member.body)
    for (const kind of ['CPR','Guard Card']) {
      if (!Object.hasOwn(dates,kind)) continue
      const expiration = member.enabled ? dates[kind] || null : null
      const data = JSON.stringify({
        title: member.name + ' · ' + kind,
        description: 'Update the expiration in OnWatch Certifications.',
        expiration,
        status: expiration ? 'open' : 'cancelled',
        priority: 'normal',
        onwatchRevision: revision,
      })
      const now = Date.now()
      writes.push(life.prepare(`INSERT INTO items(id,space,kind,data,actor,creator,created,updated,action)
        VALUES(?,'professional','records',?,'onwatch','onwatch',?,?,'sync')
        ON CONFLICT(id) DO UPDATE SET data=excluded.data,version=items.version+1,
        updated=excluded.updated,actor='onwatch',action='sync',request=NULL
        WHERE items.creator='onwatch' AND json_extract(items.data,'$.onwatchRevision')<=?
        AND items.data<>excluded.data`)
        .bind('onwatch-cert-'+member.id+'-'+kind.toLowerCase().replace(' ','-'),data,now,now,revision))
    }
  }
  for(let start=0;start<writes.length;start+=40)await life.batch(writes.slice(start,start+40))
}
