import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {onRequest} from '../functions/onwatch/scheduler/[[path]].js'
import {hash} from '../functions/_shared/onwatch.js'
import {onRequestGet as thState} from '../functions/tools/th-operations-scheduler/api/state.js'
import {onRequestGet as thHistory} from '../functions/tools/th-operations-scheduler/api/history.js'
const owner='owner@example.test'
async function ctx(path,access=true){
 const device='device:'+await hash('digest')
 const db={batch:async()=>[],prepare(sql){
   return {bind(...args){this.args=args;return this},
     async first(){
       if(sql.includes('ow_sessions'))return {account:'account'}
       if(sql.includes('credentials'))return {id:device,name:'person'}
       if(sql.includes('FROM ow_members'))return {id:'person',site:'Block 23',rights:'["schedule"]',digest:'digest'}
       if(sql.includes('ow_accounts'))return access?{ok:1}:null
       if(sql.includes('scheduler_state')){assert.equal(this.args[0],owner);return {revision:42,state_json:'{"rows":[]}',updated_at:'2026-12-30'}}
       return null
     },async run(){},async all(){if(!this.args)return {results:[]};assert.equal(this.args[0],owner);return {results:[{revision:41,id:3}]}}}
 }}
 return {request:new Request('https://onwatchops.com/onwatch/scheduler/'+path,{headers:{Cookie:'__Host-ow-account=a; __Host-ow-device=d','Sec-Fetch-Site':'same-origin'}}),env:{OWNER_EMAIL:owner,SCHEDULER_DB:db,LIFE:db,ASSETS:{async fetch(req){
   let p=new URL(req.url).pathname
   return new Response(await readFile('portfolio-site'+p+(p.endsWith('/')?'index.html':'')))
 }}},data:{}}
}
test('OnWatch serves the original manager and officer applications',async()=>{
 for(const [path,pattern] of [['',/id="tbCopy"/],['cloud-sync.js',/PENDING_SAVE_KEY/],['officers/',/class="officer-app"/],['officers/officer-schedule.js',/officer-schedule\/api/]]){
   const r=await onRequest(await ctx(path))
   assert.equal(r.status,200)
   assert.match(await r.text(),pattern)
 }
})
test('live TH state and history use identical owner scope, rejecting unrelated sessions',async()=>{
 for(const [path,read] of [['api/state',thState],['api/history',thHistory]]){
   assert.equal((await onRequest(await ctx(path,false))).status,403)
   const c=await ctx(path),r=await onRequest(c)
   assert.equal(r.status,200)
   assert.deepEqual(await r.json(),await (await read(c)).json())
 }
})
test('Both scheduler layouts use the OnWatch shell and open shifts render hours',async()=>{
 for(const path of ['', 'officers/']){
   const html=await (await onRequest(await ctx(path))).text()
   assert.ok(html.includes('/onwatch/roster-shell.css'))
   assert.ok(html.includes('/onwatch/roster-shell.js'))
   if(!path)assert.ok(html.includes("if(a.status==='open')return `${hr}<span"))
 }
})
test('Schedule overview shows site shifts, filters hidden posts and restricts editor link',async()=>{
 const {runInNewContext}=await import('node:vm')
 const code=await readFile('portfolio-site/onwatch/schedule-overview.js','utf8')
 const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Phoenix'})
 const row={site:'Cityscape',post:'Lobby',assignments:{[date]:{name:'Officer A',status:'assigned',start:'0700',end:'1500'}}}
 for(const operationsView of ['manager','officers']){
   const nodes=[]
   const el=(p,tag,text)=>{const node={tag,text,isConnected:true,replaceChildren(){}};nodes.push(node);return node}
   runInNewContext(code+';scheduleOverview()',{
    main:{},el,data:{site:'CityScape',operationsView},document:{hidden:false},setInterval(){},
    fetch:async()=>({ok:true,json:async()=>({revision:1,schedule:{rows:[row,{...row,site:'Other',post:'Other site'},{...row,scope:'history-only',post:'Hidden'}]}})})
   })
   await new Promise(resolve=>setImmediate(resolve))
   assert.equal(nodes.some(n=>n.href==='/onwatch/scheduler/'),operationsView==='manager')
   assert.ok(nodes.some(n=>n.href==='/onwatch/scheduler/officers/'))
   assert.ok(nodes.some(n=>n.text==='07:00 – 15:00'))
   assert.ok(!nodes.some(n=>/Hidden|Other site/.test(n.text)))
 }
})

test('Only same-origin embedded roster views replace their navigation with OnWatch controls',async()=>{
 for(const path of ['','officers/']){
  const standalone=await onRequest(await ctx(path))
  assert.equal(standalone.headers.get('X-Frame-Options'),'DENY')
  const embedded=await onRequest(await ctx(path+'?workspace=1'))
  assert.equal(embedded.headers.get('X-Frame-Options'),'SAMEORIGIN')
  assert.match(embedded.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/)
  assert.match(await embedded.text(),/#owTop,#owBottom\{display:none!important/)
 }
 assert.equal((await onRequest(await ctx('?workspace=1',false))).status,302)
})

test('Officer week uses master weekdays and keeps explicitly open exceptions empty',async()=>{
 const {runInNewContext}=await import('node:vm')
 const code=await readFile('portfolio-site/onwatch/master.js','utf8')
 const person=runInNewContext(code+';scheduledPerson')
 const plan={anchor:'2026-12-24',cells:{'s/0':'p','s/2026-12-31':''},people:[{id:'p',name:'Sam'}]}
 assert.equal(person(plan,{id:'s'},'2026-12-17').name,'Sam')
 assert.equal(person(plan,{id:'s'},'2026-12-31'),undefined)
 assert.equal(person(plan,{id:'s'},'2027-01-07').name,'Sam')
})

test('Pinching on a shift scales only the workspace and respects limits',async()=>{
 const {runInNewContext}=await import('node:vm')
 const code=await readFile('portfolio-site/onwatch/schedule-zoom.js','utf8')
 const zoom=runInNewContext(code+';scheduleZoom')
 const handlers={},surface={style:{},addEventListener(k,fn){handlers[k]=fn}}
 let scale=1
 zoom(surface,scale,n=>scale=n,()=>null)
 const touch=x=>({target:{tagName:'TD'},touches:[0,x].map(clientX=>({clientX,clientY:20})),stopPropagation(){}})
 handlers.touchstart(touch(100))
 handlers.touchmove(touch(150))
 assert.equal(scale,1.5)
 handlers.touchmove(touch(500))
 assert.equal(scale,2)
 handlers.touchend({touches:[]})
 handlers.touchstart(touch(150))
 handlers.touchmove(touch(10))
 assert.equal(scale,.4)
})
