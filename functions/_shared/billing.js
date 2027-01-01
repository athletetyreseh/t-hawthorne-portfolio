import {plans,price} from '../../portfolio-site/onwatch/front/plans.js'
import {reply} from './onwatch.js'

// A price request does not grant access or create a paid subscription.
export async function billing({db,sql,list,companyAccess,check,owner,q,now}){
  if(q.op==='billingQueue'||q.op==='reviewBilling') check(owner)
  else check(typeof q.company==='string'&&(await companyAccess(q.company))?.role==='Admin')
  await db.batch([sql(`CREATE TABLE IF NOT EXISTS ow_plan_requests(
    company TEXT PRIMARY KEY, plan TEXT, cycle TEXT, amount INTEGER, email TEXT,
    status TEXT, submitted INTEGER, revision TEXT)`)])
  if(q.op==='billingQueue'){
    return reply({requests:await list(sql(`SELECT r.*,c.name FROM ow_plan_requests r
      JOIN ow_companies c ON c.id=r.company WHERE r.status!='withdrawn'
      ORDER BY r.status, r.submitted DESC`))})
  }
  if(q.op==='billing')return reply({request:await sql('SELECT * FROM ow_plan_requests WHERE company=?',q.company).first()})
  check(typeof q.revision==='string'&&typeof q.company==='string',400)
  const revision=crypto.randomUUID()
  let statement
  if(q.op==='requestPlan'){
    const plan=plans.find(p=>p.id===q.plan)
    check(plan&&['monthly','annual'].includes(q.cycle),400,'Choose a plan and billing cycle.')
    check(typeof q.email==='string'&&q.email.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(q.email),400,'Enter a billing email address.')
    const amount=price(plan,q.cycle)
    check(q.amount===amount,409,'The price changed. Refresh to review the current price.')
    const fields=[plan.id,q.cycle,amount,q.email,now,revision,q.company]
    statement=q.revision
      ?sql("UPDATE ow_plan_requests SET plan=?,cycle=?,amount=?,email=?,status='pending',submitted=?,revision=? WHERE company=? AND revision=?",...fields,q.revision)
      :sql("INSERT OR IGNORE INTO ow_plan_requests(plan,cycle,amount,email,submitted,revision,company,status) VALUES(?,?,?,?,?,?,?,'pending')",...fields)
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
