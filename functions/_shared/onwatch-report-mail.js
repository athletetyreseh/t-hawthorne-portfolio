import {sendNotice} from './report-notice.js'
export async function deliverReportAlerts(env,db,site,member){
  const pilot=env.ONWATCH_OWNER_TEST==='yes'&&['Block 23','CityScape'].includes(site)
  if(pilot){
    if(!env.OWNER_EMAIL||!await db.prepare("SELECT 1 FROM ow_owner_links o JOIN ow_members m ON m.id=o.member WHERE m.site=? AND o.email=? AND m.enabled=1 AND m.role='Site manager'").bind(site,env.OWNER_EMAIL).first())return
  }else if(!env.RESEND_API_KEY||!env.ONWATCH_EMAIL_FROM)return
  const [pending]=await db.batch([db.prepare(`SELECT q.id,q.body,r.body AS submission FROM ow_records q
    JOIN ow_records r ON r.site=q.site AND r.id=q.id AND r.kind='report'
    WHERE q.site=? AND q.kind='reportMail' AND r.owner=?
    AND json_extract(q.body,'$.state')='Pending' AND COALESCE(json_extract(q.body,'$.pilot'),0)=?
    AND json_extract(q.body,'$.stamp')>?
    AND COALESCE(json_extract(q.body,'$.attempted'),0)<?
    ORDER BY q.stamp LIMIT 3`).bind(site,member,pilot?1:0,Date.now()-82800000,Date.now()-60000)])
  for(const row of pending.results){
    const item=JSON.parse(row.body)
    if(Boolean(item.pilot)!==pilot)continue
    if(JSON.parse(row.submission).evidence?.some(file=>!file.size))continue
    const attempted=JSON.stringify({...item,attempted:Date.now()})
    const [claim]=await db.batch([db.prepare(`UPDATE ow_records SET body=? WHERE
      site=? AND kind='reportMail' AND id=? AND body=?`).bind(attempted,site,row.id,row.body)])
    if(!claim.meta.changes)continue
    let outcome
    try{
      const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ow_company_sites'").first()
      const brand=exists?await db.prepare(`SELECT c.id AS companyId,c.name,c.address,b.logo,b.enabled,s.label,a.address AS location
        FROM ow_company_sites s JOIN ow_companies c ON c.id=s.company
        LEFT JOIN ow_report_brand b ON b.company=c.id
        LEFT JOIN ow_report_site a ON a.site=s.site WHERE s.site=?`).bind(site).first():null
      const info=brand||{label:site,name:'OnWatch'}
      if(pilot)info.enabled=true
      const recipients=pilot?[env.OWNER_EMAIL]:item.recipients.split(', ')
      outcome=await sendNotice(env,db,site,JSON.parse(row.submission),info,item,recipients)
    }catch{
      outcome={error:'Could not prepare or send report'}
    }
    const updated=outcome.id?{...item,state:'Sent',error:null,providerId:outcome.id,sent:Date.now()}:
      {...JSON.parse(attempted),error:outcome.error}
    await db.batch([
      db.prepare("UPDATE ow_records SET body=? WHERE site=? AND kind='reportMail' AND id=? AND body=?")
        .bind(JSON.stringify(updated),site,row.id,attempted),
      db.prepare('UPDATE ow_versions SET version=version+1 WHERE site=? AND changes()>0 AND ?=1')
        .bind(site,updated.state!==item.state||updated.error!==item.error?1:0)
    ])
  }
}
