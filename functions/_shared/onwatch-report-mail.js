// Report email is an alert with a secure workspace link. The narrative and
// evidence remain behind the existing report permissions.
export async function deliverReportAlerts(env,db,site,member){
  if(!env.RESEND_API_KEY||!env.ONWATCH_EMAIL_FROM)return
  const [pending]=await db.batch([db.prepare(`SELECT q.id,q.body FROM ow_records q
    JOIN ow_records r ON r.site=q.site AND r.id=q.id AND r.kind='report'
    WHERE q.site=? AND q.kind='reportMail' AND r.owner=?
    AND json_extract(q.body,'$.state')='Pending'
    AND json_extract(q.body,'$.stamp')>?
    AND COALESCE(json_extract(q.body,'$.attempted'),0)<?
    ORDER BY q.stamp LIMIT 3`).bind(site,member,Date.now()-82800000,Date.now()-60000)])
  for(const row of pending.results){
    const item=JSON.parse(row.body)
    const attempted=JSON.stringify({...item,attempted:Date.now()})
    const [claim]=await db.batch([db.prepare(`UPDATE ow_records SET body=? WHERE
      site=? AND kind='reportMail' AND id=? AND body=?`).bind(attempted,site,row.id,row.body)])
    if(!claim.meta.changes)continue
    try{
      const number='OW-'+row.id.slice(0,8).toUpperCase()
      const response=await fetch('https://api.resend.com/emails',{
        method:'POST',
        headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'onwatch-level5-'+row.id},
        body:JSON.stringify({
          from:env.ONWATCH_EMAIL_FROM,to:item.recipients.split(', '),
          subject:'OnWatch · Level 5 report '+number,
          text:'A level 5 report was filed at '+site+'. Sign in to OnWatch and search for '+number+' to view the report.\n\nhttps://t-hawthorne.com/onwatch/',
        }),
        signal:AbortSignal.timeout(6000),
      })
      if(!response.ok)continue
      await db.batch([db.prepare(`UPDATE ow_records SET body=? WHERE
        site=? AND kind='reportMail' AND id=? AND body=?`)
        .bind(JSON.stringify({...item,state:'Sent',sent:Date.now()}),site,row.id,attempted)])
    }catch{
      // Leave the record pending for the author's next sync within the retry window.
    }
  }
}
