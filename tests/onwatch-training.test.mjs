import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from './onwatch.test.mjs'
import {bootstrap,workspace} from '../functions/_shared/onwatch.js'
import {onRequest} from '../functions/onwatch/agent/[[path]].js'

test('new hire workflow isolates participants and locks fully initialed packets',async()=>{
 const db=localDB(),{key}=await bootstrap(db,'Block 23','Lead')
 const add=async name=>(await workspace(db,key,{op:'invite',role:'Guard',name})).key
 const a=await add('A'),b=await add('B'),c=await add('C')
 const id=crypto.randomUUID()
 const state=await workspace(db,a,{op:'trainingStart',trainee:'A',trainer:'B',start:'2025-01-01',id})
 assert.deepEqual(state.training.topics.map(t=>t.length),[22,21,15])
 assert.equal((await workspace(db,c,{})).training.packets.length,0)
 let previous=1
 const initial={op:'trainingInitial',id,index:0,date:'2025-01-02',initials:'AA'}
 await assert.rejects(workspace(db,c,{...initial,previous}),{status:403})
 await assert.rejects(workspace(db,a,{op:'trainingSubmit',id,previous}),{status:400})
 await workspace(db,a,{...initial,previous})
 await assert.rejects(workspace(db,b,{...initial,previous}),{status:409})
 await workspace(db,a,{op:'trainingUndo',id,index:0,previous:++previous})
 for(let index=0;index<58;index++){
   await workspace(db,a,{...initial,index,previous:++previous})
   await workspace(db,b,{...initial,index,initials:'BB',previous:++previous})
 }
 await workspace(db,b,{op:'trainingSubmit',id,previous:++previous})
 assert.ok((await workspace(db,key,{})).training.packets[0].submitted)
 await assert.rejects(workspace(db,a,{op:'trainingUndo',id,index:0,previous:++previous}),{status:409})
})
test('agent discovery, dry run, revision conflict and permission enforcement',async()=>{
 const db=localDB(),{key}=await bootstrap(db,'Block 23','Lead')
 const guard=(await workspace(db,key,{op:'invite',role:'Guard',name:'Test'})).key
 const call=(path,k,body)=>onRequest({env:{SCHEDULER_DB:db},request:new Request('https://example.org/onwatch/agent/'+path,{headers:{Authorization:'Bearer '+k},method:body?'POST':'GET',body:JSON.stringify(body)})})
 assert.equal((await call('context','')).status,403)
 const {revision}=await (await call('context',key)).json()
 const change={expectedRevision:revision,command:{op:'inventory',type:1,label:'Radio 02',previous:''}}
 assert.equal((await call('preview',key,change)).status,200)
 assert.equal((await call('api/execute',key,{baseRevision:revision,dryRun:true,command:change.command})).status,200)
 assert.equal((await workspace(db,key,{})).tools.equipment.length,0)
 assert.equal((await call('execute',key,change)).status,200)
 assert.equal((await call('execute',key,change)).status,409)
 const query=await (await call('query?path=tools.equipment&q=radio',guard)).json()
 assert.equal(query.value.length,1)
 assert.equal((await call('execute',guard,{expectedRevision:query.revision,command:{op:'invite',name:'Other',role:'Site manager'}})).status,403)
 assert.equal((await call('execute',guard,{expectedRevision:query.revision,command:{op:'trainingInitial'}})).status,400)
})
