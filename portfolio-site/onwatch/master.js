let rosterView={}
let siteScheduleMode=''
function scheduledPerson(plan,shift,date){
 const day=((Date.parse(date)-Date.parse(plan.anchor))/86400000%7+7)%7
 const key=shift.id+'/'
 const id=plan.cells[key+date]??plan.cells[key+day]
 return plan.people.find(person=>person.id===id)
}
function masterPlanner(manage=true){
 const edit=manage&&data.rights.includes('schedule'),stored=data.masterSchedule
 if(!stored&&!edit){el(main,'p','No master schedule published yet.');return}
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Phoenix'})
 if(rosterView.owner!==data.id)rosterView={owner:data.id,date:today}
 const v=rosterView
 v.date ||= today
 const plan=structuredClone(stored||{job:'',label:data.site,anchor:today,cycle:14,people:[],shifts:[],cells:{}})
 const box=el(main,'section');box.className='owRoster'
 const date=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
 const uid=()=>crypto.randomUUID()
 function field(parent,label,value,type='text'){
   const x=input(parent,label,null,value);x.type=type;x.required=true;x.maxLength=100;return x
 }
 function save(){api({op:'masterSchedule',previous:stored?.revision||'',plan})}
 function setup(){
   editing=true;box.replaceChildren()
   const f=el(box,'form')
   el(f,'h3',stored?'Schedule settings':'Set up your schedule')
   const row=el(f,'div');row.className='row'
   const job=field(row,'Job number',plan.job),site=field(row,'Site name',plan.label)
   job.maxLength=60
   const start=field(row,'First day of pay period',plan.anchor,'date')
   const cycle=input(row,'Pay cycle',['7 days','14 days','28 days'],plan.cycle+' days')
   el(f,'p','The master week repeats from this weekday. Changes apply to everyone at this site.')
   if(stored)start.readOnly=true
   el(f,'h3','Shifts')
   const shifts=el(f,'div'),rows=[]
   function addShift(s={id:uid(),label:'',start:'',end:''}){
     const r=el(shifts,'div');r.className='row'
     const label=field(r,'Post or shift',s.label),a=field(r,'Start',s.start,'time'),b=field(r,'End',s.end,'time')
     rows.push(()=>r.isConnected?{id:s.id,label:label.value,start:a.value,end:b.value}:null)
     if(!Object.keys(plan.cells).some(k=>k.startsWith(s.id+'/')))button(r,'Remove',()=>r.remove())
   }
   plan.shifts.forEach(addShift)
   if(!plan.shifts.length)addShift()
   button(f,'＋ Add shift',()=>addShift())
   el(f,'h3','Guards')
   const people=el(f,'div'),guards=[]
   function addPerson(p={id:uid(),name:''}){
     const r=el(people,'div');r.className='row'
     const link=input(r,'Link profile',['No linked account'])
     link.options[0].value=''
     for(const m of data.rosterMembers)el(link,'option',m.name+' · '+m.id.slice(-4)).value=m.id
     link.value=p.member||''
     const name=field(r,'Display name',p.name)
     link.onchange=()=>{if(link.value)name.value=data.rosterMembers.find(m=>m.id===link.value).name}
     guards.push(()=>r.isConnected?{id:p.id,name:name.value,member:link.value}:null)
     if(!Object.values(plan.cells).includes(p.id))button(r,'Remove',()=>r.remove())
   }
   plan.people.forEach(addPerson)
   if(!plan.people.length)addPerson()
   button(f,'＋ Add guard',()=>addPerson())
   const msg=el(f,'p');msg.role='alert'
   const submit=el(f,'button',stored?'Save changes':'Save and open master');submit.className='primary'
   if(stored)button(f,'Cancel',()=>{editing=false;draw()})
   f.onsubmit=e=>{
     e.preventDefault()
     const shifts=rows.map(fn=>fn()).filter(Boolean),people=guards.map(fn=>fn()).filter(Boolean)
     if(shifts.some(s=>s.start===s.end)){msg.textContent='Choose different start and end times.';return}
     const ids=people.map(p=>p.member).filter(Boolean)
     if(new Set(ids).size!==ids.length){msg.textContent='Link each profile only once.';return}
     Object.assign(plan,{job:job.value,label:site.value,anchor:start.value,cycle:parseInt(cycle.value),shifts,people})
     if(!stored)v.master=true
     save()
   }
 }
 if(!stored){setup();return}
 const master=edit&&v.master
 const period=date(v.date,-((Math.round((Date.parse(v.date)-Date.parse(plan.anchor))/86400000)%plan.cycle+plan.cycle)%plan.cycle))
 const span=edit?plan.cycle:v.daily?1:7
 const first=master?plan.anchor:edit?period:v.daily?v.date:date(v.date,-((new Date(v.date).getUTCDay()+6)%7))
 box.classList.toggle('master',!!master)
 el(box,'h3',plan.label+' · Job '+plan.job)
 const menu=el(box,'div');menu.className='row'
 if(edit){
   for(const [name,mode] of [['Working schedule',false],['Master week',true]]){
     const option=button(menu,name,()=>{v.master=mode;draw()})
     option.setAttribute('aria-pressed',String(!!master===mode))
   }
   button(menu,'Schedule settings',setup)
 }
 if(!edit){
   for(const label of ['Week','Day']){
     const mode=button(menu,label,()=>{v.daily=label==='Day';draw()})
     mode.setAttribute('aria-pressed',String(!!v.daily===(label==='Day')))
   }
 }
 if(!master){
   for(const [label,n] of [['‹ Previous',-1],['Today',0],['Next ›',1]])button(menu,label,()=>{v.date=n?date(first,n*span):today;draw()})
 }
 el(box,'p',master?'Master week · Repeats weekly':first+' – '+date(first,span-1)+' · Phoenix time')
 if(edit)el(box,'small',master?'Each assignment publishes immediately. Dated exceptions stay in place.':'Change a cell for this date only. ↺ restores the master assignment.')
 const frame=el(box,'div');frame.className='rosterScroll'
 const grid=el(frame,'table'),head=el(grid,'tr')
 grid.style.zoom=v.zoom||1
 scheduleZoom(box,v.zoom||1,value=>{grid.style.zoom=v.zoom=value},()=>frame)
 el(head,'th','Post description')
 const days=Array.from({length:master?7:span},(_,i)=>date(first,i))
 for(const d of days)el(head,'th',new Date(d).toLocaleDateString('en-US',{weekday:'short',...master?{}:{month:'short',day:'numeric'},timeZone:'UTC'}))
 const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
 for(const s of plan.shifts){
   const tr=el(grid,'tr'),h=el(tr,'th',s.label)
   const hour=Number(s.start.slice(0,2))
   tr.dataset.band=hour>=6&&hour<14?'first':hour>=14&&hour<22?'second':'third'
   el(h,'small',s.start+' – '+s.end)
   for(const [i,d] of days.entries()){
     const base=s.id+'/'+(i%7),key=master?base:s.id+'/'+d
     const person=master?plan.people.find(p=>p.id===plan.cells[base]):scheduledPerson(plan,s,d)
     const td=el(tr,'td');td.className=person?person.mine?'mine':'assigned':'open'
     el(td,'small',+(((mins(s.end)-mins(s.start)+1440)%1440)/60).toFixed(2)+'h')
     if(!edit){el(td,'span',person?.name||'Open');continue}
     const x=el(td,'select');x.setAttribute('aria-label',s.label+' '+d)
     if(!master)el(x,'option','↺ Master').value='reset'
     el(x,'option','Open').value=''
     for(const p of plan.people)el(x,'option',[p.name,data.rosterTitles?.[p.member]].filter(Boolean).join(' · ')).value=p.id
     x.value=person?.id||''
     if(!master&&Object.hasOwn(plan.cells,key))td.classList.add('exception')
     x.onchange=()=>{if(x.value==='reset')delete plan.cells[key];else plan.cells[key]=x.value;save()}
   }
 }
 if(!plan.shifts.length)el(box,'p','Add your shifts in Schedule settings.')
}
