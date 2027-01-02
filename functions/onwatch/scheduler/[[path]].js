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
import {hash,reply} from '../../_shared/onwatch.js'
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
const nativeCookie='__Secure-ow-scheduler'
const nativeSessionSeconds=12*60*60

async function openNativeScheduler({request,env},url){
 if(request.method!=='POST'||request.headers.has('Origin')||url.origin!=='https://onwatchops.com')return deny()
 const bearer=request.headers.get('Authorization')?.match(/^Bearer (owm_[a-zA-Z0-9_-]{24,252})$/)?.[1]
 const owner=ownerEmailFor({env})
 if(!owner||!bearer)return deny()

 const db=watchDb(env),now=Date.now(),digest=await hash(bearer)
 if(!await nativeMember(db,digest,owner,now))return deny()
 const token=crypto.randomUUID()+crypto.randomUUID()
 await db.batch([
   db.prepare('CREATE TABLE IF NOT EXISTS ow_scheduler_native(token TEXT PRIMARY KEY, mobile TEXT NOT NULL, expires INTEGER NOT NULL)'),
   db.prepare('DELETE FROM ow_scheduler_native WHERE expires<=?').bind(now),
   db.prepare('INSERT INTO ow_scheduler_native VALUES(?,?,?)').bind(await hash(token),digest,now+nativeSessionSeconds*1000)
 ])
 const response=reply({ok:true})
 response.headers.set('Set-Cookie',nativeCookie+'='+token+'; Path=/onwatch/scheduler/; Max-Age='+nativeSessionSeconds+'; Secure; HttpOnly; SameSite=Strict')
 return response
}

async function nativeMember(db,mobile,owner,now){
 const m=await db.prepare(`SELECT m.id,m.site,m.name,m.rights,a.id AS account
   FROM ow_mobile t JOIN ow_members m ON m.id=t.member
   JOIN ow_links l ON l.member=m.id AND l.site=m.site
   JOIN ow_accounts a ON a.id=l.account
   JOIN ow_owner_links o ON o.member=m.id
   WHERE t.token=? AND t.expires>? AND m.enabled=1 AND a.login=? AND o.email=?
   AND m.site IN ('Block 23','CityScape')`)
   .bind(mobile,now,'owner:'+owner,owner).first()
 return m&&JSON.parse(m.rights).includes('schedule')?m:null
}

async function resolveNativeScheduler(ctx,url){
 const {request,env}=ctx
 const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Secure-ow-scheduler=([a-f0-9-]{72})(?:;|$)/)?.[1]
 const origin=request.headers.get('Origin')
 if(!token||url.origin!=='https://onwatchops.com'||(origin&&origin!==url.origin)||
    (!['GET','HEAD'].includes(request.method)&&origin!==url.origin))return null
 const owner=ownerEmailFor(ctx)
 if(!owner)return null
 const db=watchDb(env),now=Date.now()
 const session=await db.prepare('SELECT mobile FROM ow_scheduler_native WHERE token=? AND expires>?')
   .bind(await hash(token),now).first()
 if(!session)return null
 const m=await nativeMember(db,session.mobile,owner,now)
 if(!m)return null
 ctx.data.schedulerUser=owner
 ctx.data.privateUser={email:owner}
 return m
}
const deny=()=>new Response('Scheduler access required',{status:403,headers:{'Cache-Control':'no-store'}})
export async function onRequest(ctx){
 const {request,env}=ctx,url=new URL(request.url)
 const path=url.pathname.slice('/onwatch/scheduler/'.length)
 if(path==='native-session')return openNativeScheduler(ctx,url)
 const native=await resolveNativeScheduler(ctx,url)
 if(path==='identity'&&request.method==='GET'){
   const m=native||await resolveDevice(request,env)
   const headers={'Cache-Control':'private, no-store'}
   if(!m)return Response.json({},{headers})
   const db=watchDb(env),account=native?.account??await profileSession(request,db)
   const row=await db.prepare(`SELECT COALESCE(p.body,r.body) AS body FROM ow_members m
     LEFT JOIN ow_links l ON l.member=m.id AND l.account=?
     LEFT JOIN ow_account_profiles p ON p.account=l.account
     LEFT JOIN ow_records r ON r.site=m.site AND r.kind='profile' AND r.id=m.id
     WHERE m.id=? AND m.enabled=1`).bind(account,m.id).first()
   const profile=JSON.parse(row?.body||'{}')
   return Response.json({name:profile.name||m.name,site:m.site,photo:profile.photo||'',manage:!!native||await operator(ctx)},{headers})
 }
 const officer=path.startsWith('officers/')
 const asset=officer?path.slice(9):path
 if(!officer&&!native&&!await operator(ctx)){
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
 const embedded=!asset&&url.searchParams.get('workspace')==='1'
 headers.set('X-Frame-Options',embedded?'SAMEORIGIN':'DENY')
 if(embedded){
   const csp=headers.get('Content-Security-Policy')||''
   headers.set('Content-Security-Policy',csp.replace(/frame-ancestors[^;]*;?/gi,'')+"; frame-ancestors 'self'")
 }
 if(request.method==='HEAD'||asset.endsWith('.png')||asset.endsWith('.css'))return new Response(src.body,{headers})
 for(const k of ['Content-Length','Content-Encoding','ETag'])headers.delete(k)
 let body=(await src.text()).replaceAll('/tools/th-operations-scheduler/api/','/onwatch/scheduler/api/')
 if(asset==='officer-requests.js')body=body.replace('/officer-schedule/','/onwatch/scheduler/officers/')
 if(!asset){
   if(officer)body=body.replace('Officer Schedule | TH Operations','Schedule · OnWatch').replace('</head>','<link rel="stylesheet" href="/onwatch/officer-view.css?v=2"><script defer src="/onwatch/officer-view.js"></script></head>')
   body=body.replace('../assets/th-logo-mark.png','/onwatch/logo.png')
     .replace('alt="Tyrese Hawthorne"','alt="OnWatch"')
     .replace('vs.hours&&a.name)',"vs.hours&&(a.name||a.status==='open'))")
     .replace("if(a.status==='open')return `<span", "if(a.status==='open')return `${hr}<span")
     .replace('</head>','<link rel="stylesheet" href="/onwatch/roster-shell.css"><script src="/onwatch/schedule-zoom.js"></script><script src="/onwatch/roster-shell.js?v=3"></script></head>')
     .replace('</head>','<style>#aiControl,#aiControlPanel,#downloadJson,#copyBlock23Png,#copyCityscapePng{display:none!important}</style></head>')
 }
 if(embedded)body=body.replace('</head>',`<style>
 html:root,html:root body{--ow-head:0px!important;--ow-foot:0px!important;--ow-gap:0px!important}
 #owTop,#owBottom{display:none!important}
 </style></head>`)
 return new Response(body,{headers})
}
