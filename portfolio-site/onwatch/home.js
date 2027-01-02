let expandedApps=false
function homeHeader(change){
 const header=$('header')
 header.querySelector('.site-avatar')?.remove()
 header.querySelector('.shift-action')?.remove()
 const avatar=button(header,initials(data.profile?.name||data.name),()=>change('Profile'))
 avatar.className='site-avatar'
 avatar.setAttribute('aria-label','My profile')
 if(data.profile?.photo){
   avatar.replaceChildren()
   el(avatar,'img').src=data.profile.photo
 }
 header.prepend(avatar)
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const brand=el(header,'div')
   header.querySelectorAll('.identity-flash').forEach(node=>node.remove())
   brand.className='identity-flash'
   brand.style.cssText='position:absolute;display:flex;align-items:center;gap:10px;font-size:26px;font-weight:700;pointer-events:none;visibility:hidden'
   brand.setAttribute('aria-hidden','true')
   const mark=el(brand,'img')
   mark.src='/onwatch/logo.png';mark.width=44;mark.height=44
   el(brand,'span','OnWatch')
   const reveal='inset(0 0% 0 0)',hidden='inset(0 100% 0 0)'
   const timing={duration:15000,iterations:Infinity}
   for(const node of [avatar,header.querySelector('h1')])node.animate({clipPath:[reveal,reveal,hidden,hidden,reveal],offset:[0,.78,.8,.97,1]},timing)
   brand.style.visibility='visible'
   brand.animate({clipPath:[hidden,hidden,reveal,reveal,hidden,hidden],offset:[0,.8,.82,.95,.97,1]},timing)
 }
 const title=header.querySelector('h1')
 title.replaceChildren()
 const siteButton=button(title,data.site,switchWorkspace)
 siteButton.className='site-picker'
 siteButton.setAttribute('aria-label','Change site · '+data.site)
 siteButton.insertAdjacentHTML('beforeend','<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.2-5.2L17.5 2.5a1.4 1.4 0 0 1 2 0l2 2a1.4 1.4 0 0 1 0 2L8.2 19.8 3 21ZM15 5l4 4"/></svg>')
 header.querySelector('a').hidden=true
 if(tab==='Profile')return
 const on=data.lastClock?.value.startsWith('Clocked in')
 const clock=button(header,on?'Clock out':'Clock in',()=>{
   const dialog=el(document.body,'dialog')
   dialog.className='report-editor timeEntry'
   dialog.onclose=()=>dialog.remove()
   el(dialog,'h2',(on?'Clock out · ':'Clock in · ')+data.site)
   el(dialog,'p','Phoenix time')
   const field=el(dialog,'input')
   const local=t=>new Date(t-7*3600000).toISOString().slice(0,16)
   field.type='datetime-local';field.value=local(Date.now());field.min=local(Date.now()-86400000+60000)
   field.setAttribute('aria-label','Shift time')
   let manual=false
   field.oninput=()=>manual=true
   el(dialog,'p','Edited times and punches outside your schedule go to your supervisor for review.')
   button(dialog,'Cancel',()=>dialog.close())
   button(dialog,on?'Clock out':'Clock in',()=>{
     const at=manual?Date.parse(field.value+'-07:00'):Date.now()
     field.setCustomValidity(!Number.isFinite(at)||at>Date.now()||at<Date.now()-86400000?'Choose a time in the last 24 hours.':'')
     if(!field.reportValidity())return
     dialog.close()
     api({op:'clock',in:!on,id:crypto.randomUUID(),previous:data.lastClock?.id||'',...(manual?{at}:{})})
   }).className='primary'
   dialog.showModal()
 })
 clock.className='shift-action'
 clock.title=data.lastClock?.value||'Off shift'
 clock.classList.toggle('off',!on)
 el(clock,'small',clock.title.replace(' · ',' at '))
 header.insertBefore(clock,$('#gear'))
}
function initials(name){
 return String(name||'?').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()
}
function activityDetails(who,kind,text){
 const legacy=kind==='scans'&&text.match(/^\[Officer\] ([^·]+) · (.+)$/)
 const message=legacy?legacy[2]:text
 const method=kind==='scans'?message.match(/ · (QR|NFC)$/)?.[1]:''
 return {who:legacy?legacy[1].trim():who,message,method}
}
function scanBadge(parent,method){
 if(!method)return
 const badge=el(parent,'span')
 const path=method==='NFC'
   ?'M11 6H28Q35 6 35 13V35Q35 42 28 42H11Q4 42 4 35V13Q4 6 11 6ZM12 33V15L27 33V15M39 18Q43 24 39 30M43 15Q49 24 43 33'
   :'M5 5H19V19H5ZM12 11V13M29 5H43V19H29ZM36 11V13M5 29H19V43H5ZM12 35V37M28 28H34V35H43V43M43 28H42M28 42H33'
 badge.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+path+'"/></svg>'
 badge.className='scan-method'
 badge.setAttribute('role','img')
 badge.setAttribute('aria-label',method+' scan')
 badge.title=method+' scan'
}
function homeDashboard(tabs,change){
 const launch=el(main,'section')
 launch.className='home-launch'
 const head=el(launch,'div')
 head.className='card-title'
 el(head,'h2','Apps')
 const expand=button(head,'',()=>{
   expandedApps=!expandedApps
   arrange()
   updateExpand()
 })
 function updateExpand(){
   expand.setAttribute('aria-label',expandedApps?'Collapse apps':'Expand apps')
   expand.setAttribute('aria-expanded',String(expandedApps))
   const path=expandedApps?'M21 3l-7 7m0-6v6h6M3 21l7-7m0 6v-6H4':'M14 3h7v7M21 3l-7 7M10 21H3v-7m0 7 7-7'
   expand.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="'+path+'"/></svg>'
 }
 updateExpand()

 const rail=el(launch,'div')
 let lastTime=0,offset=0,pausedUntil=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let held=false
 function slide(now){
   if(!rail.isConnected)return
   const elapsed=Math.min(50,now-lastTime)
   lastTime=now
   if(!expandedApps&&!reduced.matches&&!document.hidden&&!held&&!rail.matches(':focus-visible')&&!rail.querySelector(':focus-visible')&&!document.querySelector('dialog[open]')&&now>=pausedUntil&&rail.scrollWidth>rail.clientWidth){
     offset+=elapsed*.026
     const step=rail.children[1].offsetLeft-rail.firstChild.offsetLeft
     while(step>0&&offset>=step){
       rail.append(rail.firstChild)
       offset-=step
     }
     curve()
   }
   requestAnimationFrame(slide)
 }
 function release(){
   drag=null;held=false
   pausedUntil=performance.now()+1000
 }
 let drag,moved=false
 rail.addEventListener('click',e=>{
   if(moved&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
 },true)
 rail.oncontextmenu=e=>e.preventDefault()
 rail.ondragstart=e=>e.preventDefault()
 rail.addEventListener('pointerdown',e=>{
   moved=false;held=true
   if(e.pointerType!=='mouse'||![0,2].includes(e.button)||expandedApps||rail.children.length<2)return
   drag=e.clientX
 })
 rail.onpointermove=e=>{
   if(drag==null||!(e.buttons&3))return
   if(!moved&&Math.abs(e.clientX-drag)<5)return
   if(!moved)rail.setPointerCapture(e.pointerId)
   moved=true
   const step=rail.children[1].offsetLeft-rail.firstChild.offsetLeft
   if(step<=0)return
   offset+=drag-e.clientX;drag=e.clientX
   while(offset<0){rail.prepend(rail.lastChild);offset+=step}
   while(offset>=step){rail.append(rail.firstChild);offset-=step}
   curve()
 }
 rail.onlostpointercapture=release
 rail.addEventListener('pointerup',release,{passive:true})
 rail.addEventListener('pointerleave',()=>{if(held)release()})
 rail.addEventListener('pointercancel',release,{passive:true})
 rail.addEventListener('wheel',release,{passive:true})
 rail.addEventListener('touchend',release,{passive:true})
 requestAnimationFrame(slide)
 function arrange(){
   if(expandedApps)offset=0
   rail.className=expandedApps?'launch-grid expanded':'launch-grid orbit'
   curve()
 }
 function curve(){
   const center=rail.clientWidth/2
   for(const item of rail.children){
     const distance=Math.min(1,Math.abs(item.offsetLeft+item.offsetWidth/2-rail.scrollLeft-offset-center)/Math.max(1,center))
     item.style.transform=expandedApps?'':'translate3d('+(-offset)+'px,'+(20*distance*distance)+'px,0) scale('+(1-distance*.22)+')'
   }
 }

 const aliases={'Live activity':'Activity','Team board':'Team','Activity log':'Checkpoint history','Incident analytics':'Analytics','Team access':'Access'}
 const pins=(data.shortcuts?.pins||[]).map(pin=>pin==='Reports'&&!tabs.includes('Reports')?'My reports':aliases[pin]||pin)
 const apps=new Set(['Create report','Equipment','Schedule','Communications','Patrol','Patrols','Reports','My reports','LifeOps',...boardTabs,...tabs,'Settings'])
 for(const t of apps){
   if(t==='Pass-down'||t==='Team'||t==='Home'||t==='More'||t==='Patrols'||t==='Create report'||!(tabs.includes(t)||boardTabs.includes(t)||t==='Settings'))continue
   appButton(rail,t,appNames[t]||t,()=>change(t))
 }
 arrange()
 rail.onscroll=()=>{
   if(expandedApps)return
   if(!rail.scrollLeft)return
   offset+=rail.scrollLeft
   rail.scrollLeft=0
   curve()
 }
 const observer=new ResizeObserver(()=>{if(rail.isConnected)curve();else observer.disconnect()})
 observer.observe(rail)
 const metrics=el(main,'section')
 metrics.className='metrics'
 const today=data.today||{}
 for(const [title,value,target] of [['Scans',today.scans,'Activity'],['Reports',today.reports,tabs.includes('Reports')?'Reports':'My reports'],['Time entries',today.hours,'Activity'],['On duty',data.duty.length,'Activity']]){
   const art={'Scans':'Checkpoint history','Time entries':'Shift','On duty':'Directory'}
   const card=appButton(metrics,art[title]||target,title,()=>change(target))
   el(card,'strong',value??'–')
   if(title==='Time entries'){
     card.classList.add('shiftMetric')
     card.querySelector('span').textContent='Shift · '+(data.lastClock?.value||'Off shift')
     card.title='Open shift and time entries'
     card.classList.toggle('working',!!data.lastClock?.value?.startsWith('Clocked in'))
   }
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
 function row(card,name,message,time,target,photo,method){
   const line=button(card,'',()=>change(target))
   line.className='board-item'
   {
     const avatar=el(line,'span',initials(name))
     avatar.className='site-avatar'
     if(photo){avatar.replaceChildren();el(avatar,'img').src=photo}
   }
   const copy=el(line,'div')
   el(copy,'strong',name)
   if(method)scanBadge(copy,method)
   if(time)el(copy,'small',new Date(time).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Phoenix'}))
   el(copy,'p',message);return line
 }
 if(data.tools.passdowns.length){
 const notes=panel('Pass-down','Pass-down');notes.classList.add('primary-feed')
 for(const p of data.tools.passdowns.slice(-10).reverse())
   row(notes,p.owner,p.text,p.stamp,'Pass-down',data.activityPhotos?.[p.owner])
 }
 if(data.activity.length){
 const live=panel('Live site activity','Activity');live.classList.add('primary-feed')
 for(const [,time,name,kind,text] of data.activity.slice(0,10)){
   const entry=activityDetails(name,kind,text)
   row(live,entry.who,kind==='scans'?'Scanned · '+entry.message:entry.message,time,'Activity',data.activityPhotos?.[name],entry.method)
 }
 }
 const faults=['Supervisor','Site manager'].includes(data.role)?data.tools.equipment.filter(x=>x.issue):[]
 const unread=unreadNews()
 if(faults.length||data.joins?.length||unread.length){
 const team=panel('Announcements','Team')
 if(faults.length)button(team,'●  Equipment issues · '+faults.length,()=>change('Team'))
 if(data.joins?.length)button(team,'●  '+data.joins.length+' pending site requests',()=>change('Team'))
 if(unread.length)team.classList.add('priority-news')
 for(const n of unread){
   const line=row(team,n.name,newsTitle(n)+' · '+n.details,n.stamp,'Team',data.activityPhotos?.[n.name])
   line.onclick=()=>{openNotice(n.id);change('Team')}
   line.style.borderLeft='3px solid '+newsColor(n)
 }
 }
 const visitors=data.tools.visitors.filter(v=>!v.departed)
 if(visitors.length){
 const list=panel('Visitors · '+visitors.length,'Visitors')
 for(const v of visitors.slice(-3).reverse())row(list,v.name,[v.company,v.card&&'Card '+v.card,v.area].filter(Boolean).join(' · ')||'Checked in',v.arrived,'Visitors',v.photo)
 }
 boards.dataset.count=boards.childElementCount
 boards.hidden=!boards.childElementCount
}
async function siteAccount(body){
 const response=await fetch('/onwatch/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Site access is unavailable.')
 return result
}
async function assignWorkspace(member){
 const picker=el(document.body,'dialog')
 picker.className='report-editor'
 picker.onclose=()=>picker.remove()
 picker.showModal()
 button(picker,'Close',()=>picker.close())
 el(picker,'h2','Assign '+member.name+' to a site')
 const status=el(picker,'output','Loading sites…')
 try{
   const {sites=[]}=await siteAccount({op:'list'})
   const source=sites.find(site=>site.id===data.id)
   const targets=sites.filter(site=>source&&site.role==='Site manager'&&site.id!==source.id&&site.companyId===source.companyId)
   status.textContent=targets.length?'New assignments start with Guard access.':'Sign in with an account that manages another site in this company.'
   for(const target of targets)button(picker,target.siteLabel||target.site,async event=>{
     const control=event.currentTarget
     control.disabled=true
     try{
       await siteAccount({op:'assignSite',source:data.id,target:target.id,member:member.id})
       control.textContent=(target.siteLabel||target.site)+' · Assigned'
       status.textContent=member.name+' can now switch to '+(target.siteLabel||target.site)+'.'
     }catch(error){status.textContent=error.message;control.disabled=false}
   }).className='choice'
 }catch(error){status.textContent=error.message}
}
async function switchWorkspace(){
 const picker=el(document.body,'dialog')
 picker.className='report-editor'
 picker.onclose=()=>picker.remove()
 picker.showModal()
 button(picker,'Close',()=>picker.close())
 el(picker,'h2','My sites')
 const status=el(picker,'output','Loading sites…')
 try{
   const {sites=[]}=await siteAccount({op:'list'})
   status.textContent=sites.length?'':'Sign in to view linked sites.'
   for(const site of sites){
     const item=button(picker,(site.siteLabel||site.site)+' · '+site.role+(site.company?' · '+site.company:'')+(site.id===data.id?' ✓':''),async()=>{
       if(site.id===data.id){picker.close();return}
       if(editing&&!confirm('Discard unsaved changes and switch sites?'))return
       try{
         for(const b of picker.querySelectorAll('button'))b.disabled=true
         await siteAccount({op:'open',id:site.id})
         location.assign('/onwatch/')
       }catch(e){
         status.textContent=e.message
         for(const b of picker.querySelectorAll('button'))b.disabled=false
       }
     })
     item.className='choice'
   }
   if(sites.length){
     const form=el(picker,'form')
     const code=input(form,'Site invite code')
     form.onsubmit=e=>e.preventDefault()
     button(form,'Request access',async()=>{
       if(!code.value.trim())return
       if(/^[a-f0-9]{32}$/i.test(code.value.trim())){location.assign('/onwatch/sites/#invite='+code.value.trim().toUpperCase());return}
       try{await siteAccount({op:'join',code:code.value.trim()});status.textContent='Request sent to the site manager.';code.value=''}
       catch(e){status.textContent=e.message}
     })

   }
 }catch(e){status.textContent=e.message}
 button(picker,'Add or manage sites',()=>location.assign('/onwatch/sites/?manage=1'))
}

function patrolRun(route,pointName=""){
 const panel=el(document.body,'dialog')
 panel.className='report-editor patrolLive'
 panel.showModal()
 const key=['ow.patrol',data.id,route.slot,route.id,route.version].join('/')
 let progress=JSON.parse(localStorage.getItem(key)||'{}')
 const stop=new AbortController()
 let camera,busy=false
 function close(){
   stop.abort()
   video.clearTorch?.()
   camera?.getTracks().forEach(track=>track.stop())
   panel.remove()
 }
 panel.onclose=close
 window.addEventListener('pagehide',close,{signal:stop.signal,once:true})
 const head=el(panel,'div');head.className='liveHeading'
 el(head,'h2',route.name)
 button(head,'Close',()=>panel.close())
 const count=button(panel,'',()=>{search.focus();search.scrollIntoView({block:'center'})})
 count.className='routeProgress'
 const focus=el(panel,'section');focus.className='currentStop'
 const status=el(panel,'output');status.setAttribute('aria-live','polite')
 let target=route.points.findIndex(p=>p.name===pointName)
 const controls=el(panel,'div');controls.className='scanActions'
 const video=el(panel,'video')
 video.style.width='100%';video.muted=true;video.playsInline=true
 video.hidden=true
 const search=el(panel,'input')
 search.value='';search.type="search";search.placeholder='Find checkpoint or floor'
 const rows=el(panel,'div');rows.className='routeStops'
 function render(){
   rows.replaceChildren()
   const total=route.points.length,done=route.points.filter((_,i)=>progress[i]?.synced).length
   count.replaceChildren()
   const pct=Math.round(done*100/Math.max(1,total))
   const ring=el(count,'b',pct+'%');ring.style.setProperty('--angle',pct*3.6+'deg')
   const copy=el(count,'span');el(copy,'strong',done+' of '+total+' scanned');el(copy,'small',(total-done)+' left · View checkpoints')
   focus.replaceChildren()
   if(target<0||progress[target]?.synced)target=route.points.findIndex((_,i)=>!progress[i]?.synced)
   const point=route.points[target]
   if(point){
     el(focus,'small','CURRENT CHECKPOINT   /   '+(target+1))
     el(focus,'h2',point.name)
     if(point.floor)el(focus,'span',/^floor/i.test(point.floor)?point.floor:'Floor '+point.floor)
     if(point.note)el(focus,'p',point.note)
     if(point.photo){
       const img=el(focus,'img');img.alt=point.name
       img.src=point.photo.startsWith('data:image/')?point.photo:'data:image/jpeg;base64,'+point.photo
       img.onerror=()=>img.remove()
     }
   }else el(focus,'h2','Patrol complete')
   restart.hidden=!Object.keys(progress).length
   retry.hidden=!Object.values(progress).some(e=>!e.synced)
   route.points.forEach((point,i)=>{
     const label=[point.name,point.floor,point.note].filter(Boolean).join(' · ')
     if(!normalizeQuery(label).includes(normalizeQuery(search.value)))return
     const row=button(rows,'',()=>{target=i;render();panel.scrollTop=0})
     row.disabled=!!progress[i]?.synced
     row.setAttribute('aria-current',String(target===i))
     el(row,'b',row.disabled?'✓':String(i+1).padStart(2,'0'))
     const body=el(row,'span');el(body,'strong',point.name)
     if(point.floor)el(body,'small',point.floor)
     el(row,'small',row.disabled?'Scanned':progress[i]?'Pending':target===i?'Current':'›')
   })
   if(!rows.childElementCount)el(rows,'p','No matching checkpoints.')
 }
 // Device-local visit archive, like the Android patrol report. Only scan metadata goes to activity.
 async function archiveVisit(event,point,method,pictures){
   const db=await visitDatabase()
   try{
     const tx=db.transaction('visits','readwrite')
     tx.objectStore('visits').put({id:event.id,member:data.id,site:data.site,route:route.name,run:runId,
       point:point.name,officer:data.profile?.name||data.name,time:event.time,method,pictures})
     await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
   }finally{db.close()}
 }
 function visitDatabase(){
   return new Promise((resolve,reject)=>{
     const request=indexedDB.open('onwatch.visits',1)
     request.onupgradeneeded=()=>request.result.createObjectStore('visits',{keyPath:'id'}).createIndex('member','member')
     request.onsuccess=()=>resolve(request.result)
     request.onerror=reject
   })
 }
 function collectPhotos(total,point){
   return new Promise(resolve=>{
     const modal=el(document.body,'dialog');modal.className='report-editor'
     const pictures=[]
     el(modal,'h2',point.name)
     const label=el(modal,'p')
     const picker=el(modal,'input')
     picker.type='file';picker.accept='image/*';picker.setAttribute('capture','environment');picker.hidden=true
     const take=button(modal,'Take photo',()=>picker.click())
     const update=()=>{label.textContent=total===2?(pictures.length?'Face east':'Face west'):'Photograph this checkpoint'}
     update()
     picker.onchange=async()=>{
       const file=picker.files[0];if(!file)return
       take.disabled=true
       try{
         const img=await createImageBitmap(file)
         const scale=Math.min(1,1600/Math.max(img.width,img.height))
         const canvas=document.createElement('canvas')
         canvas.width=img.width*scale;canvas.height=img.height*scale
         canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close()
         const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.82))
         if(!blob)throw Error()
         pictures.push(blob)
         if(pictures.length===total)modal.close('done')
         else update()
       }catch{label.textContent='Unable to read the photo. Try again.'}
       finally{picker.value='';take.disabled=false}
     }
     button(modal,'Cancel',()=>modal.close())
     modal.onclose=()=>{modal.remove();resolve(modal.returnValue==='done'?pictures:null)}
     modal.showModal()
   })
 }
 async function showVisits(){
   const modal=el(document.body,'dialog');modal.className='report-editor'
   const urls=[]
   modal.onclose=()=>{urls.forEach(u=>URL.revokeObjectURL(u));modal.remove()}
   el(modal,'h2',route.name)
   button(modal,'Close',()=>modal.close())
   modal.showModal()
   try{
     const db=await visitDatabase()
     const rows=await new Promise((resolve,reject)=>{
       const req=db.transaction('visits').objectStore('visits').index('member').getAll(data.id)
       req.onsuccess=()=>resolve(req.result);req.onerror=reject
     }).finally(()=>db.close())
     if(!modal.open)return
     const groups=new Map()
     for(const entry of rows.filter(v=>v.site===data.site&&v.route===route.name).sort((a,b)=>b.time-a.time)){
       if(!groups.has(entry.run)){
         const group=el(modal,'details')
         el(group,'summary',entry.run===runId?'Current patrol':new Date(entry.time).toLocaleString())
         group.open=entry.run===runId
         groups.set(entry.run,group)
       }
       const group=groups.get(entry.run)
       el(group,'h3',entry.point)
       el(group,'p',[entry.officer,entry.method,new Date(entry.time).toLocaleString()].join(' · '))
       for(const [i,blob] of entry.pictures.entries()){
         const img=el(group,'img');img.style.width='100%';img.loading='lazy'
         img.alt=entry.pictures.length===2?(i?'East':'West'):entry.point
         img.src=URL.createObjectURL(blob);urls.push(img.src)
       }
     }
     if(!groups.size)el(modal,'p','No recorded visits on this device yet.')
   }catch{el(modal,'p','Unable to open the visit archive.')}
 }
 let runId=localStorage.getItem(key+'.run')||crypto.randomUUID()
 async function accept(code,nfc=false){
   if(busy||!code)return
   const i=route.points.findIndex(point=>(nfc&&point.nfc||point.tag)===code)
   if(i<0||/^ONWATCH-(UNPAIRED-|\d+-\d+$)/.test(code)||(!nfc&&code.startsWith('UID:'))){
     status.textContent='No matching checkpoint on this patrol.';return
   }
   if(progress[i]?.synced){status.textContent='Already scanned · '+route.points[i].name;status.classList.add('scan-duplicate');window.webkit?.messageHandlers?.onwatch?.postMessage('duplicate');navigator.vibrate?.([135,105,135]);return}
   status.classList.remove("scan-duplicate")
   const point=route.points[i]
   const name=point.name.trim().toLowerCase()
   const block23=String(data.site).trim().toLowerCase()==='block 23'
   const defaultPhotos=block23&&(point.tag==='1045'||name==='loading dock compactor')?1:
     block23&&(point.tag==='958'||name==='exterior washington st 958'||name==='exterior jefferson st 957')?2:0
   if(!nativeScanner&&!progress[i]&&(point.visitPhotos??defaultPhotos)>0){
     status.textContent='This checkpoint requires photos. Complete it in OnWatch Android.'
     return
   }
   busy=true
   try{
     const event=progress[i]||{id:crypto.randomUUID(),kind:'scans',time:Date.now(),text:(route.name+' · '+route.points[i].name).slice(0,244)+' · '+(nfc?'NFC':'QR')}
     if(nativeScanner&&!progress[i]){
       const total=point.visitPhotos??defaultPhotos
       const photos=total>0?await collectPhotos(total,point):[]
       if(!photos||!panel.open){status.textContent='Photo canceled. Scan again.';return}
       try{
         localStorage.setItem(key+'.run',runId)
         await archiveVisit(event,point,nfc?'NFC':'QR',photos)
       }catch{status.textContent='Visit could not be saved. Check device storage and rescan.';return}
     }
     progress[i]=event
     localStorage.setItem(key,JSON.stringify(progress))
     const response=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(token),'Content-Type':'application/json'},body:JSON.stringify({expectedMember:data.id,op:'sync',activity:[progress[i]]})})
     if(!response.ok)throw Error()
     const result=await response.json()
     if(result.id!==data.id)throw Error()
     progress[i].synced=true
     localStorage.setItem(key,JSON.stringify(progress))
     window.webkit?.messageHandlers?.onwatch?.postMessage('success');panel.scrollTop=0;status.textContent='Scanned · '+route.points[i].name
   }catch{status.textContent='Scan pending. Retry when connected.'}
   finally{busy=false;render()}
 }
 const stage=document.createElement('div')
 stage.className='nfc-stage';stage.hidden=true;video.after(stage)
 scanBadge(stage,'NFC')
 let generation=0,readerStop
 function switchMode(nfc){
   generation++
   readerStop?.abort()
   video.clearTorch?.()
   camera?.getTracks().forEach(t=>t.stop())
   camera=null;video.hidden=true;video.srcObject=null
   stage.hidden=!nfc
   status.classList.remove('scan-duplicate')
   status.textContent=''
   return generation
 }
 stop.signal.addEventListener('abort',()=>switchMode(false),{once:true})
 const nativeScanner=window.webkit?.messageHandlers?.onwatch
 if(nativeScanner){
   for(const mode of ['QR','NFC']){
     button(controls,mode==='QR'?'Scan QR':'NFC',()=>nativeScanner.postMessage(mode))
   }
   button(controls,'Patrol reports',showVisits)
   window.addEventListener('onwatchScan',event=>{
     if(!panel.open||busy)return
     const {values,nfc}=event.detail
     const code=values.find(v=>route.points.some(p=>(nfc&&p.nfc||p.tag)===v))
     accept(code||values[0],nfc)
   },{signal:stop.signal})
 }else if('BarcodeDetector' in window&&navigator.mediaDevices){
   const qrButton=button(controls,'Scan QR',async()=>{
     const run=switchMode(false)
     try{
       const detector=new BarcodeDetector({formats:['qr_code']})
       const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
       if(run!==generation){stream.getTracks().forEach(t=>t.stop());return}
       camera=stream
       video.hidden=false;video.srcObject=camera;await video.play()
    if(video.srcObject)mountScanTorch(video,true)
       let previous=''
       while(panel.open&&run===generation){
         const [match]=await detector.detect(video)
         if(run!==generation)return
         const code=match?.rawValue.trim()||''
         if(code&&code!==previous)await accept(code)
         previous=code
         await new Promise(resolve=>setTimeout(resolve,350))
       }
     }catch{if(run===generation){switchMode(false);status.textContent='Camera unavailable. Check QR support and permissions.'}}
   })
   scanBadge(qrButton,'QR')
 }
 if(!nativeScanner&&'NDEFReader' in window){
   const nfcButton=button(controls,'Scan NFC',async()=>{
     const run=switchMode(true)
     readerStop=new AbortController()
     try{
       const reader=new NDEFReader()
       reader.onreading=e=>{
         if(run!==generation)return
         const uid='UID:'+e.serialNumber.replaceAll(':','').toUpperCase()
         const record=e.message.records.find(r=>r.recordType==='text')
         const value=record?new TextDecoder().decode(record.data).trim():''
         accept(route.points.some(p=>(p.nfc||p.tag)===uid)?uid:value||uid,true)
       }
       await reader.scan({signal:readerStop.signal})
       if(run===generation)status.textContent='Hold your phone near the tag.'
     }catch{if(run===generation)status.textContent='Check NFC permissions.'}
   })
   scanBadge(nfcButton,'NFC')
 }
 if(!nativeScanner&&!('BarcodeDetector' in window)&&!('NDEFReader' in window))status.textContent='Use OnWatch Android for camera or NFC scanning on this device.'
 const retry=button(controls,'Retry pending',async()=>{
   for(const [index,event] of Object.entries(progress))if(!event.synced)await accept(route.points[index].nfc||route.points[index].tag,true)
 })
 const restart=button(panel,'Start again',()=>{
   if(busy||Object.values(progress).some(e=>!e.synced)){status.textContent='Sync pending scans first.';return}
   if(confirm('Start a new patrol? Recorded scans stay in activity.')){runId=crypto.randomUUID();localStorage.removeItem(key+'.run');progress={};target=-1;search.value='';status.textContent='';localStorage.removeItem(key);render();panel.scrollTop=0}
 })
 search.oninput=render
 render()
}
