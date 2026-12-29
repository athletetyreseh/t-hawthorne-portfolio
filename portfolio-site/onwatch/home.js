let expandedApps=false
function homeHeader(change){
 const header=$('header')
 header.querySelector('.site-avatar')?.remove()
 header.querySelector('.shift-action')?.remove()
 const avatar=button(header,initials(data.name),()=>change('Profile'))
 avatar.className='site-avatar'
 avatar.setAttribute('aria-label','My profile')
 if(data.profile?.photo){
   avatar.replaceChildren()
   el(avatar,'img').src=data.profile.photo
 }
 header.prepend(avatar)
 header.querySelector('h1').textContent=data.site
 const on=data.lastClock?.value.startsWith('Clocked in')
 const clock=button(header,on?'Clock out':'Clock in',()=>{
   if(confirm((on?'Clock out of ':'Clock in at ')+data.site+' now?'))
     api({op:'clock',in:!on,id:crypto.randomUUID(),previous:data.lastClock?.id||''})
 })
 clock.className='shift-action'
 clock.title=data.lastClock?.value||'Off shift'
 header.insertBefore(clock,$('#gear'))
}
function initials(name){
 return String(name||'?').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()
}
function homeDashboard(tabs,change){
 const launch=el(main,'section')
 launch.className='home-launch'
 const head=el(launch,'div')
 head.className='card-title'
 el(head,'h2','Apps')
 const expand=button(head,'',()=>{expandedApps=!expandedApps;arrange()})
 expand.setAttribute('aria-label','Expand or collapse apps')
 const rail=el(launch,'div')
 function arrange(){
   rail.className=expandedApps?'launch-grid expanded':'launch-grid orbit'
   expand.textContent=expandedApps?'↙':'↗'
   expand.setAttribute('aria-expanded',expandedApps)
   curve()
 }
 function curve(){
   const center=rail.clientWidth/2
   for(const item of rail.children){
     const distance=Math.min(1,Math.abs(item.offsetLeft+item.offsetWidth/2-rail.scrollLeft-center)/Math.max(1,center))
     item.style.transform=expandedApps?'':'translateY('+Math.round(20*distance*distance)+'px) scale('+(1-distance*.22)+')'
   }
 }
 const apps=new Set(['Equipment','Schedule','Pass-down','Patrols','Reports','My reports','LifeOps',...boardTabs,...tabs,'Settings'])
 for(const t of apps){
   if(t==='Home'||!(tabs.includes(t)||boardTabs.includes(t)||t==='Settings'))continue
   appButton(rail,t,appNames[t]||t,()=>change(t))
 }
 arrange()
 rail.onscroll=curve
 const observer=new ResizeObserver(()=>{if(rail.isConnected)curve();else observer.disconnect()})
 observer.observe(rail)
 const metrics=el(main,'section')
 metrics.className='metrics'
 const today=data.today||{}
 for(const [title,value,target] of [['Scans',today.scans,'Activity'],['Reports',today.reports,tabs.includes('Reports')?'Reports':'My reports'],['Time entries',today.hours,'Activity'],['On duty',data.duty.length,'Activity']]){
   const card=appButton(metrics,target,title,()=>change(target))
   el(card,'strong',value??'–')
 }
 metrics.setAttribute('aria-label','Today in Phoenix')
 const boards=el(main,'section')
 boards.className='boards'
 function panel(title,target){
   const card=el(boards,'section')
   const heading=button(card,title,()=>change(target))
   heading.className='card-title'
   el(heading,'span','↗')
   return card
 }
 function row(card,name,message,time,target,photo){
   const line=button(card,'',()=>change(target))
   line.className='board-item'
   const avatar=el(line,'span',initials(name))
   avatar.className='site-avatar'
   if(photo){avatar.replaceChildren();el(avatar,'img').src=photo}
   const copy=el(line,'div')
   el(copy,'strong',name)
   if(time)el(copy,'small',new Date(time).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Phoenix'}))
   el(copy,'p',message)
 }
 const notes=panel('Pass-down','Pass-down')
 for(const p of data.tools.passdowns.slice(-6).reverse())
   row(notes,p.owner,p.text,p.stamp,'Pass-down',data.duty.find(person=>person.name===p.owner)?.photo)
 if(!data.tools.passdowns.length)el(notes,'p','No shift notes yet')
 const live=panel('Live site activity','Activity')
 for(const [,time,name,kind,text] of data.activity.slice(0,5))
   row(live,name,kind==='scans'?'Scanned · '+text:text,time,'Activity')
 if(!data.activity.length)el(live,'p','No activity yet')
 const team=panel('Team announcements','Team')
 if(data.joins?.length)button(team,'●  '+data.joins.length+' pending site requests',()=>change('Team'))
 for(const n of (data.tools.notices||[]).slice(-3).reverse())row(team,n.name,n.details,n.stamp,'Team')
 if(!data.tools.notices?.length)el(team,'p','No announcements yet')
 const visitors=data.tools.visitors.filter(v=>!v.departed)
 const list=panel('Visitors · '+visitors.length,'Visitors')
 for(const v of visitors.slice(-3).reverse())row(list,v.name,'Checked in',v.arrived,'Visitors')
 if(!visitors.length)el(list,'p','No visitors on site')
}
