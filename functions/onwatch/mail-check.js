import {hash,reply} from '../_shared/onwatch.js'
import {sendNotice} from '../_shared/report-notice.js'
export async function onRequestPost({env,request}){
  if(new URL(request.url).hostname!=='t-hawthorne.com'||await hash(request.headers.get('Authorization')||'')!=='9e8601f7ea0a9999ace18ec608c7ad4504b8e7108575fabdc9b2145ec7b619a4')return reply({},403)
  const report={id:'cd15566ce7e1d134d5034e62350ac6b0',template:'Block 23 DAR',owner:'Test Officer',filedPosition:'Security Officer',
    'Incident type':'Information report',Description:'Synthetic delivery test. No incident occurred.'}
  const brand={name:'IPSA Security Services',label:'Block 23',address:'2700 N. Central Ave. Suite 370, Phoenix, AZ 85004-1146',enabled:true}
  const item={stamp:1798649646780,pilot:true}
  return reply(await sendNotice(env,null,brand.label,report,brand,item,[env.OWNER_EMAIL]))
}
