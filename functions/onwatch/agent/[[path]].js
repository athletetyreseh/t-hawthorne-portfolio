import {workspace,reply} from '../../_shared/onwatch.js'

// Operations are forwarded to the same validators, permission gates and atomic D1 batch as the apps.
const fields={
  masterSchedule:'previous:masterSchedule.revision or empty, plan:full {job,label,anchor:YYYY-MM-DD,cycle:7|14|28,people:[{id,name,member?:rosterMembers.id}],shifts:[{id,label,start:HH:mm,end:HH:mm}],cells:{"shiftId/0..6 or shiftId/YYYY-MM-DD":personId or empty}}. Day 0 starts on anchor weekday. Dated assignments override master.',
  sync:'reports? [{id:uuid,site,form:0..10 or 12,template,state:"New",schema? for custom forms,...fields}], activity? [{id:uuid,time:epochMs,kind:hours|scans,text}]',
  clock:'id:uuid in:boolean previous:lastClock.id or empty string. Confirm the user requested this personal punch.',
  shortcuts:'pins: up to 3 unique names from Equipment, Certifications, Training, Restricted persons, Post orders, Profile, Reports. previous:shortcuts.revision',
  visitorIn:'id:uuid name',visitorOut:'id:uuid',
  inventory:'type:0 keys|1 radios|2 manual cards|3 cameras, label, holder (empty for add or return), previous:revision or empty string',
  profile:'name email phone photo?:JPEG-data-url previous:revision-or-empty',
  restriction:'id:uuid name notes photo?:JPEG-data-url previous:revision-or-empty',
  removeRestriction:'id:uuid previous:revision',
  invite:'name role (returns a one-time personal key)',access:'id role rights:string[] enabled:boolean',
  routing:'routing:{Routine,Important,Urgent} each a comma-separated email string',
  review:'id previous:old-state state:New|Verification|Job pending|Approved|Archived',
  priority:'id previous:old-priority priority:Routine|Important|Urgent',
  credential:'person:member-id kind:CPR|Guard Card expiry:YYYY-MM-DD-or-empty previous:old-expiry-or-empty',
  postNote:'id:uuid text bold?:JSON-string-of-offset-pairs author?:reply-author excerpt?:reply-preview',
  removeNote:'id',likeNote:'id liked:boolean',likeNotice:'id liked:boolean',
  advance:'id kind:notices|orders|requests decision:Approved|Declined for requests',
  save:'kind item (include full record, updates replace editable fields)',
  trainingStart:'id:uuid trainee:directory-name trainer:directory-name start:YYYY-MM-DD'
}
const manifest={
  version:1,compatibility:'Optional api/ prefix, baseRevision alias and dryRun:true on execute match the scheduler agent. Use one command per request.',base:'/onwatch/agent/',auth:'Authorization: Bearer <personal OnWatch key>. Same site and permissions as interactive user. Never include keys in URLs.',
  endpoints:{'GET capabilities':'This contract','GET context':'Current authorized workspace and revision',
    'GET query?path=tools.equipment&q=radio':'Select dot path and optionally filter array rows by text',
    'POST preview':'Validate without writing','POST execute':'Commit one command atomically. Returns updated workspace except invite. Read context again before the next command.'},
  example:{expectedRevision:12,command:{op:'inventory',type:1,label:'Radio 02',holder:'',previous:''}},
  errors:{400:'Check command fields',403:'Invalid key or permission denied',409:'Conflict. Read context and re-plan. Never retry blindly.',413:'Payload too large'},
  roles:['Guard','Supervisor','Site manager'],rights:['analytics','reports','review','patrol','schedule','operations'],
  commands:fields,
  saveKinds:{forms:'id fields:[{label,required:boolean,type}] archived?',routes:'new id version points:[{name,tag}]',checkpoints:'id name tag',
    shifts:'id starting YYYY-MM-DD, assigned:directory-name, details:HH:mm–HH:mm',requests:'new id assigned details',
    notices:'id name details',orders:'id name details',exceptions:'id name assigned details state',vehicles:'id name details',contacts:'id name details',locations:'id name details',rules:'id name details',skills:'id name assigned details'},
  linked:{publishedSchedule:'context.masterSchedule',
    visitorCards:'/badges/catalog.json and /badges/api/status. Same-origin POST /badges/api/badge/{slug} multipart first_name,last_name,phone,id_collateral=yes,photo? or POST /badges/api/badge/{slug}/return after physical confirmation. Owner history requires separate sign-in.'},
  limits:'Training initials and final attestations require participants in the app. Private device drafts and hardware are outside the shared workspace.'
}
export function onRequest({request,env}){
  const url=new URL(request.url)
  if(request.method==='GET' && /^\/onwatch\/agent\/?$/.test(url.pathname)&&request.headers.get('Accept')?.includes('text/html'))return Response.redirect(new URL('/onwatch/lifeops/agent/',url),302)
  return agentRequest({request,env})
}
export async function agentRequest({request,env},linkedDigest){
  const url=new URL(request.url)
  const path=url.pathname.replace(/^\/onwatch\/agent\/?/,'').replace(/^api\//,'').replace(/\/$/,'')
  const read=request.method==='GET'
  if(read && (!path||path==='capabilities'))return reply(manifest)
  if(!(read?['context','query'].includes(path):request.method==='POST'&&['preview','execute'].includes(path)))return reply({error:'Unknown endpoint'},404)
  const origin=request.headers.get('Origin')
  const key=linkedDigest||request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1]
  if(!key||(origin&&origin!==url.origin))return reply({error:manifest.errors[403]},403)
  try{
    const db=env.SCHEDULER_DB
    if(read){
      const state=await workspace(db,key,{},{linkedDigest})
      if(path==='context')return reply(state)
      let value=state
      for(const part of (url.searchParams.get('path')||'').split('.')){
        if(!value||typeof value!=='object'||!Object.hasOwn(value,part))return reply({error:'Unknown field'},400)
        value=value[part]
      }
      const text=url.searchParams.get('q')?.toLowerCase()
      if(text&&Array.isArray(value))value=value.filter(row=>JSON.stringify(row).toLowerCase().includes(text))
      return reply({revision:state.revision,value})
    }
    if(Number(request.headers.get('Content-Length'))>4000000)return reply({error:manifest.errors[413]},413)
    const raw=await request.text()
    if(raw.length>4000000)return reply({error:manifest.errors[413]},413)
    const payload=JSON.parse(raw)
    const {expectedRevision=payload.baseRevision,command,dryRun=false}=payload
    if(typeof dryRun!=='boolean'||Object.keys(payload).some(k=>!['command','expectedRevision','baseRevision','dryRun'].includes(k))||
       (payload.baseRevision!==undefined&&payload.baseRevision!==expectedRevision))return reply({error:manifest.errors[400]},400)
    if(!Number.isSafeInteger(expectedRevision)||typeof command?.op!=='string'||!Object.hasOwn(fields,command.op)||
      (command.op==='sync' && (command.since!==undefined || !(command.activity?.length||command.reports?.length))))return reply({error:manifest.errors[400]},400)
    return reply(await workspace(db,key,command,{linkedDigest,agent:true,preview:dryRun||path==='preview',expected:expectedRevision}))
  }catch(error){
    const status=error.status||((error instanceof TypeError||error instanceof SyntaxError)?400:503)
    return reply({error:manifest.errors[status]||'Workspace unavailable'},status)
  }
}
