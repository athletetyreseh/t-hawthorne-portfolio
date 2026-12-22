import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {workspace,bootstrap} from '../functions/_shared/onwatch.js'
import {onRequestPost} from '../functions/onwatch/v1.js'
import {onRequestPost as provision} from '../functions/private/api/onwatch.js'
export function localDB(){
 const db=new DatabaseSync(':memory:')
 return {
  prepare(text){
   return {text,args:[],bind(...args){this.args=args;return this},async first(){return db.prepare(text).get(...this.args)}}
  },
  async batch(queries){
   db.exec('BEGIN')
   try{
    const result=queries.map(({text,args})=>{
     const statement=db.prepare(text)
     return /^SELECT/i.test(text)?{results:statement.all(...args)}:{meta:statement.run(...args)}
    })
    db.exec('COMMIT')
    return result
   }catch(err){db.exec('ROLLBACK');throw err}
  }
 }
}
test('Site owner only, no public enrollment, no duplicate setup',async()=>{
 const env={SCHEDULER_DB:localDB(),OWNER_EMAIL:'test@example.org'}
 function create(email){
   const request=new Request('https://example.org/private/api/onwatch',{method:'POST',headers:{Origin:'https://example.org'},body:JSON.stringify({site:'Block 23',name:'A'})})
   return provision({env,request,data:{privateUser:{isAdmin:true,email}}})
 }
 assert.equal((await create('other@example.org')).status,403)
 assert.equal((await create(env.OWNER_EMAIL)).status,200)
 assert.equal((await create(env.OWNER_EMAIL)).status,409)
 const r=await onRequestPost({env,request:new Request('https://example.org/onwatch/v1',{method:'POST'})})
 assert.equal(r.status,403)
})
test('Phone and desktop share one workspace, role boundaries, retry and concurrency',async()=>{
 const db=localDB(),call=(key,q={})=>workspace(db,key,q)
 const {key:manager}=await bootstrap(db,'Block 23','Manager')
 const {key:other}=await bootstrap(db,'CityScape','Manager')
 const {key:guard}=await call(manager,{op:'invite',name:'Guard A',role:'Guard'})
 const {key:second}=await call(manager,{op:'invite',name:'Guard B',role:'Guard'})
 const me=await call(guard)
 assert.equal(me.staff,undefined)
 const credential={op:'credential',kind:'CPR',person:me.id,expiry:'2027-09-05',previous:''}
 await assert.rejects(call(guard,credential),{status:403})
 await assert.rejects(call(other,credential),{status:403})
 await call(manager,credential)
 assert.equal((await call(guard)).credentials[me.id].CPR,credential.expiry)
 assert.deepEqual((await call(second)).credentials,{})
 await assert.rejects(call(manager,credential),{status:409})
 const report={id:crypto.randomUUID(),form:0,state:'New',site:'Block 23',template:'DAR',priority:'Urgent',Description:'Test'}
 const sync={op:'sync',reports:[report],activity:['hours','scans'].map(kind=>({id:crypto.randomUUID(),time:Date.now(),kind,text:'test'}))}
 await call(guard,sync);await call(guard,sync)
 const desk=await call(manager)
 assert.equal(desk.activity.length,3);assert.equal(desk.reports.length,1);assert.equal(desk.reports[0].priority,'Routine')
 assert.equal((await call(second)).reports.length,0);assert.equal((await call(other)).activity.length,0)
 await call(manager,{op:'review',id:report.id,state:'Approved',previous:'New'})
 assert.equal((await call(guard)).reports[0].state,'Approved')
 const note={op:'postNote',id:crypto.randomUUID(),text:'Test',bold:'[0,2]'}
 await call(guard,note)
 await call(second,{op:'likeNote',id:note.id,liked:true})
 assert.equal((await call(manager)).tools.passdowns[0].likeCount,1)
 await assert.rejects(call(second,{op:'removeNote',id:note.id}),{status:403})
 await call(guard,{op:'removeNote',id:note.id})
 assert.equal((await call(manager)).tools.passdowns.length,0)
 const shift={op:'save',kind:'shifts',item:{id:'2026-12-18 · Guard A',assigned:'Guard A',details:'23:00–07:00'}}
 await call(manager,shift)
 assert.equal((await call(guard)).tools.shifts.length,1)
 assert.equal((await call(second)).tools.shifts,undefined)
 await assert.rejects(call(manager,{...shift,item:{...shift.item,id:'2026-12-19 · Guard A',details:'06:30–14:00'}}),{status:409})
 const notice={op:'save',kind:'notices',item:{id:'Announcement',details:'test'}}
 await assert.rejects(call(guard,notice),{status:403})
 await call(manager,notice)
 await call(guard,{op:'advance',kind:'notices',id:'Announcement'})
 assert.equal((await call(guard)).tools.notices[0].seen,true)
 assert.equal((await call(second)).tools.notices[0].seen,false)
 const results=await Promise.allSettled([call(manager,{...credential,previous:credential.expiry,expiry:'2028-01-01'}),call(manager,{...credential,previous:credential.expiry,expiry:'2029-01-01'})])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 await call(manager,{op:'access',id:me.id,rights:[],role:'Guard',enabled:false})
 await assert.rejects(call(guard),{status:403})
})
