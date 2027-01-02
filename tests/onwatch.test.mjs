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
     return /^(SELECT|WITH)/i.test(text)?{results:statement.all(...args)}:{meta:statement.run(...args)}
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
 await assert.rejects(call(guard,request),{status:403})
 const item=(await call(boss,request)).tools.equipment[0]
 await assert.rejects(call(boss,request),{status:409})
 await call(boss,{...request,previous:item.revision,holder:'Guard A'})
 assert.equal((await call(guard)).tools.equipment[0].holder,'Guard A')
 assert.equal((await call(other)).tools.equipment.length,0)
 const id=crypto.randomUUID()
 await assert.rejects(call(guard,{op:'visitorIn',id,name:'Test',photo:'invalid'}))
 await call(guard,{op:'visitorIn',id,name:'Test',photo:'data:image/jpeg;base64,/9j/2Q=='})
 await call(boss,{op:'visitorOut',id})
 assert.ok((await call(guard)).tools.visitors[0].departed)
 assert.equal((await call(guard)).tools.visitors[0].photo,'data:image/jpeg;base64,/9j/2Q==')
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

test('Inventory batches are atomic; asset edits preserve custody and site photo boundaries',async()=>{
 const db=localDB(),call=(key,q={})=>workspace(db,key,q)
 const {key}=await bootstrap(db,'A','Lead')
 const other=(await bootstrap(db,'B','Other')).key
 const guard=(await call(key,{op:'invite',name:'Person',role:'Guard'})).key
 const supervisor=(await call(key,{op:'invite',name:'Supervisor',role:'Supervisor'})).key
 const category={op:'inventoryCategory',label:'Tools'}
 await assert.rejects(call(guard,category),{status:403})
 const type=(await call(supervisor,category)).tools.equipmentCategory[0].id
 const create={op:'inventory',type,label:'Tools',number:'1',previous:'',photo:'data:image/jpeg;base64,/9j/AA=='}
 await call(key,create)
 const items=(await call(key,{...create,number:'2'})).tools.equipment
 const batch={op:'inventoryBatch',out:true,items:items.map(x=>({id:x.id,previous:x.revision}))}
 await assert.rejects(call(guard,{...batch,items:[batch.items[0],{id:'missing'}]}),{status:409})
 assert.equal((await call(guard)).tools.equipment[0].holder,'')
 const [x]=(await call(guard,batch)).tools.equipment
 await assert.rejects(call(guard,batch),{status:409})
 const edit={...create,op:'inventoryEdit',id:x.id,previous:x.revision,photo:'',number:'3'}
 await assert.rejects(call(guard,edit),{status:403})
 const updated=(await call(supervisor,edit)).tools.equipment.find(y=>y.id===x.id)
 assert.equal(updated.holder,'Person')
 assert.equal(updated.photo,x.photo)
 const photo={op:'equipmentPhoto',id:x.photo}
 assert.equal((await call(guard,photo)).photo,create.photo)
 await assert.rejects(call(other,photo),{status:403})
 const broken=(await call(guard,{op:'inventoryIssue',id:x.id,previous:updated.revision,notes:'Cracked',photo:create.photo})).tools.equipment.find(y=>y.id===x.id)
 assert.equal(broken.issue.notes,'Cracked')
 const repair={op:'inventoryResolve',id:x.id,previous:broken.revision}
 await assert.rejects(call(guard,repair),{status:403})
 await call(key,repair)
 assert.equal((await call(guard)).tools.equipment.find(y=>y.id===x.id).issue,null)
})

test('Announcements enforce audience, separate read and acknowledgment, protect edits and deletion',async()=>{
 const db=localDB(),{key}=await bootstrap(db,'Block 23','Example')
 const call=(k,p={})=>workspace(db,k,p)
 const guard=(await call(key,{op:'invite',name:'Guard A',role:'Guard'})).key
 const other=(await call(key,{op:'invite',name:'Guard B',role:'Guard'})).key
 const item={id:'test',details:'Briefing',audience:[(await call(guard)).id],category:'Be on the lookout'}
 const save=(previous)=>call(key,{op:'noticeSave',item,previous})
 const post=async previous=>(await save(previous)).tools.notices[0].revision
 let previous=await post()
 const act=(op,k=guard)=>call(k,{op,previous,id:item.id,text:'Question'})
 assert.equal((await call(other)).tools.notices?.length||0,0)
 for(const op of ['noticeRead','noticeComment','noticeArchive','noticeDelete','likeNotice'])await assert.rejects(act(op,other),{status:403})
 for(const op of ['noticeArchive','noticeDelete'])await assert.rejects(act(op),{status:403})
 const read=(await act('noticeRead')).tools.notices[0]
 assert.ok(read.read&&!read.ack)
 assert.equal((await act('noticeComment')).tools.notices[0].comments.length,1)
 assert.equal((await call(guard,{op:'advance',kind:'notices',id:item.id})).tools.notices[0].likesTotal,1)
 item.status='Draft'
 previous=await post(previous)
 assert.equal((await call(guard)).tools.notices?.length||0,0)
 item.status='Actual';item.publish=Date.now()+60000
 previous=await post(previous)
 assert.equal((await call(guard)).tools.notices?.length||0,0)
 previous=(await act('noticeArchive',key)).tools.notices[0].revision
 assert.equal((await act('noticeDelete',key)).tools.notices?.length||0,0)
})

test('Direct conversations check company scope, participant, retries and revocation',async()=>{
 const db=localDB()
 async function user(site){
  const {key}=await bootstrap(db,site,site+' Admin')
  const {id}=await workspace(db,key,{})
  return {id,chat:fields=>workspace(db,key,{op:'chat',expectedMember:id,...fields})}
 }
 const a=await user('West'),b=await user('East'),c=await user('North')
 await db.batch([db.prepare('CREATE TABLE ow_company_sites(site TEXT PRIMARY KEY,company TEXT)'),
 db.prepare("INSERT INTO ow_company_sites VALUES('West','A'),('East','A'),('North','B')")])
 assert.deepEqual((await a.chat()).people.map(p=>p.id),[b.id])
 const send={peer:b.id,id:crypto.randomUUID(),message:'Test'}
 await a.chat(send);await a.chat(send)
 assert.deepEqual(await b.chat({preview:'yes'}),{name:'West Admin',message:'Test'})
 assert.deepEqual(await c.chat({preview:'yes'}),{})
 assert.equal((await b.chat({peer:a.id})).messages.length,1)
 await assert.rejects(c.chat(send),{status:403})
 await assert.rejects(a.chat({...send,expectedMember:b.id}),{status:409})
 await db.batch([db.prepare("UPDATE ow_members SET enabled=0 WHERE site='East'")])
 await assert.rejects(a.chat(send),{status:403})
})

test('Employee leaderboard uses site records, groups local attendance days and keeps ties',async()=>{
 const db=localDB()
 const {key}=await bootstrap(db,'Alpha','Site manager')
 const {id}=await workspace(db,key,{})
 const beta=await bootstrap(db,'Beta','Other site')
 const outsider=(await workspace(db,beta.key,{})).id
 await db.batch([
   db.prepare("INSERT INTO ow_members VALUES('officer','Alpha','Officer','digest','Guard','[]',1)"),
   db.prepare("INSERT INTO ow_members VALUES('disabled','Alpha','Disabled','other','Guard','[]',0)"),
   db.prepare("INSERT INTO ow_members VALUES('tie','Alpha','Tie','third','Guard','[]',1)"),
   ...[[0,'hours','Clocked in · 08:00'],[1,'hours','Clocked in · 08:01'],[2,'scans','Lobby']].map(([i,kind,label])=>
     db.prepare("INSERT INTO ow_records VALUES('Alpha','activity',?,?,?,?)").bind('event'+i,'officer',Date.UTC(2026,11,14,15,i),JSON.stringify(['event'+i,Date.UTC(2026,11,14,15,i),'Officer',kind,label]))),
   db.prepare("INSERT INTO ow_records VALUES('Alpha','report','r1','officer',0,'{}')"),
   db.prepare("INSERT INTO ow_records VALUES('Alpha','report','r2','officer',0,'{\"state\":\"Archived\"}')")
 ])
 const {employees}=await workspace(db,key,{op:'leaderboard',expectedMember:id})
 assert.deepEqual(employees.map(({name,rank,scans,reports,days,score})=>({name,rank,scans,reports,days,score})),[
  {name:'Officer',rank:1,scans:1,reports:1,days:1,score:.35},
  {name:'Site manager',rank:2,scans:0,reports:0,days:0,score:0},
  {name:'Tie',rank:2,scans:0,reports:0,days:0,score:0}
 ])
 assert.deepEqual((await workspace(db,beta.key,{op:'leaderboard',expectedMember:outsider})).employees.map(p=>p.id),[outsider])
 await assert.rejects(workspace(db,key,{op:'leaderboard',expectedMember:outsider}),{status:409})
})
