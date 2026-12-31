// Historical filings keep their source identity. Never enqueue a fresh incident alert.
export async function importHistory({rows,site,uid,manager,check,need,get,put,sql,writes,categories}){
  need(manager)
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=16)
  const saved=[]
  const catalog=new Map(categories().map(c=>[c.name.toUpperCase(),c]))
  const templates={0:'Daily activity report',1:'Incident report',2:'Maintenance',4:'Guard check-in',6:'Supplemental report'}
  writes.push(sql('CREATE TABLE IF NOT EXISTS ow_evidence(site TEXT, report TEXT, file TEXT, part INTEGER, bytes BLOB NOT NULL, PRIMARY KEY(site,report,file,part))'))
  for(const r of rows){
    check(r.site===site&&typeof r.number==='string'&&/^\d{5,10}$/.test(r.number))
    check(Number.isInteger(r.form)&&Object.hasOwn(templates,r.form))
    for(const field of ['template','officer','category','location','description','detail','submitted','time']){
      check(typeof r[field]==='string'&&r[field].length<=20000)
    }
    const stamp=Date.parse(r.submitted.replace(' ','T')+':00-07:00')
    check(Number.isFinite(stamp)&&stamp<=Date.now()+86400000&&r.template.trim())
    const suffix=r.number.padStart(12,'0')
    const id='74726163-6b74-496b-8000-'+suffix
    const file='74726163-6b74-496b-8001-'+suffix
    const previous=get('report',id)
    if(previous){
      check(previous.body['TrackTik number']===r.number)
      saved.push({number:r.number,stored:previous.body.evidence?.[0]?.size||0,duplicate:true})
      continue
    }
    check(typeof r.pdf==='string'&&r.pdf.startsWith('JVBER')&&r.pdf.length<=3700000)
    const bytes=Uint8Array.from(atob(r.pdf),x=>x.charCodeAt(0))
    check(new TextDecoder().decode(bytes.slice(-100)).includes('%%EOF'))
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
    const field='TrackTik original'
    const category=catalog.get(r.category.toUpperCase())
    const report={id,site,owner:r.officer||'TrackTik',authorId:'tracktik/'+r.number,
      submitted:stamp,updated:stamp,form:r.form,template:site+' · '+templates[r.form],state:'New',priority:'Routine',
      'TrackTik number':r.number,'TrackTik template':r.template,'Date & time':r.time,Date:r.time.slice(0,10),Time:r.time.slice(11),
      'Incident type':category?category.name+' · '+category.code:r.category||r.template,Location:r.location,Description:r.description,
      'TrackTik fields':r.detail,[field]:'ow-file/'+file,
      evidence:[{id:file,name:'TrackTik-'+r.number+'.pdf',field,size:bytes.length,digest,stored:Date.now()}]}
    if(category)report.severity=category.level
    put('report',id,report)
    for(let i=0;i<bytes.length;i+=524288)writes.push(sql('INSERT INTO ow_evidence VALUES(?,?,?,?,?)',site,id,file,i/524288,bytes.slice(i,i+524288).buffer))
    saved.push({number:r.number,stored:bytes.length,digest})
  }
  return saved
}
