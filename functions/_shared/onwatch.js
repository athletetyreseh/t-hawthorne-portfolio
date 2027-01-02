import {roster} from './master.js'
import {importHistory} from './tracktik.js'
import {incidentCatalog} from './incident-catalog.js'
import {patrols,savePatrol} from './patrols.js'
import { topics, trainingChange } from './training.js'
export const noticeCategories=['Announcement','Be on the lookout','Procedure change','General message','Weather alert','Emergency']
const grants = ['analytics','reports','review','patrol','schedule','operations']
const roles = ['Guard','Supervisor','Site manager']
const priorities = ['Routine','Important','Urgent']
const permissions = {
  forms:'operations', requests:'schedule', shifts:'schedule', routes:'patrol', checkpoints:'patrol',
  notices:'operations', orders:'operations', exceptions:'operations', vehicles:'operations',
  contacts:'operations', locations:'operations', rules:'operations', skills:'schedule'
}
const shared = new Set(['equipmentCategory','equipment','equipmentHistory','visitors','restricted','forms','routes','checkpoints','notices','orders','vehicles','contacts','locations'])
const schema = [
  'CREATE TABLE IF NOT EXISTS ow_properties (company TEXT, site TEXT, body TEXT NOT NULL, PRIMARY KEY(company,site))',
  'CREATE TABLE IF NOT EXISTS ow_report_brand (company TEXT PRIMARY KEY, logo TEXT, enabled INTEGER)',
  'CREATE TABLE IF NOT EXISTS ow_report_site (site TEXT PRIMARY KEY, address TEXT)',
  'CREATE TABLE IF NOT EXISTS ow_links (account TEXT, site TEXT, member TEXT UNIQUE, PRIMARY KEY(account,site))',
  'CREATE TABLE IF NOT EXISTS ow_account_profiles (account TEXT PRIMARY KEY, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS ow_codes (site TEXT PRIMARY KEY, code TEXT UNIQUE)',

  'CREATE TABLE IF NOT EXISTS ow_owner_links (member TEXT PRIMARY KEY, email TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS ow_members (id TEXT PRIMARY KEY, site TEXT NOT NULL, name TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, role TEXT NOT NULL, rights TEXT NOT NULL, enabled INTEGER NOT NULL, UNIQUE(site,name))',
  'CREATE TABLE IF NOT EXISTS ow_records (site TEXT, kind TEXT, id TEXT, owner TEXT, stamp INTEGER, body TEXT, PRIMARY KEY(site,kind,id))',
  'CREATE TABLE IF NOT EXISTS ow_versions (site TEXT PRIMARY KEY, version INTEGER NOT NULL CHECK(version>=0))',
  'CREATE TABLE IF NOT EXISTS ow_audit (site TEXT, actor TEXT, stamp INTEGER, action TEXT, target TEXT)'
]
const fail = status => { throw Object.assign(new Error('Workspace request failed'),{status}) }
const need = allowed => {if(!allowed) fail(403)}
const check = ok => {if(!ok) fail(400)}
const valid = (x,max=250) => typeof x==='string' && x.trim().length>0 && x.length<=max
const uuid = id => typeof id==='string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
const encode = JSON.stringify
export const hash = async token => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),n=>n.toString(16).padStart(2,'0')).join('')
const secret = () => crypto.randomUUID()+crypto.randomUUID()
export const setup = db => db.batch(schema.map(sql=>db.prepare(sql)))
export function reply(body,status=200){
  return Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'}})
}
export async function bootstrap(db,site,name,owner){
  check(valid(site,120)&&site===site.trim()&&!/[\x00-\x1f]/.test(site)&&valid(name,60))
  await setup(db)
  const key=secret(),id=crypto.randomUUID()
  const result=await db.batch([
    db.prepare('INSERT INTO ow_versions VALUES (?,0) ON CONFLICT DO NOTHING').bind(site),
    db.prepare('INSERT INTO ow_members SELECT ?,?,?,?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM ow_members WHERE site=?)').bind(id,site,name.trim(),await hash(key),'Site manager',encode(grants),site),
    ...(owner?[db.prepare('INSERT INTO ow_owner_links SELECT id,? FROM ow_members WHERE id=?').bind(owner,id)]:[])
  ])
  if(!result[1].meta.changes)fail(409)
  return {key}
}
function shiftSpan(x){
  if(!x.details)return null
  const day=Date.parse(x.id.slice(0,10)+'T00:00:00Z')
  const times=x.details.split(/[-–]/).map(t=>{
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(t.trim()))
    const [h,m]=t.trim().split(':').map(Number)
    return day+(h*60+m)*60000
  })
  check(Number.isFinite(day)&&times.length===2&&times[0]!==times[1])
  if(times[1]<times[0])times[1]+=86400000
  return times
}
const ratingTargets={scans:100,reports:10,days:10}
function activityScore(counts){
  const completion=Object.entries(ratingTargets).map(([key,target])=>Math.min(1,counts[key]/target))
  return Number((5*completion.reduce((sum,value)=>sum+value,0)/completion.length).toFixed(2))
}
export async function workspace(db,token,q,control={}){
  need(valid(token,256)&&token.length>=24)
  check(q&&typeof q==='object'&&!Array.isArray(q))
  const digest=control.linkedDigest || control.deviceDigest || await hash(token)
  const sql=(query,...args)=>db.prepare(query).bind(...args)
  let member
  try{member=await sql('SELECT m.id,m.site,v.version FROM ow_members m JOIN ow_versions v ON v.site=m.site WHERE m.digest=? AND m.enabled=1',digest).first()}
  catch(err){
    if(!String(err).includes('no such table'))throw err
    await setup(db);fail(403)
  }
  need(member)
  if(q.expectedMember&&q.expectedMember!==member.id)fail(409)
  if(q.op==='joinCode'||q.op==='decideJoin')await setup(db)
  if(q.op==='leaderboard'){
    need(q.expectedMember===member.id)
    const [page]=await db.batch([sql(`WITH totals AS (
      SELECT owner,
        SUM(kind='activity' AND json_extract(body,'$[3]')='scans') AS scans,
        SUM(kind='report' AND COALESCE(json_extract(body,'$.state'),'')<>'Archived') AS reports,
        COUNT(DISTINCT CASE WHEN kind='activity' AND json_extract(body,'$[3]')='hours'
          AND json_extract(body,'$[4]') LIKE 'Clocked in%'
          THEN date(json_extract(body,'$[1]')/1000.0,'unixepoch','-7 hours') END) AS days
      FROM ow_records WHERE site=? AND kind IN ('activity','report') GROUP BY owner
    )
    SELECT m.id, m.role, COALESCE(NULLIF(TRIM(json_extract(p.body,'$.name')),''),
      NULLIF(TRIM(json_extract(local.body,'$.name')),''),m.name) AS name,
      COALESCE(t.scans,0) AS scans, COALESCE(t.reports,0) AS reports, COALESCE(t.days,0) AS days
      FROM ow_members m LEFT JOIN totals t ON t.owner=m.id
      LEFT JOIN ow_links l ON l.member=m.id
      LEFT JOIN ow_account_profiles p ON p.account=l.account
      LEFT JOIN ow_records local ON local.site=m.site AND local.kind='profile' AND local.id=m.id
      WHERE m.site=? AND m.enabled=1`,member.site,member.site)])
    const employees=page.results.map(person=>({...person,score:activityScore(person)}))
    employees.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
    let rank=0
    employees.forEach((person,index)=>{
      if(index===0||employees[index-1].score!==person.score)rank=index+1
      person.rank=rank
    })
    return {site:member.site,targets:ratingTargets,employees}
  }
  if(q.op==='chat'){
    need(q.expectedMember===member.id)
    const linked=await sql("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ow_company_sites'").first()
    const [contacts]=await db.batch([sql(`SELECT m.id,m.name,m.site FROM ow_members m
      WHERE m.enabled=1 AND m.id<>? AND (m.site=? ${linked?`OR m.site IN
      (SELECT other.site FROM ow_company_sites home JOIN ow_company_sites other ON home.company=other.company WHERE home.site=?)`:''})
      ORDER BY m.name`,member.id,member.site,...(linked?[member.site]:[]))])
    if(q.preview==='yes'){
      if(!contacts.results.length||!await sql("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ow_chat'").first())return {}
      const peers=new Map(contacts.results.map(person=>[JSON.stringify([member.id,person.id].sort()),person.name]))
      const last=await sql('SELECT thread,sender,message FROM ow_chat WHERE thread IN (SELECT value FROM json_each(?)) ORDER BY rowid DESC LIMIT 1',JSON.stringify([...peers.keys()])).first()
      return last?{name:last.sender===member.id?'You':peers.get(last.thread),message:last.message.slice(0,240)}:{}
    }
    if(!q.peer)return {people:contacts.results}
    need(contacts.results.some(p=>p.id===q.peer))
    const thread=JSON.stringify([member.id,q.peer].sort())
    await db.batch([sql('CREATE TABLE IF NOT EXISTS ow_chat(thread TEXT, sender TEXT, id TEXT, stamp INTEGER, message TEXT, PRIMARY KEY(thread,sender,id))')])
    if(q.message!==undefined){
      check(uuid(q.id)&&typeof q.message==='string'&&q.message.trim().length>0&&q.message.length<=2000)
      await db.batch([sql('INSERT OR IGNORE INTO ow_chat VALUES(?,?,?,?,?)',thread,member.id,q.id,Date.now(),q.message.trim())])
    }
    const [page]=await db.batch([sql('SELECT sender,stamp,message,rowid AS seq FROM ow_chat WHERE thread=? AND rowid<? ORDER BY rowid DESC LIMIT 100',thread,Number.isSafeInteger(q.before)?q.before:Number.MAX_SAFE_INTEGER)])
    return {messages:page.results.reverse()}
  }
  if(q.op==='equipmentPhoto'){
    check(uuid(q.id))
    const row=await sql("SELECT body FROM ow_records WHERE site=? AND kind='equipmentPhoto' AND id=?",member.site,q.id).first()
    need(row)
    return JSON.parse(row.body)
  }
  if(q.op==='searchHistory'){
    check(valid(q.query,120)&&Number.isSafeInteger(q.offset)&&q.offset>=0)
    const terms=q.query.toLowerCase().trim().split(/\s+/).slice(0,10)
    // Only shared board and register fields are eligible for historical lookup.
    const fields={
      activity:['$[2]','$[4]'], passdowns:['$.owner','$.text'],
      visitors:['$.name',"$.company","$.card","$.contact","$.area","$.phone","$.expected","$.until","$.approver","$.chg","$.jira","$.grid","$.by"], equipmentHistory:['$.label','$.event']
    }
    check(Object.hasOwn(fields,q.kind))
    const projection=fields[q.kind].map(path=>"coalesce(json_extract(body,'"+path+"'),'')")
    const condition=terms.map(()=>"instr(lower("+projection.join("||' '||")+"),?)>0").join(' AND ')
    const [page]=await db.batch([sql('SELECT id,stamp,'+projection[0]+' AS title,'+projection[1]+' AS detail FROM ow_records WHERE site=? AND kind=? AND '+condition+' ORDER BY stamp DESC,id LIMIT 21 OFFSET ?',member.site,q.kind,...terms,q.offset)])
    return {hits:page.results.slice(0,20),more:page.results.length>20}
  }
  if(q.op==='sync'&&q.since===member.version&&!q.activity?.length&&!q.reports?.length)return {unchanged:true,revision:member.version}
  const {site}=member
  const readSite=()=>db.batch([
    sql('SELECT version FROM ow_versions WHERE site=?',site),
    sql('SELECT id,name,role,rights,enabled,digest=? AS self FROM ow_members WHERE site=?',digest,site),
    q.op==='tracktikHistory' ? sql(`SELECT kind,id,owner,stamp,body FROM ow_records WHERE site=? AND
      (kind IN ('incidentCatalog','reportSeverity') OR (kind='report' AND id IN
      (SELECT '74726163-6b74-496b-8000-'||printf('%012d',json_extract(value,'$.number')) FROM json_each(?))))`,
      site,encode(Array.isArray(q.rows)?q.rows.map(r=>({number:r.number})):[])):
      sql("SELECT kind,id,owner,stamp,body FROM ow_records WHERE site=? AND kind!='equipmentPhoto' ORDER BY stamp,rowid",site),
    sql('SELECT l.account,p.body FROM ow_links l LEFT JOIN ow_account_profiles p ON p.account=l.account WHERE l.member=?',member.id)
  ])
  const [version,members,rows,linked]=await readSite().catch(async error=>{
    if(!String(error).includes('no such table'))throw error
    await setup(db)
    return readSite()
  })
  const rev=version.results[0].version
  if(control.expected!==undefined && control.expected!==rev)fail(409)
  const staff=members.results.map(x=>({...x,rights:JSON.parse(x.rights),enabled:!!x.enabled}))
  const user=staff.find(x=>x.self&&x.enabled)
  need(user)
  const {id:uid,name,role,rights}=user,manager=role==='Site manager'
  if(control.linkedDigest)need(!manager)
  const can=r=>rights.includes(r)
  const mailPilot=!!control.mailOwner&&['Block 23','CityScape'].includes(site)&&!!await sql(
    "SELECT 1 FROM ow_owner_links o JOIN ow_members m ON m.id=o.member WHERE m.site=? AND o.email=? AND m.enabled=1 AND m.role='Site manager'",
    site,control.mailOwner).first()
  function noticeCurrent(b){
    return (!b.status||b.status==='Actual')&&!(b.publish>Date.now())&&(!b.expires||b.expires>Date.now())
  }
  function noticeVisible({owner,body:b}){
    return manager||owner===uid||b.status!=='Draft'&&!(b.publish>Date.now())&&(!b.audience?.length||b.audience.includes(uid))
  }
  const op=q.op||'sync'
  const records=new Map()
  const key=(kind,id)=>encode([kind,id])
  for(const row of rows.results)records.set(key(row.kind,row.id),{...row,body:JSON.parse(row.body)})
  const get=(kind,id)=>records.get(key(kind,id))
  const membership=linked.results[0]
  const link=membership&&(control.profileAccount===true||control.profileAccount===membership.account)?membership:null
  let personalProfile=link?.body?JSON.parse(link.body):get('profile',uid)?.body||{}
  if(link&&!link.body){
    // Recover existing site profiles for this account without modifying the source records.
    const [legacy]=await db.batch([sql(`SELECT m.name,r.body FROM ow_links l
      JOIN ow_members m ON m.id=l.member AND m.site=l.site AND m.enabled=1
      LEFT JOIN ow_records r ON r.site=l.site AND r.kind='profile' AND r.id=l.member
      WHERE l.account=?
      ORDER BY COALESCE((SELECT MAX(a.stamp) FROM ow_audit a WHERE a.site=l.site AND
        ((a.action='profile' AND a.actor=l.member) OR (a.action='staffProfile' AND a.target=l.member))),r.stamp,0) DESC,l.rowid`,link.account)])
    const profiles=legacy.results.filter(row=>row.body).map(row=>JSON.parse(row.body))
    personalProfile={}
    for(const field of ['name','phone','email','photo','position']){
      const value=profiles.find(profile=>profile[field])?.[field]
      if(value)personalProfile[field]=value
    }
    personalProfile.name??=legacy.results[0]?.name||name
    if(profiles[0]?.revision)personalProfile.revision=profiles[0].revision
  }
  const writes=[],accepted=[]
  const put=(kind,id,body)=>{
    const old=get(kind,id),owner=old?.owner||uid,stamp=old?.stamp||Date.now()
    check(valid(id,512)&&encode(body).length<450000)
    writes.push(sql('INSERT OR REPLACE INTO ow_records VALUES(?,?,?,?,?,?)',site,kind,id,owner,stamp,encode(body)))
    records.set(key(kind,id),{kind,id,owner,stamp,body})
  }
  const displayName=personalProfile.name||name
  const manageInventory=manager||role==='Supervisor'
  function remove(kind,id){
    writes.push(sql('DELETE FROM ow_records WHERE site=? AND kind=? AND id=?',site,kind,id))
    records.delete(key(kind,id))
  }
  function visitorCard(item,visit){
    const stamp=Date.now(),revision=crypto.randomUUID()
    const changed={...item,holder:visit?.name||'',visitorId:visit?.id||'',revision,stamp,by:displayName}
    put('equipment',item.id,changed)
    const {id,label,type,number,holder,by}=changed
    put('equipmentHistory',revision,{id,label,type,number,holder,by,stamp,revision,event:visit?'Issued to '+visit.name:'Visitor card returned'})
  }
  const categories=()=>{
    const overrides=get('incidentCatalog','site')?.body||{}
    const levels=get('reportSeverity','site')?.body||{}
    return incidentCatalog.map(base=>({...base,level:levels[base.name+' · '+base.code]||base.level,...overrides[base.id]}))
  }
  let issued
  const id=q.id
  let imported
  if(op==='masterSchedule'){
    need(can('schedule'))
    if(q.previous!==(get('masterSchedule','site')?.body.revision||''))fail(409)
    put('masterSchedule','site',roster(q.plan,staff,check))
  }else if(op==='tracktikHistory'){
    need(manager&&q.site===site&&q.expectedMember===uid)
    imported=await importHistory({rows:q.rows,site,uid,manager,check,need,get,put,sql,writes,categories})
  }else if(op==='sync'){
    const activity=q.activity||[],reports=q.reports||[]
    check(Array.isArray(activity)&&Array.isArray(reports)&&activity.length+reports.length<=80)
    for(const event of activity){
      check(uuid(event.id)&&['hours','scans'].includes(event.kind)&&valid(event.text,250)&&Number.isSafeInteger(event.time))
      const actor=typeof personalProfile.name==='string'&&personalProfile.name.trim()||name
      const text=event.kind==='scans'&&actor!==name?event.text.replace(/^\[Officer\] [^·]+ · /,''):event.text
      if(!get('activity',event.id))put('activity',event.id,[event.id,event.time,actor,event.kind,text])
    }
    for(const report of reports){
      need(report.site===site)
      const form=Number(report.form)
      check(uuid(report.id)&&report.state==='New'&&Number.isInteger(form)&&form>=0&&form<=12&&form!==11&&valid(report.template))
      if(form===12)check(Array.isArray(report.schema)&&encode(get('forms',report.template)?.body.fields)===encode(report.schema))
      check(!encode(report).includes('content://'))
      if(report.evidence!==undefined){
        check(Array.isArray(report.evidence))
        const ids=new Set()
        report.evidence=report.evidence.map(({id,name,field})=>{
          check(uuid(id)&&!ids.has(id)&&valid(field,250)&&report[field]==='ow-file/'+id)
          ids.add(id)
          check(valid(name,160)&&!/[\/\\\x00-\x1f]/.test(name))
          return {id,name,field}
        })
      }
      const previous=get('report',report.id)
      if(previous)need(previous.owner===uid)
      else{
        const priority=manager?(report.priority||'Routine'):'Routine'
        check(priorities.includes(priority))
        const category=report['Incident type']
        const configured=get('reportSeverity','site')?.body
        const matched=categories().find(row=>row.name+' · '+row.code===category)
        const severity=matched?.level??(Object.hasOwn(configured||{},category)?configured[category]:5)
        const recipients=get('routing','site')?.body[matched?.level===5?'Urgent':priority]
        if(recipients||mailPilot)put('reportMail',report.id,{report:report.id,pilot:mailPilot,level:matched?.level===5?'Level 5':priority,recipients:mailPilot?'':recipients,stamp:Date.now(),state:'Pending'})
        put('report',report.id,{...report,priority,site,owner:name,filedPosition:get('profile',uid)?.body.position||role,authorId:uid,...(category?{severity}:{})})
        put('activity','report/'+report.id,[report.id,Date.now(),name,'reports','Report submitted'])
      }
      accepted.push(report.id)
    }
  }else if(['trainingStart','trainingInitial','trainingUndo','trainingSubmit'].includes(op)){
    check(uuid(id))
    put('training',id,trainingChange({q,staff,user,manager,old:get('training',id)?.body,check,need,fail}))
  }else if(op==='clock'){
    check(typeof q.in==='boolean'&&uuid(id))
    const previous=Array.from(records.values()).reverse().filter(x=>x.kind==='activity'&&x.owner===uid&&x.body[3]==='hours'&&/^Clocked (in|out) · ([01]\d|2[0-3]):[0-5]\d$/.test(x.body[4])&&x.body[1]<Date.now()+300000).sort((a,b)=>b.body[1]-a.body[1])[0]
    if(get('activity',id)||(previous?.id||'')!==q.previous||Boolean(previous?.body[4].startsWith('Clocked in'))===q.in)fail(409)
    const now=Date.now(),stamp=q.at===undefined?now:q.at
    check(Number.isSafeInteger(stamp)&&stamp<=now&&stamp>=now-86400000)
    if(previous&&previous.body[1]>stamp)fail(409)
    const time=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Phoenix',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(stamp)
    const plan=get('masterSchedule','site')?.body
    const actor=personalProfile.name||name
    let published
    if(!plan&&control.published&&['CityScape','Block 23'].includes(site)&&await sql('SELECT 1 FROM ow_owner_links o JOIN ow_members m ON m.id=o.member WHERE m.site=? AND m.enabled=1',site).first()){
      try{published=(await control.published()).schedule}catch{}
    }
    const boundaries=[]
    for(const delta of [-1,0,1]){
      const day=new Date(stamp-7*3600000+delta*86400000).toISOString().slice(0,10)
      function add({start,end}){
        const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(-2))
        if(![start,end].every(t=>/^[0-2][0-9]:?[0-5][0-9]$/.test(t)))return
        const a=minutes(start),b=minutes(end)
        boundaries.push(Date.parse(day+'T00:00:00-07:00')+(q.in?a:b+(b<=a?1440:0))*60000)
      }
      if(plan){
        const index=((Date.parse(day)-Date.parse(plan.anchor))/86400000%7+7)%7
        for(const shift of plan.shifts){
          const prefix=shift.id+'/',assigned=plan.cells[prefix+day]??plan.cells[prefix+index]
          if(plan.people.some(p=>p.id===assigned&&p.member===uid))add(shift)
        }
      }
      for(const row of published?.rows||[]){
        const entry=row.assignments?.[day]
        if(row.site.toLowerCase()===site.toLowerCase()&&entry?.name&&[actor,name].some(n=>n.toLowerCase()===entry.name.toLowerCase()))add(entry)
      }
    }
    const outside=!boundaries.some(t=>Math.abs(stamp-t)<=15*60000)
    if(q.at!==undefined||outside)put('clockReview',id,{actor,stamp,recorded:now,in:q.in,reason:[q.at!==undefined?'Edited time':'',outside?(boundaries.length?'Outside shift':'No matching schedule'):''].filter(Boolean).join(' · ')})
    put('activity',id,[id,stamp,name,'hours','Clocked '+(q.in?'in':'out')+' · '+time])
  }else if(op==='shortcuts'){
    const choices=['Equipment','Certifications','Training','Restricted persons','Post orders','Profile','Reports','Schedule','Pass-down','Patrol','LifeOps','Live activity','Team board','Visitors','Activity log','Incident analytics','Site tools','Team access','Reference catalogue','Settings','Shift']
    check(Array.isArray(q.pins)&&q.pins.length<=3&&new Set(q.pins).size===q.pins.length&&q.pins.every(x=>choices.includes(x)))
    if((get('shortcuts',uid)?.body.revision||'')!==q.previous)fail(409)
    put('shortcuts',uid,{pins:q.pins,revision:crypto.randomUUID()})
  }else if(op==='visitorIn'){
    check(uuid(id)&&valid(q.name,120))
    const visit={id,name:q.name.trim(),arrived:Date.now(),by:name}
    if(q.photo){check(typeof q.photo==="string"&&q.photo.length<=125000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+\/=]+$/.test(q.photo));visit.photo=q.photo}
    for(const field of ['expected','until','card','contact','company','phone','area','approver','chg','jira','grid']){
      if(!q[field])continue
      check(valid(q[field],120))
      visit[field]=q[field].trim()
    }
    for(const date of [visit.expected,visit.until])if(date){
      check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
    }
    if(visit.until)check(visit.expected&&visit.until>=visit.expected)
    if(!get('visitors',id)){
      if(q.cardId){
        const item=get('equipment',q.cardId)?.body
        if(!item||item.type!==2||item.holder||item.issue)fail(409)
        visit.cardId=item.id
        visit.card=item.number||item.label
        visitorCard(item,visit)
      }
      put('visitors',id,visit)
    }
  }else if(op==='visitorReturn'){
    check(uuid(id)&&uuid(q.previous))
    const previous=get('visitors',q.previous)?.body
    if(!previous?.departed)fail(409)
    if(previous.returnVisit!==id){
      if(previous.returnVisit||get('visitors',id))fail(409)
      const {departed,outBy,card,cardId,returnVisit,...details}=previous
      const visit={...details,id,arrived:Date.now(),by:displayName}
      const item=get('equipment',cardId)?.body
      if(item?.type===2&&!item.holder&&!item.issue){
        visit.cardId=item.id
        visit.card=item.number||item.label
        visitorCard(item,visit)
      }
      put('visitors',id,visit)
      put('visitors',previous.id,{...previous,returnVisit:id})
    }
  }else if(op==='visitorOut'||op==='visitorDelete'){
    const old=get('visitors',id)
    if(!old)fail(409)
    if(op==='visitorDelete')need(manageInventory||old.owner===uid)
    else if(old.body.departed)fail(409)
    const item=get('equipment',old.body.cardId)?.body
    if(item?.visitorId===id)visitorCard(item,null)
    if(op==='visitorDelete')remove('visitors',id)
    else put('visitors',id,{...old.body,departed:Date.now(),outBy:displayName})
  }else if(op==='inventoryDelete'){
    need(manageInventory)
    const item=get('equipment',id)?.body
    if(!item||item.holder||item.revision!==q.previous)fail(409)
    remove('equipment',id)
    const revision=crypto.randomUUID(),{label,type,number}=item
    put('equipmentHistory',revision,{id,label,type,number,holder:'',by:displayName,stamp:Date.now(),revision,event:'Deleted'})
  }else if(['inventory','inventoryEdit','inventoryBatch','inventoryCategory','inventoryIssue','inventoryResolve'].includes(op)){
    const manage=manageInventory
    const actor=displayName
    function photo(){
      if(!q.photo)return ''
      check(typeof q.photo==='string'&&q.photo.length<=125000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(q.photo))
      const ref=crypto.randomUUID()
      put('equipmentPhoto',ref,{photo:q.photo})
      return ref
    }
    function save(item,event){
      item.by=actor
      item.stamp=Date.now()
      item.revision=crypto.randomUUID()
      put('equipment',item.id,item)
      const {id,label,type,by,stamp,revision,holder,number}=item
      put('equipmentHistory',revision,{id,label,type,by,stamp,revision,holder,number,event})
    }
    if(op==='inventoryCategory'){
      need(manage)
      check(valid(q.label,40))
      const label=q.label.trim()
      const names=['Keys','Radios','Access cards','Body cameras','Pepper spray','Flashlights','Handcuffs','More']
      for(const r of records.values())if(r.kind==='equipmentCategory')names.push(r.body.label)
      if(names.some(x=>x.toLowerCase()===label.toLowerCase()))fail(409)
      const type=crypto.randomUUID()
      put('equipmentCategory',type,{id:type,label})
    }else if(op==='inventoryIssue'||op==='inventoryResolve'){
      const item=get('equipment',id)?.body
      if(!item||item.revision!==q.previous)fail(409)
      if(op==='inventoryIssue'){
        check(valid(q.notes,1500)&&!item.issue)
        const issue={id:crypto.randomUUID(),by:actor,stamp:Date.now(),notes:q.notes.trim(),photo:photo()}
        put('equipmentFault',issue.id,{...issue,item:id,label:item.label})
        save({...item,issue},'Malfunction reported')
      }else{
        need(manage)
        check(item.issue)
        const issue=get('equipmentFault',item.issue.id).body
        put('equipmentFault',issue.id,{...issue,resolved:Date.now(),resolvedBy:actor})
        save({...item,issue:null},'Returned to service')
      }
    }else if(op==='inventoryBatch'){
      check(Array.isArray(q.items)&&q.items.length>0&&q.items.length<=25&&typeof q.out==='boolean')
      for(const ref of q.items){
        const item=get('equipment',ref.id)?.body
        if(!item||item.visitorId||item.revision!==ref.previous||!!item.holder===q.out)fail(409)
        check(!q.out||!item.issue)
        save({...item,holder:q.out?actor:''},q.out?'Issued to '+actor:'Returned by '+item.holder)
      }
    }else{
      const type=q.type
      check(((Number.isInteger(type)&&type>=0&&type<7)||(uuid(type)&&get('equipmentCategory',type)))&&valid(q.label,80))
      const label=q.label.trim(),number=(q.number??'').trim()
      check(number.length<=40)
      const edit=op==='inventoryEdit'
      const itemId=edit?id:type+'/'+(number||label).toLowerCase()
      const old=get('equipment',itemId)?.body
      if((old?.revision||'')!==q.previous||edit&&(!old||old.type!==type))fail(409)
      const holder=String(q.holder||'').trim()
      check(edit||holder.length<=100&&(old?Boolean(old.holder)!==Boolean(holder):!holder))
      if(!old||edit){
        need(manage)
        for(const r of records.values())if(r.kind==='equipment'&&r.id!==itemId&&r.body.type===type&&
          (r.body.number||r.body.label).toLowerCase()===(number||label).toLowerCase())fail(409)
        check(/^#[a-f0-9]{6}$/i.test(q.color||'#828282'))
        const count=type===0?q.count??null:null
        check(count===null||Number.isInteger(count)&&count>0&&count<=999)
        save({...old,id:itemId,label,type,holder:old?.holder||'',number,count,color:q.color||'#828282',photo:photo()||old?.photo||''},edit?'Updated':'Added')
      }else{
        check(!old.visitorId&&(!holder||!old.issue))
        save({...old,holder},holder?'Issued to '+holder:'Returned by '+old.holder)
      }
    }
  }else if(['profile','staffProfile','restriction','removeRestriction'].includes(op)){
    const personal=op==='profile'||op==='staffProfile'
    if(op==='staffProfile')need(manager&&staff.some(member=>member.id===id&&member.enabled))
    else need(personal||can('operations'))
    const kind=personal?'profile':'restricted',target=op==='profile'?uid:id
    check(uuid(target))
    const ownAccount=op==='profile'&&link
    const old=ownAccount?personalProfile:get(kind,target)?.body
    if((old?.revision||'')!==q.previous)fail(409)
    if(op==='removeRestriction'){
      need(old)
      writes.push(sql("DELETE FROM ow_records WHERE site=? AND kind='restricted' AND id=?",site,target))
      records.delete(key(kind,target))
    }else{
      check(valid(q.name,120))
      const photo=q.photo||''
      check(typeof photo==='string'&&photo.length<=125000&&(!photo||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)))
      const item={id:target,name:q.name.trim(),revision:crypto.randomUUID(),photo}
      if(personal){
        check(typeof q.email==='string'&&q.email.length<=254&&typeof q.phone==='string'&&q.phone.length<=50)
        check(q.position===undefined||typeof q.position==='string'&&q.position.length<=100)
        Object.assign(item,{email:q.email,phone:q.phone,position:q.position?.trim()??old?.position??''})
      }else{
        check(typeof q.notes==='string'&&q.notes.length<=8000)
        const documents=q.documents??old?.documents??[]
        check(Array.isArray(documents)&&documents.length<=3)
        for(const photo of documents)check(typeof photo==='string'&&photo.length<=100000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(photo))
        check(encode(documents).length<=300100)
        Object.assign(item,{notes:q.notes,by:name,stamp:Date.now(),documents,danger:q.danger===undefined?!!old?.danger:q.danger===true})
      }
      if(ownAccount){
        personalProfile=item
        writes.push(sql('INSERT INTO ow_account_profiles VALUES(?,?) ON CONFLICT(account) DO UPDATE SET body=excluded.body',link.account,encode(item)))
        writes.push(sql('UPDATE ow_versions SET version=version+1 WHERE site<>? AND site IN (SELECT site FROM ow_links WHERE account=?)',site,link.account))
      }
      if(!ownAccount)put(kind,target,item)
      if(op==='staffProfile'){
        // An account without a saved personal profile may still use legacy details.
        writes.push(sql(`UPDATE ow_versions SET version=version+1 WHERE site<>? AND site IN
          (SELECT site FROM ow_links WHERE account=(SELECT account FROM ow_links WHERE member=?))
          AND NOT EXISTS (SELECT 1 FROM ow_account_profiles WHERE account=(SELECT account FROM ow_links WHERE member=?))`,site,target,target))
      }
    }
  }else if(op==='joinCode'){
    need(manager&&!control.agent)
    const code=crypto.randomUUID().replaceAll('-','').slice(0,q.instant===true?32:12).toUpperCase()
    writes.push(sql('INSERT OR REPLACE INTO ow_codes VALUES(?,?)',site,code))
    put('joinCode','active',{code})
  }else if(op==='decideJoin'){
    need(manager&&!control.agent)
    const pending=get('joinRequest',id)?.body
    if(!pending||pending.status!=='Pending')fail(409)
    check(typeof q.approve==='boolean')
    if(q.approve){
      const memberId=crypto.randomUUID()
      if(staff.some(x=>x.name===pending.name))fail(409)
      writes.push(sql("INSERT INTO ow_members VALUES(?,?,?,?,'Guard','[]',1)",memberId,site,pending.name,await hash(secret())),
        sql('INSERT INTO ow_links VALUES(?,?,?)',pending.account,site,memberId))
    }
    put('joinRequest',id,{...pending,status:q.approve?'Approved':'Declined',by:uid})
  }else if(op==='invite'){
    need(manager)
    check(valid(q.name,60)&&roles.includes(q.role))
    if(staff.some(x=>x.name===q.name.trim()))fail(409)
    issued=secret()
    writes.push(sql('INSERT INTO ow_members VALUES(?,?,?,?,?,?,1)',crypto.randomUUID(),site,q.name.trim(),await hash(issued),q.role,encode(q.role==='Guard'?[]:grants)))
  }else if(op==='access'){
    const target=staff.find(x=>x.id===id)
    need(manager&&target&&id!==uid)
    check(roles.includes(q.role)&&Array.isArray(q.rights)&&q.rights.every(r=>grants.includes(r)||r==='lifeops')&&typeof q.enabled==='boolean')
    const perms=q.role==='Site manager'?grants:q.rights
    check(!perms.includes('review')||perms.includes('reports'))
    if(!q.enabled){
      const roster=get('masterSchedule','site')?.body
      const removed=new Set(roster?.people.filter(p=>p.member===id).map(p=>p.id))
      if(removed.size){
        const people=roster.people.filter(p=>!removed.has(p.id))
        const cells=Object.fromEntries(Object.entries(roster.cells).map(([k,v])=>[k,removed.has(v)?'':v]))
        put('masterSchedule','site',{...roster,people,cells,revision:crypto.randomUUID()})
      }
    }
    Object.assign(target,{role:q.role,rights:perms,enabled:q.enabled})
    writes.push(sql('UPDATE ow_members SET role=?,rights=?,enabled=? WHERE site=? AND id=?',q.role,encode(perms),+q.enabled,site,id))
  }else if(op==='incidentCategory'){
    need(can('operations'))
    const current=categories().find(row=>row.id===id)
    const item=q.item
    check(current&&item&&valid(item.code,24)&&valid(item.name,120)&&valid(item.parent,80)&&
      Number.isInteger(item.level)&&item.level>=1&&item.level<=5&&typeof item.visible==='boolean')
    check(!categories().some(row=>row.id!==id&&row.code.toLowerCase()===item.code.trim().toLowerCase()))
    if(typeof q.previous!=='string'||JSON.stringify(JSON.parse(q.previous))!==JSON.stringify(current))fail(409)
    const group=item.group??current.group??''
    const checklist=item.checklist??current.checklist??[]
    check(typeof group==='string'&&group.length<=80)
    check(Array.isArray(checklist)&&checklist.length<=20&&checklist.every(question=>valid(question,120)))
    const overrides=get('incidentCatalog','site')?.body||{}
    put('incidentCatalog','site',{...overrides,[id]:{id,code:item.code.trim(),name:item.name.trim(),parent:item.parent.trim(),level:item.level,visible:item.visible,group:group.trim(),checklist:checklist.map(question=>question.trim())}})
  }else if(op==='reportSeverity'){
    need(can('operations'))
    check(valid(q.category,250)&&!['__proto__','constructor','prototype'].includes(q.category)&&Number.isInteger(q.level)&&q.level>=1&&q.level<=5)
    const previous=get('reportSeverity','site')?.body||{}
    put('reportSeverity','site',{...previous,[q.category]:q.level})
  }else if(op==='routing'){
    need(manager)
    const routing={}
    for(const p of priorities){
      const value=q.routing?.[p]
      check(typeof value==='string'&&value.length<=4000)
      const emails=[...new Set(value.split(/[,;]/).map(x=>x.trim()).filter(Boolean))]
      check(emails.every(x=>/^[^@,;<>\s]+@[^@,;<>\s]+\.[a-zA-Z]{2,}$/.test(x)))
      routing[p]=emails.join(', ')
    }
    put('routing','site',routing)
  }else if(op==='review'||op==='priority'){
    const record=get('report',id)
    need(record&&(op==='review'?can('reports')&&can('review'):manager))
    if(op==='review'&&q.state==='Approved'&&record.body.evidence?.some(f=>!f.size))fail(409)
    const field=op==='review'?'state':'priority'
    check((field==='state'?['New','Verification','Job pending','Approved','Archived']:priorities).includes(q[field]))
    if(record.body[field]!==q.previous)fail(409)
    put('report',id,{...record.body,[field]:q[field]})
  }else if(op==='credential'){
    need(manager&&staff.some(x=>x.id===q.person&&x.enabled))
    check(['Guard Card','CPR'].includes(q.kind))
    check(q.expiry===''||(/^\d{4}-\d\d-\d\d$/.test(q.expiry)&&Number.isFinite(Date.parse(q.expiry))&&new Date(q.expiry).toISOString().slice(0,10)===q.expiry))
    const record=get('credentials',q.person)?.body||{}
    if((record[q.kind]||'')!==q.previous)fail(409)
    put('credentials',q.person,{...record,[q.kind]:q.expiry})
  }else if(op==='postNote'||op==='editNote'){
    check((op==='editNote'?valid(id,512):uuid(id))&&valid(q.text,500))
    const ranges=JSON.parse(q.bold||'[]')
    check(Array.isArray(ranges)&&ranges.length<=1000&&ranges.length%2===0&&ranges.every((x,i)=>Number.isInteger(x)&&x>=0&&x<=q.text.length&&(!i||x>=ranges[i-1])))
    const old=get('passdowns',id)
    if(op==='editNote'){
      need(old?.owner===uid)
      if(old.body.text!==q.previous||(old.body.edited||0)!==(q.edited||0))fail(409)
      put('passdowns',id,{...old.body,text:q.text,bold:encode(ranges),edited:Date.now()})
    }else if(old)need(old.owner===uid)
    else put('passdowns',id,{id,text:q.text,bold:encode(ranges),owner:name,stamp:Date.now(),author:String(q.author||'').slice(0,120),excerpt:String(q.excerpt||'').slice(0,200)})
  }else if(op==='removeNote'){
    need(get('passdowns',id)?.owner===uid)
    writes.push(sql("DELETE FROM ow_records WHERE site=? AND kind='passdowns' AND id=?",site,id))
    records.delete(key('passdowns',id))
  }else if(op==='noticeSave'||op==='save'&&q.kind==='notices'){
    const x=q.item
    check(x&&valid(x.id))
    const old=get('notices',x.id), prev=old?.body
    need(old?manager||old.owner===uid:can('operations'))
    if(old&&(!q.previous||q.previous!==prev.revision)||!old&&q.previous)fail(409)
    const {details,audience=[],publish=Date.now(),expires=0,status='Actual',files=[]}=x
    const category=x.category==='BOLO'?'Be on the lookout':x.category||'Announcement'
    check(valid(details,20000)&&noticeCategories.includes(category)&&['Actual','Draft','Completed'].includes(status))
    check(Number.isSafeInteger(publish)&&publish>=0&&publish<8640000000000000&&Number.isSafeInteger(expires)&&(!expires||expires>publish&&expires<8640000000000000))
    check(Array.isArray(audience)&&audience.every(a=>staff.some(s=>s.enabled&&s.id===a)))
    check(Array.isArray(files)&&files.length<=8&&encode(files).length<=345000&&files.every(f=>valid(f?.name)&&typeof f.src==='string'&&/^data:(image\/(jpeg|png|webp)|application\/pdf|text\/plain);base64,[a-zA-Z0-9+/]+=*$/.test(f.src)))
    const rich=x.rich
    if(rich!==undefined)check(Array.isArray(rich)&&encode(rich).length<=45000)
    put('notices',x.id,{id:x.id,rich,owner:prev?.owner||displayName,category,details,audience,publish,expires,status,files,
      revision:crypto.randomUUID(),archived:!!prev?.archived,comments:prev?.comments||[],reads:[old?.owner||uid],acks:[],likes:[]})
  }else if(['noticeRead','noticeComment','noticeDelete','noticeArchive'].includes(op)){
    const row=get('notices',id)
    need(row&&noticeVisible(row))
    const b=row.body
    if(q.previous!==b.revision)fail(409)
    if(op==='noticeDelete'||op==='noticeArchive'){
      need(manager||row.owner===uid)
      if(op==='noticeDelete')remove('notices',id)
      else put('notices',id,{...b,archived:!b.archived,revision:crypto.randomUUID()})
    }else if(op==='noticeRead'){
      if(!b.reads?.includes(uid))put('notices',id,{...b,reads:[...(b.reads||[]),uid]})
    }else{
      check(valid(q.text,2000))
      put('notices',id,{...b,comments:[...(b.comments||[]),{name:displayName,text:q.text,stamp:Date.now()}]})
    }
  }else if(op==='likeNote'||op==='likeNotice'||op==='advance'){
    const kind=op==='advance'?q.kind:op==='likeNote'?'passdowns':'notices'
    const old=get(kind,id)
    need(old)
    const body=old.body
    if(kind==='notices')need(noticeVisible(old))
    if(op!=='advance'){
      check(typeof q.liked==='boolean')
      body.likes=(body.likes||[]).filter(x=>x!==uid)
      if(q.liked)body.likes.push(uid)
    }else if(['notices','orders'].includes(kind)){
      body.acks=[...new Set([...(body.acks||[]),uid])]
    }else{
      need(kind==='requests'&&can('schedule'))
      check(body.state==='Pending'&&['Approved','Declined'].includes(q.decision))
      body.state=q.decision
    }
    put(kind,id,body)
  }else if(op==='importPatrols'||op==='importPreview'){
    if(op==='importPreview'){
      need(manager&&!control.agent&&q.site===site)
      check(Array.isArray(q.notes)&&q.notes.length<=150)
      for(const note of q.notes){
        check(valid(note.by,120)&&valid(note.text,20000)&&Number.isSafeInteger(note.stamp)&&note.stamp>0)
        const id='preview-'+await hash(encode([site,note.by,note.stamp,note.text]))
        if(get('passdowns',id))continue
        const body={id,text:note.text,owner:note.by,stamp:note.stamp,imported:true,
          author:String(note.author||'').slice(0,120),excerpt:String(note.excerpt||'').slice(0,200)}
        if(valid(note.dateLabel,48))body.dateLabel=note.dateLabel
        put('passdowns',id,body)
        writes.push(sql("UPDATE ow_records SET stamp=? WHERE site=? AND kind='passdowns' AND id=?",note.stamp,site,id))
      }
    }
    need(can('patrol')&&q.site===site)
    check(Array.isArray(q.routes)&&(q.routes.length>0||q.notes?.length&&op==='importPreview')&&q.routes.length<=20)
    for(const route of q.routes){
      check(route&&Number.isInteger(route.slot)&&route.slot>=-1)
      const id=route.slot<0?crypto.randomUUID():'base-'+route.slot
      if(route.slot>=0&&(get('patrolBase',id)||[...records.values()].some(r=>r.kind==='checkpoints'&&r.id.startsWith('point-'))))fail(409)
      if(route.slot>=0&&patrols(site,get,records).find(r=>r.slot===route.slot)?.points.some(p=>p.photo||p.floor||!p.tag.startsWith('ONWATCH-')))fail(409)
      savePatrol({q:{item:{...route,id},previous:''},site,records,get,put,check,fail,valid,uuid})
    }
  }else if(op==='patrol'){
    need(can('patrol'))
    savePatrol({q,site,records,get,put,check,fail,valid,uuid})
  }else if(op==='save'){
    const kind=q.kind,x=q.item
    need(Object.hasOwn(permissions,kind)&&(kind==='requests'||can(permissions[kind])))
    check(x&&valid(x.id)&&encode(x).length<=20000)
    const old=get(kind,x.id)
    if(old&&['routes','requests'].includes(kind))fail(409)
    const item={...x,owner:name}
    delete item.acks;delete item.likes;delete item.acknowledgedBy
    if(kind==='requests'){
      check(x.assigned!==name&&staff.some(s=>s.enabled&&s.name===x.assigned))
      item.state='Pending'
    }
    if(kind==='forms')check(Array.isArray(x.fields)&&x.fields.length>0&&x.fields.length<=75&&x.fields.every(f=>valid(f.label,80)&&typeof f.required==='boolean'&&['Text','Number','Notes','Yes or no','Photo','Signature','Incident type','Location','Drawing','Date','Time'].includes(f.type)))
    if(kind==='routes')check(x.version&&Array.isArray(x.points)&&x.points.length>0&&x.points.length<=150&&x.points.every(p=>valid(p.tag)&&valid(p.name))&&new Set(x.points.map(p=>p.tag)).size===x.points.length)
    if(kind==='checkpoints')check(valid(x.tag)&&valid(x.name))
    if(kind==='shifts'){
      check(staff.some(s=>s.enabled&&s.name===x.assigned))
      const span=shiftSpan(item)
      if(span)for(const other of records.values()){
        if(other.kind!=='shifts'||other.id===x.id||other.body.assigned!==x.assigned)continue
        const b=shiftSpan(other.body)
        if(b&&span[0]<b[1]&&b[0]<span[1])fail(409)
      }
    }
    put(kind,x.id,item)
  }else fail(400)

  if(control.preview)return {valid:true,revision:rev,op,writes:writes.length,target:id||q.item?.id||q.person||null}
  if(writes.length){
    // D1 batches are atomic. A stale revision violates the check and rolls back every write.
    const guard=sql('UPDATE ow_versions SET version=CASE WHEN version=? THEN version+1 ELSE -1 END WHERE site=?',rev,site)
    try{await db.batch([guard,...writes,sql('INSERT INTO ow_audit VALUES(?,?,?,?,?)',site,uid,Date.now(),control.agent?'agent/'+op:op,String(id||q.item?.id||q.person||'').slice(0,250))])}
    catch(error){if(/constraint/i.test(String(error)))fail(409);throw error}
  }
  if(imported)return {site,saved:imported}
  if(issued)return {key:issued}
  const result={id:uid,role,site,name,rights,accepted,revision:rev+Number(writes.length>0),
    profile:link?personalProfile:get('profile',uid)?.body||{},sitePosition:get('profile',uid)?.body.position||role,profileScope:link?'account':'site',directory:staff.filter(x=>x.enabled).map(x=>x.name),credentials:{},activity:[],tools:{passdowns:[],visitors:[],equipment:[],equipmentHistory:[],restricted:[]},reports:[]}
  if(can('operations')||manager)result.noticePeople=staff.filter(s=>s.enabled).map(({id,name})=>({id,name}))
  result.shortcuts=get('shortcuts',uid)?.body||{pins:['Equipment'],revision:''}
  const plan=get('masterSchedule','site')?.body
  if(can('schedule')){
    result.rosterMembers=staff.filter(x=>x.enabled).map(({id,name})=>({id,name:get('profile',id)?.body.name||name}))
    result.masterSchedule=plan
    if(plan)result.rosterTitles=Object.fromEntries(staff.map(p=>[p.id,get('profile',p.id)?.body.position||p.role]))
  }else if(plan){
    result.masterSchedule={...plan,people:plan.people.map(({id,name,member})=>({id,name,mine:member===uid}))}
  }
  if(!control.agent&&(manager||role==='Supervisor'))result.clockReviews=[...records.values()].filter(r=>r.kind==='clockReview').map(r=>r.body).sort((a,b)=>b.recorded-a.recorded).slice(0,30)
  result.duty=[]
  const duty=new Map()
  result.training={topics,packets:[]}
  if(manager&&!control.agent){
    result.joinCode=get('joinCode','active')?.body.code||''
    result.joins=[...records.values()].filter(r=>r.kind==='joinRequest'&&r.body.status==='Pending').map(({id,body})=>({id,name:body.name,login:body.login}))
  }
  if(manager){result.mailPilot=mailPilot;result.staff=staff;result.routing=get('routing','site')?.body||{}}
  const [accountProfiles]=await db.batch([sql(`SELECT l.member,p.body FROM ow_links l
    JOIN ow_account_profiles p ON p.account=l.account
    JOIN ow_members m ON m.id=l.member AND m.site=? AND m.enabled=1`,site)])
  const profiles=new Map(accountProfiles.results.map(row=>[row.member,JSON.parse(row.body)]))
  const profileFor=id=>id===uid?personalProfile:profiles.get(id)||get('profile',id)?.body||{}
  result.activityPhotos={}
  const attendance=new Set()
  const rating=result.rating={scans:0,reports:0,days:0}
  const counts=new Map()
  for(const {kind,id,owner,body} of records.values()){
    if(kind==='report'&&owner===uid&&body.state!=='Archived')rating.reports++
    if(kind==='activity'&&owner===uid){
      if(body[3]==='scans')rating.scans++
      if(body[3]==='hours'&&/^Clocked in/i.test(body[4]))attendance.add(Math.floor((body[1]-7*3600000)/86400000))
    }
    if(kind==='training'){
      if(manager||body.traineeId===uid||body.trainerId===uid)result.training.packets.unshift(body)
    }else if(kind==='credentials'){
      if(manager||id===uid)result.credentials[id]=body
    }else if(kind==='report'){
      if(owner===uid||can('reports')){
        const delivery=get('reportMail',id)?.body
        result.reports.push(delivery?{...body,reportEmail:delivery.error||delivery.state}:body)
      }
      if(body.state!=='Archived')counts.set(body.template,(counts.get(body.template)||0)+1)
    }else if(kind==='activity'){
      const profile=profileFor(owner)
      const who=profile.name||body[2]
      const label=who!==body[2]&&body[3]==='scans'?body[4].replace(/^\[Officer\] [^·]+ · /,''):body[4]
      result.activity.push([body[0],body[1],who,body[3],label])
      if(profile.photo)result.activityPhotos[who]=profile.photo
      if(body[3]==='hours'&&/^Clocked (in|out) · ([01]\d|2[0-3]):[0-5]\d$/.test(body[4])&&body[1]<Date.now()+300000){
        if(!duty.has(owner)||body[1]>=duty.get(owner)[1])duty.set(owner,body)
      }
    }
    else if(kind==='passdowns'||shared.has(kind)||can(permissions[kind])||kind==='shifts'&&body.assigned===name||kind==='requests'&&[body.assigned,body.owner].includes(name)){
      if(kind==='notices')for(const t of [body.publish,body.expires]){
        if(t>Date.now()&&(!result.nextNoticeChange||t<result.nextNoticeChange))result.nextNoticeChange=t
      }
      const {likes=[],acks=[],...entry}=body
      if(kind==='notices'){
        if(!noticeVisible({owner,body}))continue
        const label=a=>profileFor(a).name||staff.find(s=>s.id===a)?.name||'Former member'
        entry.name=label(owner)
        entry.stamp=get(kind,id).stamp
        entry.canEdit=manager||owner===uid
        entry.read=body.reads?.includes(uid)||owner===uid
        entry.readers=(body.reads||[]).map(label)
        delete entry.reads
        entry.available=body.audience?.length?body.audience.map(label).join(', '):'Everyone'
        if(!entry.canEdit)delete entry.audience
        entry.current=noticeCurrent(body)&&!body.archived
        entry.likesTotal=new Set([...likes,...acks]).size
        entry.ack=likes.includes(uid)||acks.includes(uid)
      }

      if(kind==='passdowns'||kind==='notices'){
        const profile=profileFor(owner)
        if(profile.name)entry[kind==='passdowns'?'owner':'name']=profile.name
        if(profile.photo)result.activityPhotos[entry[kind==='passdowns'?'owner':'name']]=profile.photo
      }
      if(kind==='visitors')entry.canDelete=manageInventory||owner===uid
      if(kind==='passdowns')entry.mine=owner===uid
      if(['notices','orders'].includes(kind)){
        entry.seen=acks.includes(uid)
        if(manager||can('operations'))entry.acknowledgedBy=staff.filter(person=>acks.includes(person.id)).map(person=>person.name)
      }
      if(['notices','passdowns'].includes(kind)){entry.likeCount=likes.length;entry.liked=likes.includes(uid)}
      ;(result.tools[kind]??=[]).push(entry)
    }
  }
  for(const person of staff){
    const event=duty.get(person.id)
    if(!person.enabled||!event)continue
    if(person.id===uid)result.lastClock={id:event[0],stamp:event[1],value:event[4]}
    if(event[4].startsWith('Clocked in'))result.duty.push({
      name:profileFor(person.id).name||person.name,stamp:event[1],time:event[4].slice(-5),photo:profileFor(person.id).photo||''
    })
  }
  const phoenixOffset=7*3600000
  const midnight=Math.floor((Date.now()-phoenixOffset)/86400000)*86400000+phoenixOffset
  result.incidentCategories=categories()
  if(manager)result.staffProfiles=Object.fromEntries(staff.filter(member=>member.enabled).map(member=>[member.id,get('profile',member.id)?.body||{}]))
  result.reportSeverity=get('reportSeverity','site')?.body||{}
  rating.days=attendance.size
  rating.score=activityScore(rating)
  result.today={scans:0,reports:0,hours:0}
  for(const [,stamp,,kind] of result.activity){
    if(stamp>=midnight&&stamp<midnight+86400000&&Object.hasOwn(result.today,kind))result.today[kind]++
  }
  result.activity=result.activity.sort((a,b)=>b[1]-a[1]).slice(0,500)
  result.tools.passdowns=result.tools.passdowns.sort((a,b)=>a.stamp-b.stamp).slice(-500)
  result.tools.equipmentHistory=result.tools.equipmentHistory.slice(-500)
  result.tools.visitors=[...result.tools.visitors.filter(x=>x.departed).slice(-100),...result.tools.visitors.filter(x=>!x.departed)]
  result.patrols=patrols(site,get,records)
  result.reports.reverse()
  if(can('analytics'))result.counts=[...counts]
  return result
}
