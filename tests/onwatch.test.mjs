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
test('Equipment custody, visitors, private profiles, restrictions and unchanged polls',async()=>{
 const db=localDB(),call=(key,q={})=>workspace(db,key,q)
 const {key:boss}=await bootstrap(db,'Block 23','Manager')
 const {key:other}=await bootstrap(db,'CityScape','Manager')
 const {key:guard}=await call(boss,{op:'invite',name:'Guard A',role:'Guard'})
 const request={op:'inventory',type:0,label:'A1',previous:''}
 const item=(await call(guard,request)).tools.equipment[0]
 await assert.rejects(call(boss,request),{status:409})
 await call(boss,{...request,previous:item.revision,holder:'Guard A'})
 assert.equal((await call(guard)).tools.equipment[0].holder,'Guard A')
 assert.equal((await call(other)).tools.equipment.length,0)
 const id=crypto.randomUUID()
 await call(guard,{op:'visitorIn',id,name:'Test'})
 await call(boss,{op:'visitorOut',id})
 assert.ok((await call(guard)).tools.visitors[0].departed)
 const restricted={op:'restriction',id,name:'Test',notes:'Test only',previous:''}
 await assert.rejects(call(guard,restricted),{status:403})
 await call(boss,restricted)
 const entry=(await call(guard)).tools.restricted[0]
 assert.equal(entry.notes,'Test only')
 assert.equal((await call(other)).tools.restricted.length,0)
 await call(boss,{op:'removeRestriction',id,previous:entry.revision})
 assert.equal((await call(guard)).tools.restricted.length,0)
 const user=await call(guard,{op:'profile',name:'A',phone:'123',email:'',previous:''})
 assert.equal(user.profile.phone,'123')
 assert.deepEqual((await call(boss)).profile,{})
 assert.equal((await call(guard,{op:'sync',since:user.revision})).unchanged,true)
})

test('board duty, personal pins, activity retries, and scoped acknowledgments',async()=>{
 const db=localDB()
 const {key}=await bootstrap(db,'Block 23','Manager')
 const guard=(await workspace(db,key,{op:'invite',role:'Guard',name:'Officer'})).key
 const other=(await bootstrap(db,'CityScape','Other')).key
 const pins={op:'shortcuts',pins:['Reports','Training'],previous:''}
 await workspace(db,guard,pins)
 await assert.rejects(workspace(db,guard,pins),{status:409})
 await assert.rejects(workspace(db,key,{...pins,pins:['Access']}),{status:400})
 assert.deepEqual((await workspace(db,key,{})).shortcuts.pins,['Equipment'])
 assert.deepEqual((await workspace(db,guard,{})).shortcuts.pins,pins.pins)
 const event={id:crypto.randomUUID(),kind:'hours',text:'Clocked in · 08:15',time:Date.now()-10000}
 const punch={op:'sync',activity:[event]}
 await workspace(db,guard,punch)
 await workspace(db,guard,punch)
 const page=await workspace(db,key,{})
 assert.equal(page.duty[0].name,'Officer')
 assert.equal(page.activity.length,1)
 assert.equal(page.lastClock,undefined)
 assert.deepEqual((await workspace(db,other,{})).duty,[])
 const end={op:'clock',in:false,id:crypto.randomUUID(),previous:event.id}
 await workspace(db,guard,end)
 await assert.rejects(workspace(db,guard,end),{status:409})
 await workspace(db,guard,{op:'sync',activity:[{...event,id:crypto.randomUUID(),time:event.time-1000}]})
 assert.equal((await workspace(db,key,{})).duty.length,0)
 const item={id:'Policy',name:'Policy',details:'Test'}
 await workspace(db,key,{op:'save',kind:'notices',item})
 const state=await workspace(db,guard,{op:'advance',kind:'notices',id:item.id})
 assert.equal(state.tools.notices[0].acknowledgedBy,undefined)
 assert.deepEqual((await workspace(db,key,{})).tools.notices[0].acknowledgedBy,['Officer'])
})
test('site master, optional links, dated vacancies, stale revisions and guard access',async()=>{
 const db=localDB()
 const {key:a}=await bootstrap(db,'Alpha','Manager')
 const {key:b}=await bootstrap(db,'Beta','Manager')
 const {key:g}=await workspace(db,a,{op:'invite',role:'Guard',name:'Pat'})
 const before=await workspace(db,g,{})
 const plan={label:'Alpha',job:'007',cycle:14,anchor:'2026-12-24',
   people:[{id:'p',name:'Pat',member:before.id},{id:'q',name:'Chris'}],
   shifts:[{id:'n',label:'Night',start:'22:00',end:'06:00'}],cells:{'n/0':'p','n/2026-12-31':''}}
 const cmd={op:'masterSchedule',previous:'',plan}
 await assert.rejects(workspace(db,g,cmd),{status:403})
 await assert.rejects(workspace(db,b,cmd),{status:400})
 const saved=await workspace(db,a,cmd)
 assert.equal(saved.masterSchedule.job,'007')
 const seen=await workspace(db,g,{op:'sync',since:before.revision})
 assert.equal(seen.masterSchedule.people[0].mine,true)
 assert.equal(seen.masterSchedule.people[0].member,undefined)
 assert.equal(seen.masterSchedule.cells['n/2026-12-31'],'')
 assert.equal((await workspace(db,b,{})).masterSchedule,undefined)
 await assert.rejects(workspace(db,a,cmd),{status:409})
 cmd.previous=saved.masterSchedule.revision
 plan.cells['n/0']='q'
 await workspace(db,a,cmd,{agent:true,expected:saved.revision})
 assert.equal((await workspace(db,g,{})).masterSchedule.cells['n/0'],'q')
})
