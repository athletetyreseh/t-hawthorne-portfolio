import {plans,price,extraRate} from '../front/plans.js'

const $=s=>document.querySelector(s)
const status=$('#status'),company=$('#company'),plan=$('#plan'),cycle=$('#cycle')
const params=new URLSearchParams(location.search)
const chosen=params.has('plan')?params:new URLSearchParams(sessionStorage.getItem('owPlan')||'')
sessionStorage.removeItem('owPlan')
const money=(amount,period)=>'$'+amount.toLocaleString('en-US')+' USD / '+(period==='annual'?'year':'month')
const staff=$('#staff')
const describe=r=>(r.staff?r.staff+' staff · ':'')+plans.find(p=>p.id===r.plan).name+' · '+money(r.amount,r.cycle)
let current,account
async function api(op,fields={}){
  const response=await fetch('/onwatch/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...fields})})
  const data=await response.json()
  if(!response.ok)throw Error(data.error||'Could not save. Try again.')
  return data
}
async function run(action){
  const controls=document.querySelectorAll('main input, main button, main select')
  controls.forEach(c=>c.disabled=true)
  status.textContent=''
  try{await action()}
  catch(e){status.textContent=e.message||'Unable to reach OnWatch. Try again.'}
  finally{
    controls.forEach(c=>c.disabled=false)
    if(!$('#billing').hidden && current===undefined)$('#submit').disabled=true
  }
}
function summary(){
  const item=plans.find(p=>p.id===plan.value)
  const count=staff.valueAsNumber
  const extra=Math.max(0,count-item.included)
  $('#submit').disabled=!staff.validity.valid
  $('#capacity').textContent=item.capacity+' included'+(extra?' + '+extra+' extra at $'+extraRate+'/month each':'')
  if(!staff.validity.valid){$('#overview').hidden=true;$('#total').textContent='Enter a whole number from 1 to 100,000';return}
  $('#overview').hidden=false
  $('#summaryPlan').textContent=item.name
  $('#summaryCost').textContent=money(price(item,cycle.value,count),cycle.value)
  $('#count').textContent=count+' staff'
  $('#additional').textContent=item.included+' included · '+extra+' additional'
  $('#total').textContent=money(price(item,cycle.value,count),cycle.value)
  $('#features').replaceChildren(...item.features.map(f=>{const li=document.createElement('li');li.textContent=f;return li}))
  return price(item,cycle.value,count)
}
for(const p of plans)plan.add(new Option(p.name,p.id))
function setChoice(id,period,count){
  plan.value=plans.some(p=>p.id===id)?id:'site'
  cycle.value=period==='annual'?'annual':'monthly'
  staff.value=Number(count)||plans.find(p=>p.id===plan.value).included
  summary()
}
setChoice(chosen.get('plan'),chosen.get('cycle'),chosen.get('staff'))
staff.oninput=plan.onchange=cycle.onchange=summary
for(const link of document.querySelectorAll('#auth a'))link.onclick=()=>{
  sessionStorage.setItem('owPlan',new URLSearchParams({staff:staff.valueAsNumber,plan:plan.value,cycle:cycle.value}))
  sessionStorage.setItem('owBillingReturn',String(Date.now()+900000))
}
async function load(keep=false){
  current=undefined
  $('#current').hidden=true
  $('#email').value=''
  $('#usage').hidden=true
  const {request,usage}=await api('billing',{company:company.value})
  $('#usage').textContent=usage.sites+' sites   ·   '+usage.active+' active staff   ·   '+(usage.total-usage.active)+' inactive   ·   '+usage.total+' total staff'
  $('#usage').hidden=false
  current=request||null
  const active=current&&current.status!=='withdrawn'
  $('#submit').textContent=active?'Update request':'Request plan'
  if(!keep)setChoice(active?current.plan:'site',active?current.cycle:'monthly',active?current.staff:null)
  if(active){
    $('#current').hidden=false
    $('#current strong').textContent=current.status==='pending'?'Pending review':'Reviewed'
    $('#current p').textContent=describe(current)+' · '+current.email
    $('#email').value=current.email
  }
}
async function queue(){
  if(!account.owner)return
  const {inquiries}=await api('salesQueue')
  $('#sales').hidden=false
  $('#sales div').textContent=inquiries.length?'':'No inquiries yet.'
  for(const lead of inquiries){
    const row=document.createElement('p')
    row.style.overflowWrap='anywhere'
    row.textContent=[new Date(lead.created).toLocaleString(),lead.company,lead.name,lead.email,lead.message].filter(Boolean).join(' · ')
    $('#sales div').append(row)
  }
  const {requests}=await api('billingQueue')
  $('#requests').hidden=false
  const items=$('#requests div')
  items.textContent=requests.length?'':'No requests yet.'
  for(const r of requests){
    const row=document.createElement('section')
    const name=document.createElement('strong')
    name.textContent=r.name+' · '+r.status
    const info=document.createElement('p')
    info.textContent=[describe(r),r.email,new Date(r.submitted).toLocaleString()].join(' · ')
    row.append(name,info)
    if(r.status==='pending'){
      const review=document.createElement('button')
      review.className='pill'
      review.textContent='Mark reviewed'
      review.onclick=()=>run(async()=>{
        await api('reviewBilling',{company:r.company,revision:r.revision})
        if(company.value===r.company)await load(true)
        await queue()
      })
      row.append(review)
    }
    items.append(row)
  }
}
company.onchange=()=>run(()=>load())
$('#setup').onsubmit=e=>{
  e.preventDefault()
  run(async()=>{
    const {id}=await api('createCompany',{name:e.target.elements.name.value.trim(),address:''})
    company.add(new Option(e.target.elements.name.value,id,true,true))
    $('#setup').hidden=true
    $('#billing').hidden=false
    await load(true)
  })
}
async function submit(withdraw){
  if(current===undefined||(!withdraw&&!staff.reportValidity()))return
  await api(withdraw?'withdrawPlan':'requestPlan',{company:company.value,revision:current?.revision||'',
    staff:staff.valueAsNumber,plan:plan.value,cycle:cycle.value,email:$('#email').value.trim(),amount:summary()})
  await load(true)
  status.textContent=withdraw?'Request withdrawn.':'Request saved for review. No payment has been taken.'
  await queue()
  status.scrollIntoView({block:'center'})
}
$('#billing').onsubmit=e=>{e.preventDefault();run(()=>submit(false))}
$('#withdraw').onclick=()=>{if(confirm('Withdraw this company’s plan request?'))run(()=>submit(true))}
run(async()=>{
  account=await api('list')
  $('#layout').hidden=false
  if(!account.name){$('#auth').hidden=false;return}
  $('#account').textContent=account.name
  for(const c of account.companies.filter(c=>c.role==='Admin'))company.add(new Option(c.name,c.id,false,c.id===params.get('company')))
  if(company.length){
    $('#billing').hidden=false
    await load(chosen.has('plan'))
  }else $('#setup').hidden=false
  await queue()
  if(location.hash==='#requests'&&account.owner)$('#requests').scrollIntoView()
})
