import {publicSchedulePayload} from '../_shared/officer-schedule.js'
import {reportPDF} from '../_shared/report-pdf.js'
import {deliverReportAlerts} from '../_shared/onwatch-report-mail.js'
import {provision} from '../../lifeops/sites.js'
import {syncCertifications} from '../../lifeops/onwatch-certifications.js'
import {memberDigest,profileSession,resolveDevice,watchDb} from '../_shared/onwatch-device.js'
import { workspace, reply } from '../_shared/onwatch.js'
export async function onRequestPost({env,request,waitUntil}){
  const origin=request.headers.get('Origin')
  if(origin&&origin!==new URL(request.url).origin)return reply({},403)
  const bearer=request.headers.get('Authorization')||''
  const device=bearer==='Device'?await resolveDevice(request,env):null
  if(!device&&!bearer.startsWith('Bearer '))return reply({},403)
  if(Number(request.headers.get('Content-Length'))>4000000)return reply({},413)
  try{
    const body=await request.text()
    if(body.length>4000000)return reply({},413)
    const db=watchDb(env)
    const payload=JSON.parse(body)
    const key=bearer.slice(7)
    const deviceDigest=device?.digest||await memberDigest(db,key)
    const profileAccount=device?await profileSession(request,db):key.startsWith('owm_')
    if(payload.op==='reportPdf'){
      const view=await workspace(db,device?.digest||key,{},{deviceDigest,profileAccount})
      const report=view.reports?.find(r=>r.id===payload.id)
      if(!report||view.id!==payload.expectedMember)return reply({},403)
      const site=view.site
      let brand
      if(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ow_company_sites'").first())
        brand=await db.prepare(`SELECT c.id AS companyId,c.name,c.address,b.logo,s.label,a.address AS location FROM ow_company_sites s JOIN ow_companies c ON c.id=s.company LEFT JOIN ow_report_brand b ON b.company=c.id LEFT JOIN ow_report_site a ON a.site=s.site WHERE s.site=?`).bind(site).first()
      const pdf=await reportPDF(db,site,report,brand||{label:site,name:'OnWatch'},report.submitted||report.updated)
      return new Response(Uint8Array.from(atob(pdf),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/pdf','Cache-Control':'private, no-store'}})
    }
    const result=await workspace(db,device?.digest||key,payload,{published:()=>publicSchedulePayload({env,request}),deviceDigest,profileAccount,mailOwner:env.ONWATCH_OWNER_TEST==='yes'?env.OWNER_EMAIL:null})
    if(result.id&&['CityScape','Block 23'].includes(result.site)&&env.OWNER_EMAIL){
      const owner=env.OWNER_EMAIL.trim().toLowerCase()
      const linked=await db.prepare('SELECT 1 FROM ow_owner_links o JOIN ow_members m ON m.id=o.member WHERE o.email=? AND m.site=? AND m.enabled=1').bind(owner,result.site).first()
      if(linked){
        result.operationsView='officers'
        if(profileAccount&&result.rights?.includes('schedule')&&await db.prepare(`SELECT 1 FROM ow_accounts a
          JOIN ow_links l ON l.account=a.id JOIN ow_owner_links o ON o.member=l.member
          WHERE a.login=? AND o.email=? AND l.member=? AND l.site=? AND a.id=COALESCE(?,l.account)`)
          .bind('owner:'+owner,owner,result.id,result.site,device?profileAccount:null).first())result.operationsView='manager'
      }
    }
    if(env.LIFE&&['credential','access'].includes(payload.op)){
      try{
        const site=await provision(env.LIFE,result.site)
        if(site.enabled)await syncCertifications(env,result.site,site.id,db)
      }catch{result.certificationSyncPending=true}
    }
    if((env.ONWATCH_OWNER_TEST==='yes'||env.ONWATCH_EMAIL_FROM&&env.RESEND_API_KEY)&&waitUntil&&(!payload.op||payload.op==='sync')){
      const send=async()=>{
        if(result.id&&result.site)return deliverReportAlerts(env,db,result.site,result.id)
        // Unchanged polls omit membership metadata, so resolve it on authenticated retries.
        const digest=device?.digest||await memberDigest(db,bearer.slice(7))
        const member=await db.prepare('SELECT id,site FROM ow_members WHERE digest=? AND enabled=1').bind(digest).first()
        if(member)await deliverReportAlerts(env,db,member.site,member.id)
      }
      waitUntil(send().catch(()=>{}))
    }
    return reply(result)
  }catch(e){return reply({},e.status||((e instanceof SyntaxError||e instanceof TypeError)?400:503))}
}
