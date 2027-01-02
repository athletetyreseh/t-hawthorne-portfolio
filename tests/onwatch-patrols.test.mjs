import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from './onwatch.test.mjs'
import {workspace,bootstrap} from '../functions/_shared/onwatch.js'

test('patrol revisions isolate sites and roles, preserve order and reject stale changes',async()=>{
 const db=localDB(), {key}=await bootstrap(db,'Block 23','Lead')
 const city=(await bootstrap(db,'CityScape','Lead')).key
 const run=(q={},who=key)=>workspace(db,who,q)
 const guard=(await run({op:'invite',role:'Guard',name:'Officer'})).key
 const first=(await run()).patrols[0]
 assert.deepEqual(first.points.map(p=>p.name),['Block 23','Garage'])
 const item={...first,cover:'/9j/AA==',name:'West loop',points:[first.points[1],{name:'Desk',tag:'desk',nfc:'UID:1234',lat:33,lng:-112,radius:50,floor:'P1'}]}
 const save={op:'patrol',previous:'',item}
 await assert.rejects(run(save,guard),{status:403})
 const saved=(await run(save)).patrols[0]
 assert.equal(saved.cover,item.cover)
 assert.ok(saved.version)
 assert.deepEqual((await run({},guard)).patrols[0],saved)
 assert.equal((await run({},city)).patrols[0].name,'Block 22')
 await assert.rejects(run(save),{status:409})
 const next=await run({...save,previous:saved.version,item:{...item,points:[item.points[1]]}})
 assert.equal(next.patrols[0].points.length,1)
 assert.equal(next.patrols[1].points[0].name,'Garage')
 const add={...item,slot:-1,id:crypto.randomUUID(),name:'Rounds'}
 const change=(overrides)=>run({...save,item:{...add,...overrides}})
 for(const overrides of [{name:'west loop'},{points:[]},{points:[{name:'Desk',tag:'a',lat:91,lng:0,radius:500}]},{points:[item.points[1],{name:'Clash',tag:'UID:1234'}]}])await assert.rejects(change(overrides),{status:400})
 const created=(await change({})).patrols[2]
 const renamed=(await run({...save,previous:created.version,item:{...created,name:'Night watch',points:created.points.reverse()}})).patrols
 assert.equal(renamed.length,3)
 assert.equal(renamed[2].name,'Night watch')
 assert.equal(renamed[2].points[0].name,'Desk')
 assert.equal(renamed[2].id,created.id)
})

test('legacy routes retain their checkpoint guides after conversion and reordering',async()=>{
 const db=localDB(),{key}=await bootstrap(db,'CityScape','Lead')
 const save=(kind,item)=>workspace(db,key,{op:'save',kind,item})
 const points=[{name:'Lobby',tag:'1',note:'Inspect door'},{name:'Elevator',tag:'2'}]
 await save('routes',{id:'Legacy route',version:'v1',points})
 const result=await save('checkpoints',{id:'route-v1-0',floor:'P1',photo:'photo',...points[0]})
 const item=result.patrols.at(-1)
 item.points.reverse()
 const after=await workspace(db,key,{op:'patrol',item,previous:'v1'})
 assert.equal(after.patrols.length,6)
 assert.deepEqual(after.patrols.at(-1).points[1],{...points[0],floor:'P1',photo:'photo'})
})

test('patrol import is atomic, scoped and protects saved patrols',async()=>{
 const db=localDB(),{key}=await bootstrap(db,'Block 23','Lead')
 const guard=(await workspace(db,key,{op:'invite',role:'Guard',name:'Officer'})).key
 const row={slot:0,name:'Alpha',points:[{name:'Gate',tag:'001'}]}
 const q={op:'importPatrols',site:'Block 23',routes:[row,{...row,slot:1,name:'Beta'}]}
 await assert.rejects(workspace(db,guard,q),{status:403})
 await assert.rejects(workspace(db,key,{...q,site:'CityScape'}),{status:403})
 await assert.rejects(workspace(db,key,{...q,routes:[row,{...row,slot:1,points:[]}]}),{status:400})
 assert.equal((await workspace(db,key,{})).patrols[0].version,'')
 await workspace(db,key,q)
 assert.deepEqual((await workspace(db,guard,{})).patrols.map(r=>r.name),['Alpha','Beta'])
 await assert.rejects(workspace(db,key,q),{status:409})
})
