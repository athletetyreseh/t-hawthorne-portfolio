function scheduleOverview(){
 const site=data.site,manager=data.operationsView?data.operationsView==='manager':data.rights.includes('schedule')
 const photos={'block 23':'block-23.jpg','cityscape':'cityscape.jpg'}
 const photo=photos[String(site).trim().toLowerCase()]
 if(photo){
   const banner=el(main,'div')
   banner.className='scheduleSiteBanner'
   const image=el(banner,'img')
   image.src='/onwatch/'+photo
   image.alt=''
   el(banner,'strong',site)
 }
 const layout=el(main,'div');layout.className='scheduleChoices'
 function choice(title,href,path,label){
   const a=el(layout,'a');a.href=href
   if(!data.operationsView){
     a.href='#schedule'
     a.onclick=e=>{
       e.preventDefault()
       siteScheduleMode=href.endsWith('officers/')?'officer':'manager'
       rosterView={owner:data.id}
       draw()
     }
   }else a.onclick=e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();openSchedulePane(href)}
   a.onpointerdown=a.onpointerenter=a.onfocus=()=>prepareSchedule(href)
   const head=el(a,'div')
   head.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
   el(head,'strong',title)
   const content=el(a,'section','Loading schedule…')
   el(a,'footer',label+'  →')
   return content
 }
 const officer=choice('Officer schedule','/onwatch/scheduler/officers/','M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M7 14H10M14 14H17M7 17H10','View schedule')
 const grid=manager&&choice('Operations scheduler','/onwatch/scheduler/','M10 4H3V21H20V14M8 16L9 12L19 2L22 5L12 15ZM16 5L19 8','Open scheduler')
 if(!data.operationsView){
   const plan=data.masterSchedule
   for(const card of [officer,grid].filter(Boolean)){
     card.textContent=''
     if(!plan?.shifts.length){
       card.textContent=card===grid?'Set up posts, shift times and guards for '+site+'.':'No shifts published yet.'
       continue
     }
     el(card,'small','Today · '+site)
     const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Phoenix'})
     for(const shift of plan.shifts.slice(0,4)){
       const row=el(card,'div')
       const who=scheduledPerson(plan,shift,today)
       el(row,'b',card===grid?shift.label:who?.name||'Open')
       el(row,'span',card===grid?who?.name||'Open':shift.label)
       el(row,'small',shift.start+' – '+shift.end)
     }
   }
   return
 }
 let revision,busy=false
 const fmt=t=>String(t||'').replace(/^(\d{2})(\d{2})$/,'$1:$2')
 const day=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
 const label=d=>new Date(d).toLocaleDateString('en-US',{weekday:'short',day:'numeric',timeZone:'UTC'})
 async function refresh(){
   if(!layout.isConnected){clearInterval(timer);return}
   if(document.hidden||busy)return
   busy=true
   try{
     const read=async tail=>{
       const response=await fetch('/officer-schedule/api'+tail,{cache:'no-store'})
       if(!response.ok)throw Error()
       return response.json()
     }
     const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Phoenix'})
     if(revision&&revision===date+':'+(await read('?summary=1')).revision)return
     const payload=await read(''),schedule=payload.schedule
     if(!layout.isConnected)return
     const dates=[0,1,2].map(n=>day(date,n))
     const rows=(schedule?.rows||[]).filter(r=>r.site.toLowerCase()===site.toLowerCase())
     function assignment(r,d){
       const start=day(d,-((new Date(d).getUTCDay()+6)%7))
       const hidden=schedule.hiddenRowsByScope?.[start]||{}
       if(r.scope==='history-only'||r.deletedWeeks?.includes(start)||r.hiddenWeeks?.includes(start)||hidden[r.id]||hidden[[r.site,r.shiftName,r.post,r.shiftCode,r.typeNum].join('|')]||
       r.scope==='master-only'&&!r.rolloverWeeks?.includes(start)||r.scope==='working-week'&&r.weekStart!==start)return
       const a=r.assignments?.[d]
       if(a&&!['blank','blocked'].includes(a.status)&&(a.name||a.status==='open'))return a
     }
     const active=rows.filter(r=>dates.some(d=>assignment(r,d)))
     officer.replaceChildren()
     const shifts=dates.flatMap(d=>active.map(r=>({d,r,a:assignment(r,d)})).filter(x=>x.a).sort((x,y)=>String(x.a.start).localeCompare(String(y.a.start))))
     for(const {d,r,a} of shifts.slice(0,3)){
       const line=el(officer,'div')
       el(line,'small',label(d))
       const detail=el(line,'div')
       el(detail,'b',a.status==='open'?'Open shift':a.name)
       el(detail,'small',r.post+' · '+(a.status==='assigned'?r.shiftName:a.status))
       el(line,'span',a.start&&a.end?fmt(a.start)+' – '+fmt(a.end):r.time)
     }
     if(!shifts.length)el(officer,'small','No shifts in the next three days.')
     if(grid){
       grid.replaceChildren()
       if(!active.length)el(grid,'small','No shifts in the next three days.')
       else{
         const table=el(grid,'table'),head=el(table,'tr')
         el(head,'th','Post')
         for(const d of dates)el(head,'th',label(d))
         for(const r of active.slice(0,4)){
           const tr=el(table,'tr');el(tr,'th',r.post)
           for(const d of dates){
             const a=assignment(r,d)
             const cell=el(tr,'td',a?.status==='open'?'Open':a?.name||'—')
             if(a?.status==='open')cell.className='vacant'
           }
         }
       }
     }
     revision=date+':'+payload.revision
   }catch{
     revision=null
     for(const panel of [grid,officer])if(panel)panel.textContent='Preview unavailable. Open the full schedule or try again shortly.'
   }finally{busy=false}
 }
 const timer=setInterval(refresh,15000)
 refresh()
}

function closeSchedulePane(){
 document.querySelector('.restoreProfile')?.remove()
 document.querySelector('.collapseProfile')?.remove()
 document.body.classList.remove('compactSchedule','schedule-open')
 document.querySelectorAll('.schedule-pane').forEach(p=>p.remove())
}
function prepareSchedule(path){
 const officer=path==='/onwatch/scheduler/officers/'
 if(!data.operationsView||!officer&&(path!=='/onwatch/scheduler/'||data.operationsView!=='manager'))return
 const id=officer?'viewRoster':'editRoster'
 if(document.getElementById(id))return document.getElementById(id)
 const pane=el(document.body,'div');pane.id=id;pane.className='schedule-pane';pane.hidden=true
 const frame=el(pane,'iframe')
 frame.title=officer?'Officer schedule':'Operations scheduler'
 frame.src=path+'?workspace=1'
 frame.onload=()=>{
   if(frame.contentWindow.location.pathname!==path){
     pane.replaceChildren();el(pane,'p','Schedule unavailable. Check your site access and try again.')
   }
 }
 return pane
}
function openSchedulePane(path){
 const pane=prepareSchedule(path)
 if(!pane)return
 const title=main.querySelector('.appTitle')
 const officer=path.endsWith('officers/')
 if(!title)return
 document.querySelectorAll('.schedule-pane').forEach(p=>p.hidden=p!==pane)
 title.querySelector('h2').textContent=officer?'Officer schedule':'Operations scheduler'
 title.querySelector('button').onclick=()=>draw()
 title.querySelector('.swap-roster')?.remove()
 if(data.operationsView==='manager')button(title,officer?'Manage':'Officer schedule',()=>openSchedulePane(officer?'/onwatch/scheduler/':'/onwatch/scheduler/officers/')).className='swap-roster'
 document.body.classList.add('schedule-open')
 window.scrollTo(0,0)
 const fit=()=>{
   if(pane.hidden||!pane.isConnected)return
   pane.style.top=(title.getBoundingClientRect().bottom+8)+'px'
   pane.style.bottom=Math.max(0,innerHeight-nav.getBoundingClientRect().top)+'px'
 }
 scheduleProfile(fit)
 fit()
 const watch=new ResizeObserver(()=>{if(!pane.isConnected||pane.hidden)watch.disconnect();else fit()})
 watch.observe(title);watch.observe(nav);watch.observe(document.documentElement)
}

function scheduleProfile(fit=()=>{}){
 const avatar=document.querySelector('body>header .site-avatar')
 if(!avatar)return
 const collapse=button(main.querySelector('.appTitle'),'⌃',()=>toggle(true))
 collapse.className='collapseProfile'
 collapse.setAttribute('aria-label','Collapse profile bar')
 const restore=button(document.body,'',()=>toggle(false))
 restore.setAttribute('aria-label','Expand profile bar')
 restore.className='restoreProfile'
 restore.append(avatar.cloneNode(true))
 restore.firstChild.inert=true
 function toggle(small){
   document.body.classList.toggle('compactSchedule',small)
   fit()
 }
}
