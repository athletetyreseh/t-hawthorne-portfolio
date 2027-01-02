import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from './onwatch.test.mjs'
import {onRequest} from '../functions/onwatch/account.js'
import {onRequestGet} from '../functions/private/onwatch-account.js'
import {onRequest as route} from '../functions/_middleware.js'

test('Only the OnWatch root serves the public landing page',async()=>{
 const request=async url=>route({request:new Request(url),next:()=>new Response('original'),env:{
   ASSETS:{fetch:req=>new Response(req.url,{headers:{'X-Robots-Tag':'noindex'}})}
 }})
 const home=await request('https://onwatchops.com/?ref=demo')
 assert.equal(home.headers.has('X-Robots-Tag'),false)
 assert.equal(await home.text(),'https://onwatchops.com/onwatch/front/?ref=demo')
 assert.equal(await(await request('https://t-hawthorne.com/')).text(),'original')
 assert.equal(await(await request('https://onwatchops.com/onwatch/')).text(),'original')
 assert.equal((await request('https://www.onwatchops.com/')).headers.get('location'),'https://onwatchops.com/')
})

test('Company plan requests enforce access, prices and revisions through review and withdrawal',async()=>{
 const origin='https://test.invalid',email='owner@example.org',env={SCHEDULER_DB:localDB(),OWNER_EMAIL:email}
 const cookieOf=r=>r.headers.get('set-cookie')?.split(';')[0]
 const owner=cookieOf(await onRequestGet({request:new Request(origin+'/private/onwatch-account'),env,data:{privateUser:{email,isAdmin:true}}}))
 async function api(cookie,op,fields={},expected=200){
   const request=new Request(origin+'/onwatch/account',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...fields})})
   const response=await onRequest({request,env})
   const body=await response.json()
   assert.equal(response.status,expected,op+' '+JSON.stringify(body))
   return {...body,cookie:cookieOf(response)}
 }
 const signup=async login=>(await api('','signup',{name:login,email:login+'@example.invalid',password:'a test passphrase',confirmPassword:'a test passphrase'})).cookie
 const admin=await signup('admin'),member=await signup('member')
 const {id:company}=await api(admin,'createCompany',{name:'North',address:''})
 const {code}=await api(admin,'companyInvite',{company})
 await api(member,'joinCompany',{code})
 const request={company,plan:'operations',cycle:'annual',amount:1190,email:'accounts@example.org',revision:''}
 await api('','requestPlan',request,403)
 await api(member,'requestPlan',request,403)
 await api(admin,'requestPlan',{...request,amount:1},409)
 await api(admin,'requestPlan',{...request,plan:'other'},400)
 await api(admin,'requestPlan',{...request,email:'no'},400)
 const {revision}=await api(admin,'requestPlan',request)
 await api(admin,'requestPlan',request,409)
 await api(member,'billing',{company},403)
 await api(admin,'billingQueue',{},403)
 assert.equal((await api(admin,'billing',{company})).request.amount,1190)
 assert.equal((await api(owner,'billingQueue')).requests[0].email,request.email)
 await api(admin,'reviewBilling',{company,revision},403)
 const reviewed=await api(owner,'reviewBilling',{company,revision})
 assert.equal((await api(admin,'billing',{company})).request.status,'reviewed')
 await api(admin,'withdrawPlan',{company,revision},409)
 await api(admin,'requestPlan',{...request,revision:reviewed.revision,staff:45},409)
 const changed=await api(admin,'requestPlan',{...request,revision:reviewed.revision,cycle:'monthly',staff:45,amount:134})
 assert.equal((await api(admin,'billing',{company})).request.staff,45)
 await api(member,'withdrawPlan',{company,revision:changed.revision},403)
 await api(admin,'withdrawPlan',{company,revision:changed.revision})
 assert.deepEqual((await api(owner,'billingQueue')).requests,[])
})
