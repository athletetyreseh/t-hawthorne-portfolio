import {plans,price} from '../../portfolio-site/onwatch/front/plans.js'
import {reply} from './onwatch.js'

// A price request does not grant access or create a paid subscription.
export async function billing({db,sql,list,companyAccess,check,owner,q,now}){
  if(q.op==='billingQueue'||q.op==='reviewBilling') check(owner)
  else check(typeof q.company==='string'&&(await companyAccess(q.company))?.role==='Admin')
  await db.batch([sql(`CREATE TABLE IF NOT EXISTS ow_plan_requests(
    company TEXT PRIMARY KEY, plan TEXT, cycle TEXT, amount INTEGER, email TEXT,
    status TEXT, submitted INTEGER, revision TEXT, staff INTEGER)`)])
  // Older installations may have requests from before the staff calculator.
  const verifyColumn=()=>sql('SELECT staff FROM ow_plan_requests LIMIT 0').first()
  try{await verifyColumn()}
  catch{
    try{await db.batch([sql('ALTER TABLE ow_plan_requests ADD COLUMN staff INTEGER')])}
    catch{await verifyColumn()} // Another request may have migrated it first.
  }
  if(q.op==='billingQueue'){
    return reply({requests:await list(sql(`SELECT r.*,c.name FROM ow_plan_requests r
      JOIN ow_companies c ON c.id=r.company WHERE r.status!='withdrawn'
      ORDER BY r.status, r.submitted DESC`))})
  }
  if(q.op==='billing'){
    const usage=await sql(`SELECT COUNT(DISTINCT s.site) AS sites,
      COUNT(DISTINCT CASE WHEN m.enabled=1 THEN COALESCE(l.account,m.id) END) AS active,
      COUNT(DISTINCT COALESCE(l.account,m.id)) AS total
      FROM ow_company_sites s LEFT JOIN ow_members m ON m.site=s.site
      LEFT JOIN ow_links l ON l.member=m.id WHERE s.company=?`,q.company).first()
    return reply({usage,request:await sql('SELECT * FROM ow_plan_requests WHERE company=?',q.company).first()})
  }
  check(typeof q.revision==='string'&&typeof q.company==='string',400)
  const revision=crypto.randomUUID()
  let statement
  if(q.op==='requestPlan'){
    const plan=plans.find(p=>p.id===q.plan)
    check(plan&&['monthly','annual'].includes(q.cycle),400,'Choose a plan and billing cycle.')
    check(typeof q.email==='string'&&q.email.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(q.email),400,'Enter a billing email address.')
    const staff=q.staff??plan.included
    check(Number.isInteger(staff)&&staff>=1&&staff<=100000,400,'Enter a valid staff count.')
    const amount=price(plan,q.cycle,staff)
    check(q.amount===amount,409,'The price changed. Refresh to review the current price.')
    const fields=[plan.id,q.cycle,amount,q.email,staff,now,revision,q.company]
    statement=q.revision
      ?sql("UPDATE ow_plan_requests SET plan=?,cycle=?,amount=?,email=?,staff=?,status='pending',submitted=?,revision=? WHERE company=? AND revision=?",...fields,q.revision)
      :sql("INSERT OR IGNORE INTO ow_plan_requests(plan,cycle,amount,email,staff,submitted,revision,company,status) VALUES(?,?,?,?,?,?,?,?,'pending')",...fields)
  }else if(q.op==='reviewBilling'){
    statement=sql("UPDATE ow_plan_requests SET status='reviewed',revision=? WHERE company=? AND revision=? AND status='pending'",revision,q.company,q.revision)
  }else{
    check(q.op==='withdrawPlan',400)
    statement=sql("UPDATE ow_plan_requests SET status='withdrawn',email='',revision=? WHERE company=? AND revision=? AND status!='withdrawn'",revision,q.company,q.revision)
  }
  const [result]=await db.batch([statement])
  check(result.meta.changes===1,409,'This request changed. Refresh before trying again.')
  return reply({revision})
}
