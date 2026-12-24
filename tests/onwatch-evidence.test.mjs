import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from './onwatch.test.mjs'
import {workspace,bootstrap} from '../functions/_shared/onwatch.js'
import {onRequest} from '../functions/onwatch/evidence.js'
test('file transfers are scoped, idempotent, complete and required before approval',async()=>{
 const db=localDB(),{key}=await bootstrap(db,'Block 23','Lead')
 const other=(await bootstrap(db,'CityScape','Other')).key
 const invite=async name=>(await workspace(db,key,{op:'invite',role:'Guard',name})).key
 const author=await invite('Officer'),peer=await invite('Peer')
 const id=crypto.randomUUID(),file=crypto.randomUUID()
 const report={form:0,site:'Block 23',state:'New',id,template:'DAR','Additional file 1':'ow-file/'+file,
    evidence:[{id:file,field:'Additional file 1',name:'example.pdf',size:500}]}
 const state=await workspace(db,author,{op:'sync',reports:[report]})
 assert.equal(state.reports[0].evidence[0].size,undefined)
 const approve={op:'review',id,state:'Approved',previous:'New'}
 await assert.rejects(workspace(db,key,approve),{status:409})
 const call=(token,body)=>onRequest({env:{SCHEDULER_DB:db},request:new Request('https://example.org/onwatch/evidence?report='+id+'&file='+file,{method:body?'PUT':'GET',body,headers:{Authorization:'Bearer '+token,'Content-Length':String(body?.length||0)}})})
 const bytes=new Uint8Array(524300).fill(63);bytes[524299]=28
 assert.equal((await call(key,bytes)).status,403)
 assert.equal((await call(peer,bytes)).status,403)
 assert.equal((await call(author,new Uint8Array(8388609))).status,413)
 assert.equal((await call(author,bytes)).status,200)
 assert.equal((await call(author,bytes)).status,200)
 assert.equal((await call(author,bytes.slice(1))).status,409)
 assert.equal((await call(peer)).status,403)
 assert.equal((await call(other)).status,403)
 for(const who of [author,key])assert.deepEqual(new Uint8Array(await (await call(who)).arrayBuffer()),bytes)
 assert.equal((await workspace(db,key,approve)).reports[0].evidence[0].size,bytes.length)
})
