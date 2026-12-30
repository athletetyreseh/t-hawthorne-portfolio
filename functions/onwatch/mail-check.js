import {hash,reply} from '../_shared/onwatch.js'
import {sendNotice} from '../_shared/report-notice.js'
export async function onRequestPost({env,request}){
  if(new URL(request.url).hostname!=='t-hawthorne.com'||await hash(request.headers.get('Authorization')||'')!=='DIGEST')return reply({},403)
  const report={id:'cd15566ce7e1d134d5034e62350ac6b0',template:'Block 23 DAR',owner:'Test Officer',filedPosition:'Security Officer',
    'Incident type':'Information report',Description:'Synthetic delivery test. No incident occurred.'}
  const brand={name:'IPSA Security Services',label:'Block 23',address:'2700 N. Central Ave. Suite 370, Phoenix, AZ 85004-1146',enabled:true}
  const item={stamp:1798649646780,pilot:true}
  return reply(await sendNotice(env,null,brand.label,report,brand,item,[env.OWNER_EMAIL]))
}
