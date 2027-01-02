import {billing} from '../_shared/billing.js'
import {loginProviders,authenticateProvider} from '../_shared/onwatch-login.js'
import {sendNotice} from '../_shared/report-notice.js'
import {setup,hash,reply} from '../_shared/onwatch.js'
import {watchDb,remember} from '../_shared/onwatch-device.js'

const cookie='__Host-ow-account'
const random=()=>crypto.randomUUID()+crypto.randomUUID()
const day=86400000
const check=(condition,status=403,message='Sign in again or check your credentials.')=>{
  if(!condition)throw Object.assign(new Error(message),{status})
}
const text=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x1f]/.test(s)
const cookieValue=(r,name)=>r.headers.get('cookie')?.split('; ').find(x=>x.startsWith(name+'='))?.slice(name.length+1)||''
function setCookie(res,name,value,seconds){
  res.headers.append('Set-Cookie',name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds)
  return res
}
const redirect=url=>new Response(null,{status:303,headers:{Location:url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})
async function password(value,salt){
  const enc=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits'])
  let bytes=enc.encode(salt)
  for(let i=0;i<6;i++)bytes=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:bytes},key,256))
  return btoa(String.fromCharCode(...bytes))
}
export function onRequest(context){return accounts(context)}
export async function accounts({env,request},verifiedOwner=''){
  const db=watchDb(env),url=new URL(request.url),now=Date.now()
  const sql=(s,...args)=>db.prepare(s).bind(...args)
  const list=async stmt=>(await db.batch([stmt]))[0].results
  const providers=loginProviders(env)
  const google=providers.some(p=>p.key==='google')
  const callback=url.origin+'/onwatch/account'
  const stateCookie='__Host-ow-state'
  const applePost=request.method==='POST'&&request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')&&
    request.headers.get('Origin')==='https://appleid.apple.com'
  const state=cookieValue(request,stateCookie)
  const provider=providers.find(p=>url.searchParams.has(p.key))?.key
  const session=async(account,res)=>{
    const token=random()
    await db.batch([sql('INSERT INTO ow_sessions VALUES(?,?,?)',await hash(token),account,now+30*day)])
    return setCookie(res,cookie,token,2592000)
  }
  try{
    const get=request.method==='GET'
    check(get||applePost?(providers.length||verifiedOwner):request.method==='POST'&&request.headers.get('Content-Type')?.startsWith('application/json')&&
      (request.headers.get('Origin')===url.origin||(!request.headers.has('Origin')&&request.headers.get('X-OnWatch')==='Android')))
    if(get&&!verifiedOwner&&provider){
      const start=await authenticateProvider(request,env,callback,provider)
      const response=redirect(start.location)
      const challenge=url.searchParams.get('ios')
      if(challenge){
        check(/^[a-f0-9]{64}$/.test(challenge))
        start.cookie+='~'+challenge
      }
      response.headers.append('Set-Cookie',stateCookie+'='+start.cookie+'; Path=/; Secure; HttpOnly; SameSite='+(provider==='apple'?'None':'Lax')+'; Max-Age=600')
      return response
    }
    await setup(db)
    await db.batch([
      sql('CREATE TABLE IF NOT EXISTS ow_accounts(id TEXT PRIMARY KEY,login TEXT UNIQUE,name TEXT,salt TEXT,proof TEXT,email TEXT)'),
      sql('CREATE TABLE IF NOT EXISTS ow_sessions(token TEXT PRIMARY KEY,account TEXT,expires INTEGER)'),
      sql('CREATE TABLE IF NOT EXISTS ow_mobile(token TEXT PRIMARY KEY,member TEXT,expires INTEGER)'),
      sql('CREATE TABLE IF NOT EXISTS ow_domain_handoff(token TEXT PRIMARY KEY,account TEXT,expires INTEGER,challenge TEXT)'),
      sql('DELETE FROM ow_domain_handoff WHERE expires<=?',now),
      sql('CREATE TABLE IF NOT EXISTS ow_pair(token TEXT PRIMARY KEY,account TEXT,expires INTEGER,challenge TEXT)'),
      sql('CREATE TABLE IF NOT EXISTS ow_companies(id TEXT PRIMARY KEY,name TEXT NOT NULL,address TEXT NOT NULL,invite TEXT UNIQUE)'),
      sql('CREATE TABLE IF NOT EXISTS ow_company_accounts(company TEXT,account TEXT,role TEXT NOT NULL,PRIMARY KEY(company,account))'),
      sql('CREATE TABLE IF NOT EXISTS ow_company_sites(site TEXT PRIMARY KEY,company TEXT NOT NULL,label TEXT NOT NULL)'),
      sql('CREATE TABLE IF NOT EXISTS ow_limits(k TEXT PRIMARY KEY,n INTEGER,expires INTEGER)'),
      ...['sessions','mobile','pair','limits'].map(t=>sql('DELETE FROM ow_'+t+' WHERE expires<=?',now))
    ])
    if(get||applePost){
      if(verifiedOwner){
        check(verifiedOwner===env.OWNER_EMAIL?.toLowerCase())
        const login='owner:'+verifiedOwner
        await db.batch([sql("INSERT OR IGNORE INTO ow_accounts VALUES(?,?,?,'','',?)",crypto.randomUUID(),login,verifiedOwner.slice(0,60),verifiedOwner)])
        const {id}=await sql('SELECT id FROM ow_accounts WHERE login=?',login).first()
        const challenge=url.searchParams.get('onwatchops')
        if(challenge){
          check(url.hostname==='t-hawthorne.com'&&/^[a-f0-9]{64}$/.test(challenge))
          const code=random()
          await db.batch([sql('INSERT INTO ow_domain_handoff VALUES(?,?,?,?)',await hash(code),id,now+120000,challenge)])
          return redirect('https://onwatchops.com/onwatch/sites/#owner='+code)
        }
        return await session(id,redirect('/onwatch/sites/'))
      }
      const method=state.split('.')[0]
      check(state&&providers.some(p=>p.key===method)&&applePost===(method==='apple'))
      const [oauthState,ios]=state.split('~')
      const user=await authenticateProvider(request,env,callback,method,oauthState).catch(()=>null)
      check(user)
      await db.batch([sql("INSERT INTO ow_accounts VALUES(?,?,?,'','',?) ON CONFLICT(login) DO UPDATE SET email=excluded.email",crypto.randomUUID(),user.login,user.name,user.email)])
      const {id}=await sql('SELECT id FROM ow_accounts WHERE login=?',user.login).first()
      if(ios){
        check(/^[a-f0-9]{64}$/.test(ios))
        const code=random()
        await db.batch([sql('INSERT INTO ow_domain_handoff VALUES(?,?,?,?)',await hash(code),id,now+90000,'ios:'+ios)])
        return setCookie(redirect('onwatch-ios://signin?code='+code),stateCookie,'',0)
      }
      return await session(id,setCookie(redirect('/onwatch/sites/'),stateCookie,'',0))
    }
    const raw=await request.text()
    check(raw.length<300000,400)
    const q=JSON.parse(raw),op=q.op
    check(op==='property'||raw.length<80000&&(op==='mobileSites'||raw.length<(op==='companyDetails'?150000:4096)),400)
    const digest=await hash(cookieValue(request,cookie))
    if(op==='logout'){
      await db.batch([sql('DELETE FROM ow_sessions WHERE token=?',digest)])
      return setCookie(reply({}),cookie,'',0)
    }
    if(['salesInquiry','signup','login','join','pair','claim','create','joinCompany','createCompany','testReportMail'].includes(op)){
      const k=await hash((request.headers.get('CF-Connecting-IP')||'test')+op+Math.floor(now/600000))
      await db.batch([sql('INSERT INTO ow_limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1',k,now+600000)])
      check((await sql('SELECT n FROM ow_limits WHERE k=?',k).first()).n<=25,429,'Try again in ten minutes.')
    }
    const salesTable=()=>db.batch([sql('CREATE TABLE IF NOT EXISTS ow_sales(id TEXT PRIMARY KEY,created INTEGER,email TEXT,name TEXT,company TEXT,message TEXT)')])
    if(op==='salesInquiry'){
      check(request.headers.get('Origin')===url.origin,403)
      const [email,name,company,message]=['email','name','company','message'].map(key=>typeof q[key]==='string'?q[key].trim():'')
      check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254&&name&&name.length<=120&&company&&company.length<=160&&message.length<=1200,400,'Check your contact information.')
      await salesTable()
      await db.batch([sql('INSERT INTO ow_sales VALUES(?,?,?,?,?,?)',crypto.randomUUID(),now,email,name,company,message)])
      return reply({saved:true})
    }
    if(op==='ownerHandoff'){
      check(url.hostname==='onwatchops.com'&&/^[a-f0-9-]{72}$/.test(q.code||'')&&/^[a-f0-9-]{36}$/.test(q.verifier||''))
      const row=await sql('DELETE FROM ow_domain_handoff WHERE token=? AND expires>? AND challenge=? RETURNING account',
        await hash(q.code),now,await hash(q.verifier)).first()
      check(row)
      return await session(row.account,reply({}))
    }
    if(op==='signup'||op==='login'){
      const creating=op==='signup'
      const input=creating?q.email:q.login
      const login=typeof input==='string'?input.trim().toLowerCase():''
      const emailLogin=login.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(login)
      check(emailLogin||!creating&&/^[a-z0-9._-]{3,48}$/.test(login),400,creating?'Enter a valid email address.':'Enter your email or existing username.')
      check(typeof q.password==='string'&&q.password.length>=12&&q.password.length<=256,400,'Use a password of at least 12 characters.')
      if(creating){
        check(text(q.name,60),400,'Enter your full name.')
        check(q.password===q.confirmPassword,400,'The passwords do not match.')
      }
      const existing=await sql('SELECT * FROM ow_accounts WHERE login=?',login).first()
      if(!creating){
        const proof=await password(q.password,existing?.salt||random())
        check(existing&&await hash(proof)===await hash(existing.proof))
        return await session(existing.id,reply({}))
      }
      check(!existing,409,'An account already uses this email.')
      const id=crypto.randomUUID(),salt=random(),proof=await password(q.password,salt)
      // Keep unverified email addresses in the password login identifier.
      const [saved]=await db.batch([sql("INSERT INTO ow_accounts VALUES(?,?,?,?,?,'') ON CONFLICT(login) DO NOTHING",id,login,q.name.trim(),salt,proof)])
      check(saved.meta.changes===1,409,'An account already uses this email.')
      return await session(id,reply({}))
    }
    const memberships=account=>list(sql('SELECT m.id,m.site,m.name,m.role,c.id AS companyId,c.name AS company,cs.label AS siteLabel FROM ow_links l JOIN ow_members m ON m.id=l.member AND m.site=l.site LEFT JOIN ow_company_sites cs ON cs.site=m.site LEFT JOIN ow_companies c ON c.id=cs.company WHERE l.account=? AND m.enabled=1 ORDER BY m.site',account))
    if(op==='mobileLogos'){
      const key=request.headers.get('Authorization')?.match(/^Bearer (owm_[A-Za-z0-9_-]{24,252})$/)?.[1]
      check(key)
      const sites=await list(sql(`SELECT m.id,
        COALESCE(NULLIF(json_extract(p.body,'$.clientLogo'),''),json_extract(p.body,'$.propertyLogo'),'') AS logo
        FROM ow_mobile t JOIN ow_members source ON source.id=t.member AND source.enabled=1
        JOIN ow_links own ON own.member=source.id AND own.site=source.site
        JOIN ow_links l ON l.account=own.account JOIN ow_members m ON m.id=l.member AND m.site=l.site AND m.enabled=1
        LEFT JOIN ow_company_sites c ON c.site=m.site LEFT JOIN ow_properties p ON p.company=c.company AND p.site=c.site
        WHERE t.token=? AND t.expires>?`,await hash(key),now))
      check(sites.length>0)
      return reply({sites})
    }
    if(op==='mobileSites'){
      const bearer=request.headers.get('Authorization')?.match(/^Bearer (\S{24,256})$/)?.[1]
      check(bearer)
      const digest=await hash(bearer)
      const current=await (bearer.startsWith('owm_')
        ?sql('SELECT m.id,m.site,m.name,m.role FROM ow_mobile t JOIN ow_members m ON m.id=t.member WHERE t.token=? AND t.expires>? AND m.enabled=1',digest,now)
        :sql('SELECT id,site,name,role FROM ow_members WHERE digest=? AND enabled=1',digest)).first()
      check(current)
      const link=await sql('SELECT account FROM ow_links WHERE member=?',current.id).first()
      if(!link||!bearer.startsWith('owm_'))return reply({sites:[current],linked:false})
      const sites=await memberships(link.account)
      const known=Array.isArray(q.known)?q.known.slice(0,200):[]
      const writes=[]
      for(const site of sites){
        // Validate saved mobile credentials before letting the app reuse them.
        const saved=known.find(x=>x?.id===site.id&&typeof x.key==='string'&&x.key.length<=256)?.key
        if(saved){
          const savedDigest=await hash(saved)
          const valid=await (saved.startsWith('owm_')
            ?sql('SELECT member FROM ow_mobile WHERE token=? AND member=? AND expires>?',savedDigest,site.id,now)
            :sql('SELECT id FROM ow_members WHERE digest=? AND id=? AND enabled=1',savedDigest,site.id)).first()
          if(valid)continue
        }
        site.key='owm_'+random()
        writes.push(sql('INSERT INTO ow_mobile VALUES(?,?,?)',await hash(site.key),site.id,now+30*day))
      }
      if(writes.length)await db.batch(writes)
      return reply({sites,linked:true})
    }
    if(op==='iosSession'){
      check(typeof q.code==='string'&&q.code.length===72&&/^[a-f0-9]{64}$/.test(q.verifier))
      const row=await sql('DELETE FROM ow_domain_handoff WHERE token=? AND expires>? AND challenge=? RETURNING account',
        await hash(q.code),now,'ios:'+await hash(q.verifier)).first()
      check(row)
      return await session(row.account,reply({ok:true}))
    }
    if(op==='pair'){
      const token=await hash(q.code||'')
      const pair=await sql('SELECT account,challenge FROM ow_pair WHERE token=? AND expires>?',token,now).first()
      check(pair&&pair.challenge===btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(q.verifier))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=',''))
      const sites=await memberships(pair.account)
      check(sites.length)
      const changes=[sql('DELETE FROM ow_pair WHERE token=?',token)]
      for(const site of sites){
        site.key='owm_'+random()
        changes.push(sql('INSERT INTO ow_mobile VALUES(?,?,?)',await hash(site.key),site.id,now+30*day))
      }
      check((await db.batch(changes))[0].meta.changes)
      return reply({sites})
    }
    const a=await sql('SELECT a.* FROM ow_accounts a JOIN ow_sessions s ON a.id=s.account WHERE s.token=? AND s.expires>?',digest,now).first()
    if(!a&&op==='list')return reply({google,providers})
    check(a)
    const owner=a.login.startsWith('owner:')&&!!a.email&&a.email===env.OWNER_EMAIL?.toLowerCase()
    if(op==='salesQueue'){
      check(owner)
      await salesTable()
      return reply({inquiries:await list(sql('SELECT * FROM ow_sales ORDER BY created DESC LIMIT 200'))})
    }
    if(op==='testReportMail'){
      check(owner&&env.ONWATCH_OWNER_TEST==='yes')
      const report={id:crypto.randomUUID(),template:'Block 23 DAR',owner:'Test Officer',filedPosition:'Security Officer',
        'Incident type':'Information report',Description:'Synthetic delivery test. No incident occurred.'}
      const brand=await sql(`SELECT c.name,c.address,b.logo,s.label,a.address AS location
        FROM ow_company_sites s JOIN ow_companies c ON c.id=s.company
        JOIN ow_company_accounts ca ON ca.company=c.id AND ca.account=? AND ca.role='Admin'
        LEFT JOIN ow_report_brand b ON b.company=c.id
        LEFT JOIN ow_report_site a ON a.site=s.site WHERE s.site='Block 23'`,a.id).first()
      const result=await sendNotice(env,db,'Block 23',report,{label:'Block 23',name:'OnWatch',...brand,enabled:true},
        {stamp:Date.now(),pilot:true},[env.OWNER_EMAIL])
      return reply(result,result.error?503:200)
    }
    const companyAccess=id=>sql('SELECT c.id,c.name,c.address,ca.role FROM ow_companies c JOIN ow_company_accounts ca ON ca.company=c.id WHERE ca.account=? AND c.id=?',a.id,id).first()
    if(['billing','billingQueue','reviewBilling','requestPlan','withdrawPlan'].includes(op)){
      return await billing({db,sql,list,companyAccess,check,owner,q,now})
    }
    // Associate the two existing workspaces with company metadata while keeping
    // their site identifiers, report history and membership credentials intact.
    if(owner&&['list','create'].includes(op)){
      const existing=await list(sql("SELECT m.site FROM ow_owner_links o JOIN ow_members m ON m.id=o.member WHERE o.email=? AND m.enabled=1 AND m.role='Site manager' AND m.site IN ('Block 23','CityScape')",a.email))
      if(existing.length){
        const company='legacy-ipsa'
        await db.batch([
          sql("INSERT INTO ow_companies VALUES(?,'IPSA Security Services','',NULL) ON CONFLICT DO NOTHING",company),
          sql("INSERT INTO ow_company_accounts VALUES(?,?,'Admin') ON CONFLICT DO NOTHING",company,a.id),
          ...existing.map(({site})=>sql('INSERT INTO ow_company_sites VALUES(?,?,?) ON CONFLICT DO NOTHING',site,company,site))
        ])
      }
    }
    if(op==='createCompany'){
      check(text(q.name,55)&&!q.name.includes('/')&&typeof q.address==='string'&&q.address.length<=250,400)
      const id=crypto.randomUUID()
      await db.batch([
        sql('INSERT INTO ow_companies VALUES(?,?,?,NULL)',id,q.name.trim(),q.address.trim()),
        sql("INSERT INTO ow_company_accounts VALUES(?,?,'Admin')",id,a.id)
      ])
      return reply({id})
    }
    if(op==='joinCompany'){
      const code=String(q.code||'').trim().toUpperCase()
      const company=await sql('SELECT id FROM ow_companies WHERE invite=?',await hash(code)).first()
      check(company,400,'Check the company invite code.')
      await db.batch([sql("INSERT INTO ow_company_accounts VALUES(?,?,'Member') ON CONFLICT DO NOTHING",company.id,a.id)])
      return reply({})
    }
    if(op==='property'){
      const access=await companyAccess(q.company)
      check(access?.role==='Admin')
      check(await sql('SELECT site FROM ow_company_sites WHERE site=? AND company=?',q.site,q.company).first())
      const item={}
      for(const key of ['client','contact','position','phone','email','account','positions','address']){
        const value=q.item?.[key]??''
        check(typeof value==='string'&&value.length<=250&&!/[\x00-\x1f]/.test(value),400,'Check property details.')
        item[key]=value.trim()
      }
      check(item.client,400,'Enter a client name.')
      for(const key of ['clientLogo','propertyLogo']){
        const logo=q.item[key]||''
        check(typeof logo==='string'&&logo.length<=140000&&(!logo||/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(logo)),400,'Use a smaller PNG or JPEG logo.')
        item[key]=logo
      }
      await db.batch([sql('INSERT OR REPLACE INTO ow_properties VALUES(?,?,?)',q.company,q.site,JSON.stringify(item)),
        sql('INSERT OR REPLACE INTO ow_report_site VALUES(?,?)',q.site,item.address)])
      return reply({})
    }
    if(op==='reportAddress'){
      const access=await companyAccess(q.company)
      check(access?.role==='Admin'&&typeof q.address==='string'&&q.address.length<=250,403)
      check(await sql('SELECT site FROM ow_company_sites WHERE site=? AND company=?',q.site,q.company).first())
      await db.batch([sql('INSERT OR REPLACE INTO ow_report_site VALUES(?,?)',q.site,q.address.trim())])
      return reply({})
    }
    if(op==='companyDetails'||op==='companyInvite'){
      const company=await companyAccess(q.company)
      check(company?.role==='Admin')
      if(op==='companyInvite'){
        const code=crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase()
        await db.batch([sql('UPDATE ow_companies SET invite=? WHERE id=?',await hash(code),company.id)])
        return reply({code})
      }
      check(text(q.name,55)&&!q.name.includes('/')&&typeof q.address==='string'&&q.address.length<=250,400)
      const updates=[sql('UPDATE ow_companies SET name=?,address=? WHERE id=?',q.name.trim(),q.address.trim(),company.id)]
      if(q.logo!==undefined){
        check(typeof q.logo==='string'&&q.logo.length<=125000&&(!q.logo||/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(q.logo)),400)
        updates.push(sql('INSERT OR REPLACE INTO ow_report_brand VALUES(?,?,?)',company.id,q.logo,q.pdf===true?1:0))
      }
      await db.batch(updates)
      return reply({})
    }
    if(op==='list'){
      if(owner){
        // A verified owner can recover memberships already registered to that email.
        // Sites with no matching membership are never provisioned by this lookup.
        await db.batch([sql(`INSERT INTO ow_links(account,site,member)
          SELECT ?,m.site,m.id FROM ow_owner_links o JOIN ow_members m ON m.id=o.member
          WHERE o.email=? AND m.enabled=1 AND m.role='Site manager'
          ON CONFLICT DO NOTHING`,a.id,a.email)])
      }
      const pending=await list(sql("SELECT site,json_extract(body,'$.status') AS status FROM ow_records WHERE kind='joinRequest' AND owner=? AND json_extract(body,'$.status')!='Approved'",a.id))
      const companies=await list(sql(`SELECT c.id,c.name,c.address,COALESCE(ca.role,'Site member') AS role
        FROM ow_companies c LEFT JOIN ow_company_accounts ca ON ca.company=c.id AND ca.account=?
        WHERE ca.account=? OR EXISTS(SELECT 1 FROM ow_company_sites cs JOIN ow_links l ON l.site=cs.site
          JOIN ow_members m ON m.id=l.member AND m.enabled=1 WHERE cs.company=c.id AND l.account=?)
        ORDER BY c.name`,a.id,a.id,a.id))
      const sites=await memberships(a.id)
      if(q.logos===true)for(const site of sites){
        if(!site.companyId)continue
        const row=await sql('SELECT body FROM ow_properties WHERE company=? AND site=?',site.companyId,site.site).first()
        const item=JSON.parse(row?.body||'{}')
        site.logo=item.propertyLogo||(await sql('SELECT logo FROM ow_report_brand WHERE company=?',site.companyId).first())?.logo
        site.clientLogo=item.clientLogo;site.propertyLogo=item.propertyLogo
      }
      for(const company of companies)if(company.role==='Admin'){
        const brand=await sql('SELECT logo,enabled FROM ow_report_brand WHERE company=?',company.id).first()
        company.pdf=!!brand?.enabled
        company.logo=brand?.logo||''
        for(const site of sites.filter(s=>s.companyId===company.id)){
          const record=await sql('SELECT body FROM ow_properties WHERE company=? AND site=?',company.id,site.site).first()
          site.property=JSON.parse(record?.body||'{}')
          site.address=(await sql('SELECT address FROM ow_report_site WHERE site=?',site.site).first())?.address||''
        }
      }
      return reply({name:a.name,sites,pending,owner,companies,mailTest:owner&&env.ONWATCH_OWNER_TEST==='yes'})
    }
    if(op==='transfer'){
      check(/^[a-zA-Z0-9_-]{43}$/.test(q.challenge))
      const code=crypto.randomUUID().replaceAll('-','').slice(0,20)
      await db.batch([sql('DELETE FROM ow_pair WHERE account=?',a.id),sql('INSERT INTO ow_pair VALUES(?,?,?,?)',await hash(code),a.id,now+300000,q.challenge)])
      return reply({code})
    }
    if(op==='revoke'){
      await db.batch([sql('DELETE FROM ow_mobile WHERE member IN (SELECT member FROM ow_links WHERE account=?)',a.id),sql('DELETE FROM ow_pair WHERE account=?',a.id)])
      return reply({})
    }
    if(op==='open'){
      const member=await sql('SELECT m.id,m.digest FROM ow_members m JOIN ow_links l ON m.id=l.member WHERE m.enabled=1 AND l.account=? AND m.id=?',a.id,q.id).first()
      check(member)
      return await remember(request,env,member,reply({}))
    }
    if(op==='assignSite'){
      const target=await sql("SELECT m.site,cs.company FROM ow_links l JOIN ow_members m ON m.id=l.member LEFT JOIN ow_company_sites cs ON cs.site=m.site WHERE l.account=? AND m.id=? AND m.enabled=1 AND m.role='Site manager'",a.id,q.target).first()
      const source=await sql("SELECT m.site,cs.company FROM ow_links l JOIN ow_members m ON m.id=l.member LEFT JOIN ow_company_sites cs ON cs.site=m.site WHERE l.account=? AND m.id=? AND m.enabled=1 AND m.role='Site manager'",a.id,q.source).first()
      check(target&&source&&source.site!==target.site)
      check((!source.company&&!target.company)||source.company===target.company,403,'Select another site in the same company.')
      const employee=await sql('SELECT m.name,l.account FROM ow_members m JOIN ow_links l ON l.member=m.id WHERE m.site=? AND m.id=? AND m.enabled=1',source.site,q.member).first()
      check(employee,400,'The employee must have a linked OnWatch account.')
      const id=crypto.randomUUID()
      const manager="SELECT 1 FROM ow_links l JOIN ow_members m ON m.id=l.member WHERE l.account=? AND m.id=? AND m.enabled=1 AND m.role='Site manager'"
      const result=await db.batch([
        sql("INSERT INTO ow_members SELECT ?,?,?,?,'Guard','[]',1 WHERE EXISTS ("+manager+") AND EXISTS ("+manager+") AND EXISTS (SELECT 1 FROM ow_links l JOIN ow_members m ON m.id=l.member WHERE l.account=? AND m.id=? AND m.enabled=1)",
          id,target.site,employee.name,await hash(random()),a.id,q.source,a.id,q.target,employee.account,q.member),
        sql('INSERT INTO ow_links SELECT ?,site,id FROM ow_members WHERE id=?',employee.account,id),
        sql('UPDATE ow_versions SET version=version+1 WHERE site=? AND EXISTS (SELECT 1 FROM ow_members WHERE id=?)',target.site,id)
      ])
      check(result[0].meta.changes)
      return reply({})
    }
    if(op==='claim'){
      const member=await sql('SELECT m.id,m.site,o.email FROM ow_members m LEFT JOIN ow_owner_links o ON o.member=m.id WHERE m.digest=? AND m.enabled=1',await hash(q.key)).first()
      if(member?.email)check(owner&&member.email===a.email)
      check(member)
      await db.batch([sql('INSERT INTO ow_links VALUES(?,?,?)',a.id,member.site,member.id)])
    }else if(op==='create'){
      const legacy=owner&&['Block 23','CityScape'].includes(q.site)&&!q.org&&!q.company
      check(text(q.site,55)&&!q.site.includes('/'),400)
      let company=q.company?await companyAccess(q.company):null
      const compatibility=legacy||(!q.company&&text(q.org,55)&&!q.org.includes('/'))
      check(company?.role==='Admin'||compatibility,403,'Set up a company or ask a company admin to create this site.')
      const companyWrites=[]
      if(!company){
        const name=legacy?'IPSA Security Services':q.org.trim()
        const owned=await sql("SELECT c.id,c.name FROM ow_companies c JOIN ow_company_accounts ca ON ca.company=c.id WHERE ca.account=? AND ca.role='Admin' AND c.name=? COLLATE NOCASE",a.id,name).first()
        company=owned||{id:legacy?'legacy-ipsa':crypto.randomUUID(),name}
        if(!owned)companyWrites.push(
          sql('INSERT INTO ow_companies VALUES(?,?,?,NULL) ON CONFLICT DO NOTHING',company.id,name,''),
          sql("INSERT INTO ow_company_accounts VALUES(?,?,'Admin') ON CONFLICT DO NOTHING",company.id,a.id))
      }
      const label=q.site.trim()
      const site=legacy?label:company.name+' / '+label
      const m=legacy&&await sql("SELECT m.id FROM ow_members m JOIN ow_owner_links o ON o.member=m.id WHERE m.site=? AND o.email=? AND m.enabled=1 AND m.role='Site manager'",site,a.email).first()
      const id=m?.id||crypto.randomUUID()
      await db.batch([...companyWrites,...(m?[]:[
        sql('INSERT INTO ow_versions VALUES (?,0)',site),
        sql("INSERT INTO ow_members VALUES(?,?,?,?,'Site manager',?,1)",id,site,a.name,await hash(random()),JSON.stringify(['analytics','reports','review','patrol','schedule','operations'])),
        ...(legacy?[sql('INSERT INTO ow_owner_links VALUES(?,?)',id,a.email)]:[])
      ]),
      sql('INSERT INTO ow_company_sites VALUES(?,?,?) ON CONFLICT DO NOTHING',site,company.id,label),
      sql('INSERT INTO ow_links VALUES(?,?,?)',a.id,site,id)])
    }else if(op==='join'){
      const code=String(q.code).trim().toUpperCase()
      const row=await sql('SELECT site FROM ow_codes WHERE code=?',code).first()
      check(row,400,'Check the site code.')
      const site=row.site
      check(!await sql('SELECT member FROM ow_links WHERE account=? AND site=?',a.id,site).first(),409,'Already linked. Contact your manager.')
      check(!await sql("SELECT id FROM ow_records WHERE kind='joinRequest' AND owner=? AND site=? AND json_extract(body,'$.status')='Pending'",a.id,site).first(),409,'Already pending.')
      if(/^[A-F0-9]{32}$/.test(code)){
        const fields=[q.first,q.last]
        check(fields.every(x=>typeof x==='string'&&x.trim()&&x.length<=45),400,'Enter first and last names using the invitation link.')
        const id=crypto.randomUUID()
        const batch=await db.batch([
          sql("INSERT INTO ow_members SELECT ?,site,?,?,'Guard','[]',1 FROM ow_codes WHERE site=? AND code=?",id,fields.map(x=>x.trim()).join(' '),await hash(random()),site,code),
          sql('INSERT INTO ow_links SELECT ?,site,id FROM ow_members WHERE id=?',a.id,id),
          sql('UPDATE ow_versions SET version=version+1 WHERE site=?',site)
        ])
        check(batch[0].meta.changes,409,'Invitation expired.')
        return reply({id})
      }
      const body=JSON.stringify({account:a.id,name:a.name,login:a.email||(a.login.includes('@')?a.login:'@'+a.login),status:'Pending'})
      const result=await db.batch([
        sql("INSERT INTO ow_records SELECT site,'joinRequest',?,?,?,? FROM ow_codes WHERE site=? AND code=? AND NOT EXISTS (SELECT 1 FROM ow_records WHERE site=? AND kind='joinRequest' AND owner=? AND json_extract(body,'$.status')='Pending')",crypto.randomUUID(),a.id,now,body,site,code,site,a.id),
        sql('UPDATE ow_versions SET version=version+1 WHERE site=?',site)
      ])
      check(result[0].meta.changes,409)
    }else check(false,400)
    return reply({})
  }catch(e){
    if((request.method==='GET'||applePost)&&!verifiedOwner&&request.headers.get('accept')?.includes('text/html')){
      return setCookie(redirect('/onwatch/sites/?signin=retry'),stateCookie,'',0)
    }
    if(/constraint/i.test(String(e)))return reply({error:'Already linked or in use. Check your sites.'},409)
    return reply({error:e.status?e.message:'Account service unavailable.'},e.status||503)
  }
}
