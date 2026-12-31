import * as a0 from '../../tools/th-operations-scheduler/api/capabilities.js'
import * as a1 from '../../tools/th-operations-scheduler/api/command-history.js'
import * as a2 from '../../tools/th-operations-scheduler/api/command-undo.js'
import * as a3 from '../../tools/th-operations-scheduler/api/commands.js'
import * as a4 from '../../tools/th-operations-scheduler/api/history.js'
import * as a5 from '../../tools/th-operations-scheduler/api/officer-admin.js'
import * as a6 from '../../tools/th-operations-scheduler/api/officer-public.js'
import * as a7 from '../../tools/th-operations-scheduler/api/pin-access.js'
import * as a8 from '../../tools/th-operations-scheduler/api/restore.js'
import * as a9 from '../../tools/th-operations-scheduler/api/state.js'
const endpoints={'capabilities':a0,'command-history':a1,'command-undo':a2,'commands':a3,'history':a4,'officer-admin':a5,'officer-public':a6,'pin-access':a7,'restore':a8,'state':a9}
import {profileSession,resolveDevice,watchDb} from '../../_shared/onwatch-device.js'
import {ownerEmailFor,ensurePrivateSchema} from '../../_shared/private-access.js'

// Use the original controllers and database keys. Never copy a live roster into another site.
export async function operator(ctx){
 const owner=ownerEmailFor(ctx)
 if(!owner)return false
 const db=watchDb(ctx.env)
 const account=await profileSession(ctx.request,db)
 if(!account)return false
 const m=await resolveDevice(ctx.request,ctx.env)
 if(!m||!['Block 23','CityScape'].includes(m.site)||!JSON.parse(m.rights).includes('schedule'))return false
 const verified=await db.prepare(`SELECT 1 FROM ow_accounts a JOIN ow_links l ON l.account=a.id
 JOIN ow_owner_links o ON o.member=l.member WHERE a.id=? AND a.login=? AND o.email=? AND l.member=? AND l.site=?`)
 .bind(account,'owner:'+owner,owner,m.id,m.site).first()
 if(!verified)return false
 ctx.data.schedulerUser=owner
 ctx.data.privateUser={email:owner}
 return true
}
const deny=()=>new Response('Scheduler access required',{status:403,headers:{'Cache-Control':'no-store'}})
export async function onRequest(ctx){
 const {request,env}=ctx,url=new URL(request.url)
 const path=url.pathname.slice('/onwatch/scheduler/'.length)
 const officer=path.startsWith('officers/')
 const asset=officer?path.slice(9):path
 if(!officer&&!await operator(ctx)){
   if(!path&&request.method==='GET')return Response.redirect(new URL('/onwatch/sites/',url),302)
   return deny()
 }
 if(!officer&&path.startsWith('api/')){
   const key=path.slice(4)
   if(!Object.hasOwn(endpoints,key))return new Response(null,{status:404})
   const handler=endpoints[key]['onRequest'+request.method[0]+request.method.slice(1).toLowerCase()]||endpoints[key].onRequest
   if(!handler)return new Response(null,{status:405})
   await ensurePrivateSchema(env.SCHEDULER_DB)
   return handler(ctx)
 }
 if(!['GET','HEAD'].includes(request.method)||asset&&!/^(?:assets\/[\w-]+\.png|[\w-]+\.(?:js|css))$/.test(asset))return new Response(null,{status:404})
 url.pathname=(officer?'/officer-schedule/':'/tools/th-operations-scheduler/')+asset
 const src=await env.ASSETS.fetch(new Request(url,{method:request.method}))
 if(!src.ok)return src
 const headers=new Headers(src.headers)
 headers.set('Cache-Control','private, no-store')
 headers.set('X-Frame-Options','DENY')
 if(request.method==='HEAD'||asset.endsWith('.png')||asset.endsWith('.css'))return new Response(src.body,{headers})
 for(const k of ['Content-Length','Content-Encoding','ETag'])headers.delete(k)
 let body=(await src.text()).replaceAll('/tools/th-operations-scheduler/api/','/onwatch/scheduler/api/')
 if(asset==='officer-requests.js')body=body.replace('/officer-schedule/','/onwatch/scheduler/officers/')
 if(!asset){
   const back='<a href="/onwatch/" style="color:inherit;text-decoration:none;font-weight:700">‹ OnWatch</a>'
   body=body.replace('<span>TH Operations Scheduler</span>',back+'<span>Operations Scheduler</span><a style="color:inherit" href="officers/">Officer schedule ↗</a>')
     .replace('<header class="hero">',back+'<header class="hero">').replace('../assets/th-logo-mark.png','/onwatch/logo.png')
     .replace('</head>','<style>#aiControl,#aiControlPanel,#downloadJson,#copyBlock23Png,#copyCityscapePng{display:none!important}</style></head>')
 }
 return new Response(body,{headers})
}
