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
    const result=await workspace(db,device?.digest||key,payload,{deviceDigest,profileAccount,mailOwner:env.ONWATCH_OWNER_TEST==='yes'?env.OWNER_EMAIL:null})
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
