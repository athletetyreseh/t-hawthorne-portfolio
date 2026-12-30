import {reportPDF} from './report-pdf.js'
export async function deliverReportAlerts(env,db,site,member){
  if(!env.RESEND_API_KEY||!env.ONWATCH_EMAIL_FROM)return
  const [pending]=await db.batch([db.prepare(`SELECT q.id,q.body,r.body AS submission FROM ow_records q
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
      const attachments=[]
      const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ow_company_sites'").first()
      if(exists){
        const brand=await db.prepare(`SELECT c.name,c.address,b.logo,s.label,a.address AS location
          FROM ow_company_sites s JOIN ow_companies c ON c.id=s.company
          JOIN ow_report_brand b ON b.company=c.id AND b.enabled=1
          LEFT JOIN ow_report_site a ON a.site=s.site WHERE s.site=?`).bind(site).first()
        if(brand){
          const report=JSON.parse(row.submission)
          brand.position=report.filedPosition
          attachments.push({filename:number+'.pdf',content:await reportPDF(db,site,report,brand,item.stamp)})
        }
      }
      const response=await fetch('https://api.resend.com/emails',{
        method:'POST',
        headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'onwatch-level5-'+row.id},
        body:JSON.stringify({
          ...(attachments.length?{attachments}:{}),
          from:env.ONWATCH_EMAIL_FROM,to:item.recipients.split(', '),
          subject:'OnWatch · '+(item.level||'Level 5')+' report '+number,
          text:'A report was filed at '+site+'. Sign in to OnWatch and search for '+number+' to view the report.\n\nhttps://t-hawthorne.com/onwatch/',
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
