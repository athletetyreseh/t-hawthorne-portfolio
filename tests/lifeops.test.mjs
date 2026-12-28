import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {onRequest} from '../lifeops/api.js'
import {defaults,advance,finish,inspect} from '../lifeops/engine.js'
import worker,{tick} from '../lifeops/worker.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('lifeops/migrations/0001_core.sql','utf8'))
const queue=[],files=new Map()
const env={LIFE:{prepare(q){let stmt=db.prepare(q);return {bind(...a){return {first:async()=>stmt.get(...a),all:async()=>({results:stmt.all(...a)}),run:async()=>({meta:stmt.run(...a)})}}}},batch:a=>Promise.all(a.map(x=>x.run()))},FILES:{put:(k,v)=>files.set(k,v)},ALERTS:{send:m=>queue.push(m)}}
for(const id of ['owner','a','b','reader']){
 db.prepare('INSERT INTO credentials(hash,id,name,spaces,scopes,expires,kind) VALUES(?,?,?,?,?,?,?)').run(createHash('sha256').update(id).digest('hex'),id,id,'["personal"]',id==='reader'?'["read"]':'["read","write","resolve","structure","propose"]',Date.now()+3600000,id==='owner'?'session':'agent')
}
async function api(path,body,agent='a',method=body?'POST':'GET',key=crypto.randomUUID()){
 const request=new Request('https://test/lifeops/'+(path==='mcp'?path:'api/v1/'+path),{method,headers:{...(agent==='owner'?{Cookie:'__Secure-life=owner',Origin:'https://test'}:{Authorization:'Bearer '+agent}),'Idempotency-Key':key,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const res=await onRequest({request,env})
 return {status:res.status,...await res.json()}
}
test('time zones, month-end, leap day, holidays, quiet hours and escalation',()=>{
 assert.equal(advance('2024-02-29',{unit:'years',every:1},defaults),'2025-02-28')
 assert.equal(advance('2026-05-22',{unit:'businessDays',every:1},{...defaults,holidays:['2026-05-25']}),'2026-05-26')
 const jan={due:'2026-01-31',rule:{unit:'months',every:1}}
 const feb=finish(jan,'complete',defaults,1)
 assert.equal(feb.due,'2026-02-28')
 assert.equal(finish(feb,'complete',defaults,2).due,'2026-03-31')
 const r={data:{expiration:'2026-07-01'}}
 assert.equal(inspect(r,defaults,Date.parse('2026-07-01T06:00Z')).days,1)
 assert.equal(inspect(r,defaults,Date.parse('2026-07-01T06:00Z')).notices.length,0)
 assert.match(inspect(r,defaults,Date.parse('2026-07-04T16:00Z')).notices[0].message,/Urgent/)
 for(const n of defaults.intervals)assert.match(inspect(r,defaults,Date.parse('2026-07-01T16:00Z')-n*86400000).notices[0].id,new RegExp('/'+n+'/'))
})
test('two agents share records, reject stale writes, isolate workspaces, maintain cursors',async()=>{
 const data={space:'personal',title:'License',expiration:'2030-01-02'}
 const r=await api('records',data,'a','POST','key')
 assert.ok(r.id,JSON.stringify(r))
 assert.equal((await api('records',data,'a','POST','key')).id,r.id)
 assert.equal((await api('records',data,'b')).status,409)
 assert.equal((await api('records',data,'reader')).status,403)
 assert.equal((await api('records',{...data,space:'professional'})).status,403)
 const url='records/'+r.id
 const edits=await Promise.all(['a','b'].map(agent=>api(url,{version:1,nextAction:agent},agent,'PATCH')))
 assert.deepEqual(edits.map(e=>e.status).sort(),[200,409])
 const changes=await api('changes',undefined,'b')
 assert.ok(changes.items.some(e=>e.id===r.id))
 await api('cursor',{seq:changes.next},'b')
 assert.equal((await api('changes',undefined,'b')).items.length,0)
 assert.equal((await api(url+'/renew',{version:2,expiration:'2031-01-02'})).data.expiration,'2031-01-02')
 assert.equal((await api('history?id='+r.id)).items.length,3)
 assert.equal((await api('mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'lifeops_get',arguments:{path:url}}})).result.isError,undefined)
 assert.equal((await api('capabilities',undefined,'invalid')).status,401)
})
test('monitor survives retries, acknowledgment leaves records open, owner can restore',async()=>{
 const r=await api('records',{title:'Find missing date',space:'personal'})
 const time=Date.parse('2026-07-01T16:00Z')
 await tick(env,time);await tick(env,time)
 const alerts=await api('alerts')
 const a=Object.values(alerts).filter(x=>x.item===r.id)
 assert.equal(a.length,1)
 await api('alerts/item/ack',{id:a[0].id})
 assert.ok((await api('queue?view=missing')).items.some(x=>x.id===r.id))
 await worker.queue({messages:queue.map(body=>({body,ack(){}}))},env)
 assert.ok(files.has('backup/2026-07-01/manifest'))
 assert.equal((await api('records/'+r.id+'/trash',{version:1,confirm:r.id},'owner')).data.deleted,true)
 assert.ok(!(await api('records/'+r.id+'/restore',{version:2},'owner')).data.deleted)
})
test('agent review, employee controls, protected edits, audit and bulk',async()=>{
 const cat=db.prepare("SELECT id FROM items WHERE json_extract(data,'$.employee')=1 LIMIT 1").get()
 assert.equal((await api('records',{title:'Synthetic',space:'professional',category:cat.id},'owner')).status,403)
 const p=await api('proposals',{space:'personal',title:'Review me'})
 assert.equal((await api('proposals/'+p.id+'/approve',{version:1})).status,403)
 assert.ok((await api('proposals/'+p.id+'/approve',{version:1},'owner')).data.approved)
 assert.equal((await api('bulk',{items:[{data:{space:'personal',title:'Test item'}}]})).results.length,1)
 assert.equal((await api('audit')).status,403)
})
