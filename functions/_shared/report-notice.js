import {reportPDF} from './report-pdf.js'

const escape=value=>String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export async function sendNotice(env,db,site,report,brand,item,recipients){
  if(!env.RESEND_API_KEY)return {error:'Missing RESEND_API_KEY'}
  const number='OW-'+report.id.slice(0,8).toUpperCase()
  const date=new Date(item.stamp-7*3600000).toISOString().slice(0,10)
  const type=String(report['Incident type']||report.template).replace(/ · [^·]+$/,'')
  const subject=[(item.pilot?'[TEST] ':'')+'#'+number,report.template,type,brand.label,date]
    .join(' / ').replace(/[\r\n]/g,' ').slice(0,250)
  const company=brand.name||'OnWatch'
  const attachments=[]
  if(brand.enabled){
    if(report.evidence?.some(file=>!file.size))return {error:'Awaiting evidence'}
    const filename=(brand.label+'-'+date+'-'+number).toLowerCase().replace(/[^a-z0-9-]+/g,'-')+'.pdf'
    attachments.push({filename,content:await reportPDF(db,site,report,{...brand,position:report.filedPosition},item.stamp)})
  }
  const intro=attachments.length?'Please find the attached report for '+brand.label+'.':'A new report is available in OnWatch for '+brand.label+'.'
  const text=['Good day,',intro,'Best regards,','The '+company+' team',brand.address,'https://t-hawthorne.com/onwatch/'].filter(Boolean).join('\n\n')
  const html='<div style="max-width:620px;margin:auto;background:#fafafa;color:#151515;padding:28px;font:15px/1.6 Arial,sans-serif">'+
    (brand.logo&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(brand.logo)?'<img width="142" alt="" src="'+brand.logo+'">':'')+
    '<h3>'+escape(company)+'</h3><p>Good day,</p><p>'+escape(intro)+'</p><p>Best regards,</p><strong>The '+escape(company)+' team</strong><br>'+escape(brand.address)+
    '<p><a href="https://t-hawthorne.com/onwatch/">Open OnWatch</a></p></div>'
  const from=env.ONWATCH_EMAIL_FROM||'Automatic Alert <no-reply@t-hawthorne.com>'
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'onwatch-'+(item.pilot?'test-':'level5-')+report.id},
    body:JSON.stringify({from,to:recipients,subject,text,html,...(attachments.length?{attachments}:{})}),
    signal:AbortSignal.timeout(12000)
  })
  const result=await response.json().catch(()=>({}))
  return response.ok&&result.id?{id:result.id}:{error:'Provider '+response.status+' '+String(result.name||'').slice(0,50)}
}
