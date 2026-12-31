function scheduleOverview(){
 const site=data.site,manager=data.operationsView==='manager'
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
   const head=el(a,'div')
   head.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
   el(head,'strong',title)
   const content=el(a,'section','Loading schedule…')
   el(a,'footer',label+'  →')
   return content
 }
 const officer=choice('Officer schedule','/onwatch/scheduler/officers/','M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M7 14H10M14 14H17M7 17H10','View schedule')
 const grid=manager&&choice('Operations scheduler','/onwatch/scheduler/','M10 4H3V21H20V14M8 16L9 12L19 2L22 5L12 15ZM16 5L19 8','Open scheduler')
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
