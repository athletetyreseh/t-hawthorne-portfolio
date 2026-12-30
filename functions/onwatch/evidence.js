import {deliverReportAlerts} from '../_shared/onwatch-report-mail.js'
import {memberDigest,resolveDevice,watchDb} from '../_shared/onwatch-device.js'
import {reply,hash} from '../_shared/onwatch.js'

const MAX=8*1024*1024, CHUNK=512*1024
const failure=status=>reply({error:status===409?'File already stored or workspace changed':status===413?'Maximum file size is 8 MiB':'File unavailable'},status)
const schema='CREATE TABLE IF NOT EXISTS ow_evidence(site TEXT, report TEXT, file TEXT, part INTEGER, bytes BLOB NOT NULL, PRIMARY KEY(site,report,file,part))'
export async function onRequest({request,env,waitUntil}){
  const url=new URL(request.url), origin=request.headers.get('origin')
  const device=request.headers.get("Authorization")==="Device"?await resolveDevice(request,env):null
  const token=request.headers.get('authorization')?.match(/^Bearer (\S{24,256})$/)?.[1]
  if(!device&&!token||origin&&origin!==url.origin)return failure(403)
  const write=request.method==='PUT'
  if(!write&&request.method!=='GET')return failure(405)
  const id=url.searchParams.get('report'),file=url.searchParams.get('file')
  if(!id||!file)return failure(400)
  try{
    const db=watchDb(env)
    const sql=(s,...args)=>db.prepare(s).bind(...args)
    const row=await sql(`SELECT m.id,m.site,m.rights,r.owner,r.body,v.version FROM ow_members m
      JOIN ow_records r ON r.site=m.site AND r.kind='report' AND r.id=?
      JOIN ow_versions v ON v.site=m.site WHERE m.digest=? AND m.enabled=1`,id,device?.digest||await memberDigest(db,token)).first()
    if(!row||row.owner!==row.id&&(write||!JSON.parse(row.rights).includes('reports')))return failure(403)
    const report=JSON.parse(row.body),meta=report.evidence?.find(f=>f.id===file)
    if(!meta)return failure(404)
    const keys=[row.site,id,file]
    if(!write){
      if(!meta.size)return failure(404)
      let index=0
      const bytes=new ReadableStream({
        async pull(controller){
          const part=await sql('SELECT bytes FROM ow_evidence WHERE site=? AND report=? AND file=? AND part=?',...keys,index).first()
          const chunk=new Uint8Array(part.bytes)
          if(chunk.length!==Math.min(CHUNK,meta.size-index*CHUNK))throw new Error('Incomplete file')
          controller.enqueue(chunk)
          if(++index*CHUNK>=meta.size)controller.close()
        }
      })
      return new Response(bytes,{headers:{'Cache-Control':'private, no-store','Content-Type':'application/octet-stream',
        'X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(meta.name)}})
    }
    const length=Number(request.headers.get('content-length'))
    if(!Number.isInteger(length)||length<=0||length>MAX)return failure(413)
    const bytes=await request.arrayBuffer()
    if(bytes.byteLength!==length)return failure(400)
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
    if(meta.size)return meta.digest===digest?reply({stored:true}):failure(409)
    const writes=[sql(schema),sql('UPDATE ow_versions SET version=CASE WHEN version=? THEN version+1 ELSE -1 END WHERE site=?',row.version,row.site)]
    for(let i=0;i<bytes.byteLength;i+=CHUNK)writes.push(sql('INSERT INTO ow_evidence VALUES(?,?,?,?,?)',...keys,i/CHUNK,bytes.slice(i,i+CHUNK)))
    Object.assign(meta,{size:length,digest,stored:Date.now()})
    writes.push(sql("UPDATE ow_records SET body=? WHERE site=? AND kind='report' AND id=?",JSON.stringify(report),row.site,id),
      sql('INSERT INTO ow_audit VALUES(?,?,?,?,?)',row.site,row.id,Date.now(),'evidence',id+'/'+file))
    await db.batch(writes)
    if(waitUntil&&report.evidence.every(file=>file.size)){
      waitUntil(deliverReportAlerts(env,db,row.site,row.owner).catch(()=>{}))
    }
    return reply({stored:true})
  }catch(e){return failure(/constraint/i.test(String(e))?409:503)}
}
