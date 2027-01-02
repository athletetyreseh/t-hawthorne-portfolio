import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from './onwatch.test.mjs'
import {workspace,bootstrap} from '../functions/_shared/onwatch.js'
import {onRequest} from '../functions/onwatch/account.js'
import {onRequestPost} from '../functions/onwatch/v1.js'
import {createHash} from 'node:crypto'
test('Membership requests, approval isolation, mobile exchange, revocation',async()=>{
 const db=localDB(),env={SCHEDULER_DB:db},origin='https://test.invalid'
 let cookie=''
 async function account(op,data={},status=200){
   const request=new Request(origin+'/onwatch/account',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...data})})
   const response=await onRequest({env,request})
   const result=await response.json()
   assert.equal(response.status,status,op+JSON.stringify(result))
   cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
   return result
 }
 const credentials={name:'Test User',login:'test@example.invalid',email:'test@example.invalid',password:'example test only',confirmPassword:'example test only'}
 await account('signup',{...credentials,email:'test'},400)
 await account('signup',{...credentials,confirmPassword:'does not match'},400)
 await account('signup',{...credentials,email:'Test@Example.Invalid'})
 await account('salesQueue',{},403)
 await account('signup',credentials,409)
 await account('logout')
 await account('login',{...credentials,password:'incorrect pass'},403)
 await account('login',credentials)
 await account('create',{site:'Block 23'},403)
 await account('create',{site:'HQ',org:'Synthetic'})
 const {key}=await bootstrap(db,'Block 23','Lead')
 const other=(await bootstrap(db,'CityScape','Other')).key
 await account('claim',{key:other})
 const code=(await workspace(db,key,{op:'joinCode'})).joinCode
 await account('join',{code})
 await account('join',{code},409)
 assert.equal((await account('list')).sites.length,2)
 const {joins}=await workspace(db,key,{})
 const id=joins[0].id
 await assert.rejects(workspace(db,other,{op:'decideJoin',id,approve:true}),{status:409})
 await workspace(db,key,{op:'decideJoin',id,approve:true})
 await assert.rejects(workspace(db,key,{op:'decideJoin',id,approve:true}),{status:409})
 const verifier='synthetic',challenge=createHash('sha256').update(verifier).digest('base64url')
 const pair=await account('transfer',{challenge})
 await account('pair',{...pair,verifier:'bad'},403)
 const {sites}=await account('pair',{...pair,verifier})
 await account('pair',{...pair,verifier},403)
 assert.equal(sites.length,3)
 const site=sites.find(s=>s.site==='Block 23')
 const call=()=>onRequestPost({env,request:new Request(origin+'/onwatch/v1',{method:'POST',headers:{authorization:'Bearer '+site.key},body:'{}'})})
 const r=await (await call()).json()
 assert.equal(r.role,'Guard')
 assert.equal(r.joins,undefined)
 assert.equal(r.joinCode,undefined)
 const lookup=(token,known=[],op='mobileSites')=>onRequest({env,request:new Request(origin+'/onwatch/account',{
   method:'POST',headers:{'X-OnWatch':'Android',authorization:'Bearer '+token,'content-type':'application/json'},
   body:JSON.stringify({op,known})
 })})
 const logos=()=>lookup(site.key,[],'mobileLogos')
 assert.equal((await logos()).status,200)
 const refreshed=await (await lookup(site.key,sites)).json()
 assert.equal(refreshed.sites.length,3)
 assert.ok(refreshed.sites.every(member=>!member.key))
 assert.equal((await (await lookup(other)).json()).sites.length,1)
 const refreshedKeys=await (await lookup(site.key)).json()
 assert.ok(refreshedKeys.sites.every(member=>member.key?.startsWith('owm_')))
 await account('revoke')
 assert.equal((await logos()).status,403)
 assert.equal((await lookup(site.key)).status,403)
 assert.equal((await call()).status,403)
})
test('Verified owner recovers existing memberships and new accounts see only their own sites',async()=>{
 const {onRequestGet}=await import('../functions/private/onwatch-account.js')
 const db=localDB(),email='owner@example.org',env={OWNER_EMAIL:email,SCHEDULER_DB:db}
 const {key}=await bootstrap(db,'Block 23','Original',email)
 const before=await workspace(db,key,{})
 const origin='https://test.invalid',request=new Request(origin+'/private/onwatch-account')
 const login=privateUser=>onRequestGet({request,env,data:{privateUser}})
 assert.equal((await login({email,isAdmin:false})).status,403)
 const cookie=(await login({email,isAdmin:true})).headers.get('set-cookie').split(';')[0]
 const api=async body=>onRequest({env,request:new Request(origin+'/onwatch/account',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)})})
 const first=await (await api({op:'list'})).json()
 assert.deepEqual(first.sites.map(site=>site.site),['Block 23'])
 assert.equal(first.companies[0].name,'IPSA Security Services')
 assert.equal(first.companies[0].role,'Admin')
 await bootstrap(db,'CityScape','Original',email)
 const {sites}=await (await api({op:'list'})).json()
 assert.deepEqual((await (await api({op:'list'})).json()).sites,sites)
 const signup=await api({op:'signup',email:'newworker@example.invalid',confirmPassword:'synthetic example',name:'New Worker',password:'synthetic example'})
 const freshCookie=signup.headers.get('set-cookie').split(';')[0]
 const fresh=await onRequest({env,request:new Request(origin+'/onwatch/account',{method:'POST',headers:{origin,cookie:freshCookie,'content-type':'application/json'},body:'{"op":"list"}'})})
 const freshAccount=await fresh.json()
 assert.deepEqual(freshAccount.sites,[])
 assert.deepEqual(freshAccount.companies,[])
 assert.equal(sites.length,2)
 assert.equal(sites[0].id,before.id)
 assert.equal((await api({op:'create',site:'CityScape'})).status,409)
})
test('History search limits results to the signed-in site and shared fields',async()=>{
 const db=localDB()
 const {key}=await bootstrap(db,'Block 23','Lead')
 const other=(await bootstrap(db,'CityScape','Other')).key
 const guard=(await workspace(db,key,{op:'invite',role:'Guard',name:'Patrol'})).key
 await workspace(db,key,{op:'postNote',text:'West garage lighting',id:crypto.randomUUID()})
 const search={op:'searchHistory',kind:'passdowns',query:'lighting garage',offset:0}
 assert.equal((await workspace(db,guard,search)).hits.length,1)
 assert.equal((await workspace(db,other,search)).hits.length,0)
 await assert.rejects(workspace(db,guard,{...search,kind:'report'}),{status:400})
 await assert.rejects(workspace(db,guard,{...search,expectedMember:'other'}),{status:409})
})

test('Managers can assign linked staff only across sites they manage',async()=>{
 const {onRequestGet}=await import('../functions/private/onwatch-account.js')
 const db=localDB(),email='owner@example.org',env={OWNER_EMAIL:email,SCHEDULER_DB:db}
 const origin='https://test.invalid'
 const request=new Request(origin+'/private/onwatch-account')
 const owner=await onRequestGet({request,env,data:{privateUser:{email,isAdmin:true}}})
 const ownerCookie=owner.headers.get('set-cookie').split(';')[0]
 const api=(body,cookie=ownerCookie)=>onRequest({env,request:new Request(origin+'/onwatch/account',{
   method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)
 })})
 const source=(await bootstrap(db,'Block 23','Lead',email)).key
 for(const site of ['Block 23','CityScape'])assert.equal((await api({op:'create',site})).status,200)
 const {sites}=await (await api({op:'list'})).json()
 const worker=(await workspace(db,source,{op:'invite',name:'Staff',role:'Guard'})).key
 const signup=await api({op:'signup',email:'teststaff@example.invalid',confirmPassword:'synthetic password',name:'Staff',password:'synthetic password'})
 const workerCookie=signup.headers.get('set-cookie').split(';')[0]
 assert.equal((await api({op:'claim',key:worker},workerCookie)).status,200)
 const member=(await workspace(db,worker,{})).id
 const assignment={op:'assignSite',source:sites[0].id,target:sites[1].id,member}
 assert.equal((await api(assignment,workerCookie)).status,403)
 assert.equal((await api(assignment)).status,200)
 assert.equal((await api(assignment)).status,409)
 const assigned=(await (await api({op:'list'},workerCookie)).json()).sites
 assert.deepEqual(assigned.map(({site,role})=>[site,role]),[['Block 23','Guard'],['CityScape','Guard']])
})

test('Incident settings and staff profiles stay site scoped',async()=>{
 const db=localDB()
 const {key}=await bootstrap(db,'Block 23','Lead')
 const other=(await bootstrap(db,'CityScape','Other')).key
 const user=(await workspace(db,key,{op:'invite',role:'Guard',name:'Officer'})).key
 const {id:member}=await workspace(db,user,{})
 const profile={op:'staffProfile',id:member,previous:'',name:'Officer Display',phone:'5550100',email:'officer@example.invalid'}
 await assert.rejects(workspace(db,other,profile),{status:403})
 await assert.rejects(workspace(db,user,profile),{status:403})
 const edited=await workspace(db,key,profile)
 assert.equal(edited.staffProfiles[member].name,'Officer Display')
 const own=await workspace(db,user,{})
 assert.equal(own.profile.email,'officer@example.invalid')
 assert.equal(own.staffProfiles,undefined)
 const category=edited.incidentCategories[0]
 const change={op:'incidentCategory',id:category.id,previous:JSON.stringify(category),item:{...category,level:4,checklist:['Gate closed?']}}
 await assert.rejects(workspace(db,user,change),{status:403})
 const changed=await workspace(db,key,change)
 assert.equal(changed.incidentCategories[0].level,4)
 await assert.rejects(workspace(db,key,change),{status:409})
 assert.equal((await workspace(db,other,{})).incidentCategories[0].level,5)
})

test('Level five report email sends once and keeps report details in OnWatch',async()=>{
 const {deliverReportAlerts}=await import('../functions/_shared/onwatch-report-mail.js')
 const db=localDB()
 const {key}=await bootstrap(db,'Block 23','Manager')
 const manager=await workspace(db,key,{op:'routing',routing:{Routine:'',Important:'',Urgent:'manager@example.test'}})
 const category=manager.incidentCategories[0]
 const report={id:crypto.randomUUID(),site:'Block 23',state:'New',form:0,template:'Daily activity report',
   'Incident type':category.name+' · '+category.code,Description:'This narrative stays in OnWatch.'}
 await workspace(db,key,{op:'sync',reports:[report]})
 const sent=[]
 const savedFetch=globalThis.fetch
 globalThis.fetch=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'synthetic'})}
 try{
   const env={RESEND_API_KEY:'synthetic',ONWATCH_EMAIL_FROM:'reports@example.test'}
   await deliverReportAlerts(env,db,'CityScape',manager.id)
   await deliverReportAlerts(env,db,'Block 23',manager.id)
   await deliverReportAlerts(env,db,'Block 23',manager.id)
 }finally{globalThis.fetch=savedFetch}
 assert.equal(sent.length,1)
 assert.deepEqual(sent[0].to,['manager@example.test'])
 assert.ok(!sent[0].text.includes(report.Description))
 assert.equal((await workspace(db,key,{})).reports[0].reportEmail,'Sent')
})

test('Company onboarding keeps company and site access independent',async()=>{
 const db=localDB(),env={SCHEDULER_DB:db},origin='https://test.invalid'
 const call=async(op,fields={},cookie='',status=200)=>{
   const response=await onRequest({env,request:new Request(origin+'/onwatch/account',{
     method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...fields})
   })})
   const result=await response.json()
   assert.equal(response.status,status,op+JSON.stringify(result))
   return {...result,cookie:response.headers.get('set-cookie')?.split(';')[0]}
 }
 const signup=login=>call('signup',{name:login,email:login+'@example.invalid',password:'synthetic test password',confirmPassword:'synthetic test password'})
 const {cookie:admin}=await signup('companyadmin')
 const {cookie:worker}=await signup('companyworker')
 const {id:company}=await call('createCompany',{name:'Acme Security',address:''},admin)
 await call('companyDetails',{company,name:'Acme Security',address:'123 Test Street'},admin)
 await call('create',{company,site:'HQ'},admin)
 const before=await call('list',{},worker)
 assert.deepEqual(before.companies,[])
 assert.deepEqual(before.sites,[])
 await call('create',{company,site:'Branch'},worker,403)
 const {code:expired}=await call('companyInvite',{company},admin)
 const {code}=await call('companyInvite',{company},admin)
 await call('joinCompany',{code:expired},worker,400)
 await call('joinCompany',{code},worker)
 await call('companyInvite',{company},worker,403)
 await call('companyDetails',{company,name:'Other',address:''},worker,403)
 const after=await call('list',{},worker)
 assert.deepEqual(after.companies,[{id:company,name:'Acme Security',address:'123 Test Street',role:'Member'}])
 assert.deepEqual(after.sites,[])
 const owner=await call('list',{},admin)
 assert.equal(owner.sites[0].siteLabel,'HQ')
 assert.equal(owner.sites[0].companyId,company)
 const site=owner.sites[0].site
 const item={client:'Example Client',contact:'Test',address:'10 Example Way'}
 await call('property',{company,site,item},worker,403)
 await call('property',{company,site:'Not assigned',item},admin,403)
 await call('property',{company,site,item:{...item,clientLogo:'javascript:void(0)'}},admin,400)
 await call('property',{company,site,item},admin)
 const saved=(await call('list',{},admin)).sites[0]
 assert.equal(saved.property.client,item.client)
 assert.equal(saved.address,item.address)
 assert.deepEqual((await call('list',{},worker)).sites,[])
})

test('One personal profile follows a linked account across sites and devices',async()=>{
 const db=localDB(),origin='https://test.invalid'
 const life={prepare(query){
   const statement=db.prepare(query)
   return Object.assign(statement,{run:()=>db.batch([statement])})
 }}
 const env={SCHEDULER_DB:db,LIFE:life}
 await life.prepare("CREATE TABLE credentials(hash TEXT PRIMARY KEY,id TEXT,name TEXT,spaces TEXT,scopes TEXT,expires INTEGER,kind TEXT,revoked INTEGER DEFAULT 0)").run()
 const {key:first}=await bootstrap(db,'First site','First name')
 const {key:second}=await bootstrap(db,'Second site','Second name')
 const {key:stranger}=await bootstrap(db,'Unrelated company','Other manager')
 const save=(name,phone='',email='',photo='',previous='')=>({op:'profile',name,phone,email,photo,previous})
 await workspace(db,first,save('Existing name','5550100'))
 await workspace(db,second,save('Existing name','','test@example.invalid'))
 let cookie=''
 const account=async(op,fields={})=>{
   const res=await onRequest({env,request:new Request(origin+'/onwatch/account',{
     method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...fields})
   })})
   assert.equal(res.status,200,op)
   return res
 }
 cookie=(await account('signup',{name:'Member',email:'profilemember@example.invalid',confirmPassword:'synthetic password',password:'synthetic password'})).headers.get('set-cookie').split(';')[0]
 for(const key of [first,second])await account('claim',{key})
 const {sites}=await (await account('list')).json()
 const browserCookie=(await account('open',{id:sites[0].id})).headers.get('set-cookie').split(';')[0]
 const verifier='synthetic profile verifier',challenge=createHash('sha256').update(verifier).digest('base64url')
 const pair=await (await account('transfer',{challenge})).json()
 const mobile=(await (await account('pair',{...pair,verifier})).json()).sites[1].key
 const call=(auth,fields={},status=200)=>onRequestPost({env,request:new Request(origin+'/onwatch/v1',{
   method:'POST',headers:{origin,cookie:cookie+'; '+browserCookie,authorization:auth},body:JSON.stringify(fields)
 })}).then(async res=>{assert.equal(res.status,status);return res.json()})
 const desktop=await call('Device')
 const phone=await call('Bearer '+mobile)
 assert.deepEqual(desktop.profile,phone.profile)
 assert.equal(desktop.profileScope,'account')
 assert.equal(phone.profile.phone,'5550100')
 assert.equal(phone.profile.email,'test@example.invalid')
 const photo='data:image/jpeg;base64,AAAA'
 const edited=await call('Device',save('Shared name','5550123','new@example.invalid',photo,desktop.profile.revision))
 const refreshed=await call('Bearer '+mobile,{op:'sync',since:phone.revision})
 assert.deepEqual(refreshed.profile,edited.profile)
 await call('Bearer '+mobile,save('Stale name','','','',phone.profile.revision),409)
 const cleared=await call('Bearer '+mobile,save('Shared name','','','',edited.profile.revision))
 assert.deepEqual((await call('Device')).profile,cleared.profile)
 assert.equal(cleared.profile.phone,'')
 assert.equal(cleared.profile.photo,'')
 assert.equal((await call('Bearer '+first)).profile.phone,'5550100')
 const siteOnly=await onRequestPost({env,request:new Request(origin+'/onwatch/v1',{
   method:'POST',headers:{origin,cookie:browserCookie,authorization:'Device'},body:'{}'
 })})
 assert.equal((await siteOnly.json()).profileScope,'site')
 assert.deepEqual((await workspace(db,stranger,{})).profile,{})
})

test('Preview transfer preserves mapped tags and prevents duplicate or cross-site posts',async()=>{
 const db=localDB()
 const {key}=await bootstrap(db,'Block 23','Manager')
 const guard=(await workspace(db,key,{op:'invite',name:'Officer',role:'Guard'})).key
 const point={name:'Lobby',tag:'QR1',nfc:'tag1',lat:33,lng:-112,radius:30}
 const command={op:'importPreview',site:'Block 23',routes:[{name:'Tour',slot:0,points:[point]}],
   notes:[{by:'Officer',stamp:1234567,text:'Check lobby'}]}
 await assert.rejects(workspace(db,guard,command),{status:403})
 await assert.rejects(workspace(db,key,{...command,site:'CityScape'}),{status:403})
 const result=await workspace(db,key,command)
 assert.deepEqual(result.patrols[0].points[0],point)
 await assert.rejects(workspace(db,key,command),{status:409})
 const retry=await workspace(db,key,{...command,routes:[]})
 assert.equal(retry.tools.passdowns.length,1)
 assert.equal(retry.tools.passdowns[0].owner,'Officer')
})

test('Report PDFs use the selected site and company and paginate long narratives',async()=>{
 const {reportPDF}=await import('../functions/_shared/report-pdf.js')
 const {PDFDocument}=await import('pdf-lib')
 const pdf=await reportPDF(null,'Test',{id:'abc12345',template:'Incident',owner:'Officer',Description:'Long text '.repeat(1500),Initials:'M,10,12;L,30,40;'},
    {name:'Example Security',label:'Test',address:'Phoenix'},Date.now())
 assert.ok((await PDFDocument.load(pdf)).getPageCount()>1)
})

test('Owner pilot sends a single PDF to the verified owner even with client routing configured',async()=>{
 const {deliverReportAlerts}=await import('../functions/_shared/onwatch-report-mail.js')
 const db=localDB(),site='Block 23',mailOwner='owner@example.invalid'
 const {key}=await bootstrap(db,site,'Lead',mailOwner)
 const manager=await workspace(db,key,{op:'routing',routing:{Routine:'client@example.invalid',Important:'',Urgent:''}})
 const report={id:crypto.randomUUID(),site,state:'New',form:0,template:'Daily activity report',Description:'Test narrative'}
 await workspace(db,key,{op:'sync',reports:[report]},{mailOwner})
 const env={ONWATCH_OWNER_TEST:'yes',OWNER_EMAIL:mailOwner,RESEND_API_KEY:'synthetic'}
 const original=globalThis.fetch,sent=[]
 try{
   globalThis.fetch=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'test-id'})}
   await deliverReportAlerts(env,db,site,manager.id)
   await deliverReportAlerts(env,db,site,manager.id)
 }finally{globalThis.fetch=original}
 assert.equal(sent.length,1)
 assert.deepEqual(sent[0].to,[mailOwner])
 assert.equal(sent[0].bcc,undefined)
 assert.equal(sent[0].cc,undefined)
 assert.match(sent[0].from,/no-reply@/)
 assert.match(sent[0].subject,/^\[TEST\]/)
 assert.equal(Buffer.from(sent[0].attachments[0].content,'base64').subarray(0,5).toString(),'%PDF-')
 assert.equal((await workspace(db,key,{})).reports[0].reportEmail,'Sent')
})

test('Owner domain handoff preserves memberships and rejects replay',async()=>{
 const db=localDB(),email='owner@example.invalid',env={SCHEDULER_DB:db,OWNER_EMAIL:email}
 await bootstrap(db,'Block 23','Owner',email)
 const {onRequestGet}=await import('../functions/private/onwatch-account.js')
 const verifier=crypto.randomUUID()
 const challenge=createHash('sha256').update(verifier).digest('hex')
 const request=new Request('https://t-hawthorne.com/private/onwatch-account?onwatchops='+challenge)
 const handoff=await onRequestGet({env,request,data:{privateUser:{isAdmin:true,email}}})
 assert.equal(handoff.status,303)
 const destination=new URL(handoff.headers.get('Location'))
 assert.equal(destination.hostname,'onwatchops.com')
 const code=destination.hash.slice(7)
 const call=(origin,body,cookie='')=>onRequest({env,request:new Request(origin+'/onwatch/account',{
   method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)
 })})
 const origin=destination.origin
 const inquiry={op:'salesInquiry',name:'Test',company:'Example',email:'lead@example.invalid'}
 assert.equal((await call(origin,{...inquiry,email:'invalid'})).status,400)
 assert.equal((await call(origin,inquiry)).status,200)
 assert.equal((await call(origin,{op:'salesQueue'})).status,403)
 const command={op:'ownerHandoff',code,verifier}
 assert.equal((await call(origin,{...command,verifier:crypto.randomUUID()})).status,403)
 const redeemed=await call(origin,command)
 assert.equal(redeemed.status,200)
 const cookie=redeemed.headers.get('set-cookie').split(';')[0]
 const sales=await (await call(origin,{op:'salesQueue'},cookie)).json()
 assert.equal(sales.inquiries[0].email,inquiry.email)
 const account=await (await call(origin,{op:'list'},cookie)).json()
 assert.ok(account.owner)
 assert.equal(account.sites[0].site,'Block 23')
 assert.equal((await call(origin,command)).status,403)
})

test('Configured providers use the new domain and reject mismatched state',async()=>{
 const env={SCHEDULER_DB:localDB()}
 const endpoint='https://onwatchops.com/onwatch/account'
 for(const provider of ['google','microsoft','apple']){
   env['OW_'+provider.toUpperCase()+'_ID']='test-client'
   env['OW_'+provider.toUpperCase()+'_SECRET']='synthetic'
   const start=await onRequest({env,request:new Request(endpoint+'?'+provider)})
   assert.equal(start.status,303)
   const url=new URL(start.headers.get('location'))
   assert.equal(url.searchParams.get('redirect_uri'),endpoint)
   assert.ok(url.searchParams.get('nonce'))
   const cookie=start.headers.get('set-cookie').split(';')[0]
   const request=provider==='apple'?new Request(endpoint,{method:'POST',headers:{cookie,origin:'https://appleid.apple.com'},body:new URLSearchParams({code:'fake',state:'incorrect'})}):new Request(endpoint+'?code=fake&state=incorrect',{headers:{cookie}})
   assert.equal((await onRequest({env,request})).status,403)
 }
})

test('Instant site links require names, grant Guard only and rotate. Clock edits reach managers.',async()=>{
 const db=localDB(),env={SCHEDULER_DB:db},origin='https://test.invalid'
 let cookie=''
 async function account(op,data={},status=200){
   const request=new Request(origin+'/onwatch/account',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...data})})
   const response=await onRequest({env,request})
   const result=await response.json()
   assert.equal(response.status,status,op+JSON.stringify(result))
   cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
   return result
 }
 const credentials={name:'Test User',login:'test@example.invalid',email:'test@example.invalid',password:'example test only',confirmPassword:'example test only'}
 await account('signup',credentials)
 const {key}=await bootstrap(db,'Sample','Lead')
 const instant=async()=>(await workspace(db,key,{op:'joinCode',instant:true})).joinCode
 const old=await instant(),code=await instant()
 await account('join',{code:old},400)
 await account('join',{code},400)
 const {id}=await account('join',{code,first:'Test',last:'Officer',role:'Site manager'})
 const [site]= (await account('list',{logos:true})).sites
 assert.equal(site.id,id)
 assert.equal(site.role,'Guard')
 const guard=(await workspace(db,key,{op:'invite',name:'Officer Two',role:'Guard'})).key
 const event={op:'clock',in:true,id:crypto.randomUUID(),previous:'',at:Date.now()-60000}
 const view=await workspace(db,guard,event)
 assert.equal(view.clockReviews,undefined)
 assert.equal((await workspace(db,key,{})).clockReviews[0].stamp,event.at)
})

test('Archive preview returns a PDF only for the active membership',async()=>{
 const db=localDB(),env={SCHEDULER_DB:db}
 const {key}=await bootstrap(db,'Sample','Lead')
 const report={id:crypto.randomUUID(),site:'Sample',state:'New',form:0,template:'Daily activity report',Description:'Synthetic'}
 const view=await workspace(db,key,{op:'sync',reports:[report]})
 const preview=expectedMember=>onRequestPost({env,request:new Request('https://test.invalid/onwatch/v1',{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify({op:'reportPdf',expectedMember,id:report.id})})})
 assert.equal((await preview('other')).status,403)
 const response=await preview(view.id)
 assert.equal(response.status,200)
 assert.equal((await response.text()).slice(0,5),'%PDF-')
})

test('Provider callbacks issue OnWatch sessions with signed identities and bound codes',async t=>{
 const {generateKeyPair,exportJWK,SignJWT,exportPKCS8,jwtVerify}=await import('jose')
 const signing=await generateKeyPair('RS256')
 const appleKeys=await generateKeyPair('ES256',{extractable:true})
 const jwk={...await exportJWK(signing.publicKey),kid:'test',alg:'RS256'}
 const origin='https://onwatchops.com',endpoint=origin+'/onwatch/account'
 const tid='12345678-1234-1234-1234-123456789abc'
 const env={SCHEDULER_DB:localDB(),OW_APPLE_KEY_ID:'test',OW_APPLE_TEAM_ID:'team',
   OW_APPLE_PRIVATE_KEY:await exportPKCS8(appleKeys.privateKey)}
 let token,exchange
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   if(opts.method==='POST'){
     exchange=opts.body
     return Response.json({id_token:token})
   }
   return Response.json({keys:[jwk]})
 })
 for(const [method,issuer] of Object.entries({google:'https://accounts.google.com',microsoft:'https://login.microsoftonline.com/'+tid+'/v2.0',apple:'https://appleid.apple.com'})){
   const prefix='OW_'+method.toUpperCase()
   env[prefix+'_ID']=method+'-client'
   if(method!=='apple')env[prefix+'_SECRET']='test-secret'
   const verifier='1'.repeat(64)
   const ios=method==='google'?'&ios='+createHash('sha256').update(verifier).digest('hex'):''
   const start=await onRequest({env,request:new Request(endpoint+'?'+method+ios)})
   const params=new URL(start.headers.get('location')).searchParams
   const cookie=start.headers.get('set-cookie').split(';')[0]
   const body=new URLSearchParams({code:'test-code',state:params.get('state')})
   const callback=()=>method==='apple'?new Request(endpoint,{method:'POST',headers:{cookie,origin:issuer},body}):new Request(endpoint+'?'+body,{headers:{cookie}})
   if(method==='apple')body.set('user',JSON.stringify({name:{firstName:'Test',lastName:'User'}}))
   const sign=nonce=>new SignJWT({tid,nonce,name:method==='apple'?undefined:'Test User'})
     .setProtectedHeader({alg:'RS256',kid:'test'}).setSubject('employee').setAudience(method+'-client')
     .setIssuer(issuer).setIssuedAt().setExpirationTime('5m').sign(signing.privateKey)
   token=await sign('wrong')
   assert.equal((await onRequest({env,request:callback()})).status,403)
   token=await sign(params.get('nonce'))
   const result=await onRequest({env,request:callback()})
   assert.equal(result.status,303,method)
   if(method==='apple'){
     await jwtVerify(exchange.get('client_secret'),appleKeys.publicKey,{issuer:'team',subject:'apple-client',audience:issuer})
   }else{
     assert.equal(createHash('sha256').update(exchange.get('code_verifier')).digest('base64url'),params.get('code_challenge'))
   }
   let authenticated=result
   if(ios){
     const url=new URL(result.headers.get('location'))
     assert.equal(url.protocol,'onwatch-ios:')
     const claim=v=>onRequest({env,request:new Request(endpoint,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({op:'iosSession',code:url.searchParams.get('code'),verifier:v})})})
     assert.equal((await claim('2'.repeat(64))).status,403)
     authenticated=await claim(verifier)
     assert.equal(authenticated.status,200)
     assert.equal((await claim(verifier)).status,403)
   }
   const session=authenticated.headers.getSetCookie().find(x=>x.startsWith('__Host-ow-account=')).split(';')[0]
   const list=await onRequest({env,request:new Request(endpoint,{method:'POST',headers:{cookie:session,origin,'content-type':'application/json'},body:JSON.stringify({op:'list'})})})
   assert.equal((await list.json()).name,'Test User')
 }
})
