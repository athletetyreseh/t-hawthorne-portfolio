;(()=>{
 const root=document.documentElement
 const classic=()=>{try{return localStorage.getItem('ow.classicRoster')==='true'}catch{return false}}
 const theme=()=>{
   root.classList.toggle('owStyled',!classic())
   for(const link of document.querySelectorAll('link[href^="preview-theme"],link[href^="officer-schedule.css"]'))link.disabled=!classic()
 }
 theme()
 addEventListener('storage',e=>{if(e.key==='ow.classicRoster')location.reload()})
 addEventListener('pageshow',()=>{if(root.classList.contains('owStyled')===classic())location.reload()})
 document.addEventListener('DOMContentLoaded',()=>{
 const header=document.createElement('div')
 header.id='owTop'
 header.innerHTML='<a class="owAvatar" href="/onwatch/#profile" aria-label="My profile"><img src="/onwatch/logo.png" alt=""></a><a class="owSite" href="/onwatch/sites/">OnWatch</a><span class="owSpacer"></span><a class="owSwitch" href="officers/">Officer schedule</a><button type="button" aria-label="Schedule settings" aria-expanded="false"></button>'
 const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
 const symbols={
   tbForceCloudSave:'M7 18H6A5 5 0 0 1 6 8A7 7 0 0 1 19 9A4.5 4.5 0 0 1 18 18H17M12 21V10M8 14L12 10L16 14',
   tbPrint:'M6 9V3H18V9M6 17H3V9H21V17H18M6 14H18V22H6ZM17 11H18',
   tbCopy:'M8 8H21V21H8ZM5 16H3V3H16V5',
   tbPaste:'M8 5H4V22H20V5H16M8 3H16V7H8ZM8 12H16M8 16H14',
   tbUndo:'M9 5L3 11L9 17M3 11H15Q21 11 21 18',
   tbRedo:'M15 5L21 11L15 17M21 11H9Q3 11 3 18',
   tbDelete:'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
   tbRollover:'M20 10A8 8 0 0 0 6 6L3 9M3 4V9H8M4 14A8 8 0 0 0 18 18L21 15M21 20V15H16',
   tbHome:'M3 10L12 2L21 10V21H15V14H9V21H3Z',
   tbCalendar:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 15H10',
   tbHelp:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9A3 3 0 1 1 14 11L12 13V14M12 17V17.2',
   find:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',
   previous:'M15 5L8 12L15 19',next:'M9 5L16 12L9 19',
   menu:'M3 6H21M3 12H21M3 18H21',legend:'M4 5H6M10 5H21M4 12H6M10 12H21M4 19H6M10 19H21',
   dropdown:'M5 9L12 16L19 9'
 }
 for(const [key,path] of Object.entries(symbols)){
   const t=key.startsWith('tb')?document.getElementById(key):document.querySelector('img[src="assets/'+key+'.png"]')
   if(!t)continue
   const icon=svg(path).replace('<svg ','<svg class="owSymbol" ')
   if(t.tagName==='IMG'){t.classList.add('owOriginal');t.insertAdjacentHTML('afterend',icon)}
   else{
     if(key==='tbForceCloudSave')t.innerHTML='<span class="owOriginal">☁</span>'
     if(key==='tbPrint'){t.innerHTML='<span class="owOriginal">🖨️</span>';t.setAttribute('aria-label','Print')}
     t.querySelector('img')?.classList.add('owOriginal')
     t.insertAdjacentHTML('afterbegin',icon)
   }
 }
 if(root.classList.contains('owStyled')){
   for(const [selector,path] of [['.lookup',symbols.find],['.info','M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 11V17M12 7V7.2'],['#copyWorkingCityscape',symbols.tbCopy],['#copyWorkingBlock23',symbols.tbCopy]]){
     const el=document.querySelector('#app .top '+selector)
     if(el){el.innerHTML=svg(path).replace('<svg ','<svg class="owSymbol" ');if(el.title)el.setAttribute('aria-label',el.title)}
   }
 }
 const gear=header.querySelector('button')
 const workspace=document.getElementById('app')
 if(workspace&&navigator.userAgent.includes('OnWatchAndroid')){
   root.classList.add('owAndroidScheduler')
   const avatar=header.querySelector('.owAvatar')
   const toggle=document.createElement('button')
   toggle.type='button'
   toggle.className='owProfileToggle'
   toggle.setAttribute('aria-label','Expand scheduler header')
   toggle.setAttribute('aria-expanded','false')
   avatar.before(toggle)
   const portrait=document.createElement('span')
   portrait.className='owAvatar'
   toggle.append(portrait)
   const syncPortrait=()=>portrait.replaceChildren(...Array.from(avatar.childNodes,n=>n.cloneNode(true)))
   syncPortrait()
   new MutationObserver(syncPortrait).observe(avatar,{childList:true,subtree:true,attributes:true})
   toggle.insertAdjacentHTML('beforeend',svg('M13 3H21V11M21 3L12 12M11 21H3V13M3 21L12 12'))
   toggle.onclick=()=>{
     const expanded=header.classList.toggle('owHeaderExpanded')
     toggle.setAttribute('aria-expanded',String(expanded))
     toggle.setAttribute('aria-label',expanded?'Collapse scheduler header':'Expand scheduler header')
   }

   let zoom=.55,startDistance=0,startZoom=zoom
   const distance=touches=>Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY)
   function pinch(event){
     if(event.touches.length!==2){startDistance=0;return}
     const span=distance(event.touches)
     if(!startDistance){
       if(!event.target.closest('.toolstrip,.top,.tabs')||span<=0)return
       startDistance=span
       startZoom=zoom
     }
     if(event.cancelable)event.preventDefault()
     zoom=Math.min(1.35,Math.max(.4,startZoom*span/startDistance))
     root.style.setProperty('--ow-workspace-zoom',String(zoom))
     window.dispatchEvent(new Event('resize'))
   }
   workspace.addEventListener('touchstart',pinch,{passive:false})
   workspace.addEventListener('touchmove',pinch,{passive:false})
   workspace.addEventListener('touchend',()=>{startDistance=0})
   workspace.addEventListener('touchcancel',()=>{startDistance=0})
 }

 gear.innerHTML=svg('M10 2h4l.7 2.6 2.1.9 2.4-1.3 2.7 3-1.4 2.2.9 2.1 2.1.6v3l-2.8.6-1 1.9.9 2.1-3 2.3-2.1-1.5-2.2.5-.7 2.4h-3L9 21l-2.2-.8-2.2 1-2.3-3 1.4-2.1-.6-2L.5 13v-3l2.7-.7 1-2-1-2.1 3-2.1 2 1.5L10 4ZM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0')
 const menu=document.createElement('div')
 menu.id='owOptions';menu.hidden=true
 menu.innerHTML='<label><input type="checkbox"> Original TH theme</label><a href="/onwatch/#appearance">Appearance settings</a>'
 const toggle=menu.querySelector('input')
 toggle.onchange=()=>{try{localStorage.setItem('ow.classicRoster',String(toggle.checked))}catch{}theme();location.reload()}
 const show=open=>{menu.hidden=!open;gear.setAttribute('aria-expanded',String(open));toggle.checked=classic()}
 gear.onclick=()=>show(menu.hidden)
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!gear.contains(e.target))show(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')show(false)})
 const officer=!!document.querySelector('.officer-app')
 const swap=header.querySelector('.owSwitch')
 if(officer){swap.hidden=true;swap.href='../';swap.textContent='Manage'}
 document.body.prepend(header,menu)
 const dock=document.createElement('nav')
 dock.id='owBottom';dock.setAttribute('aria-label','OnWatch')
 for(const [name,path] of [
 ['Home','M3 10 12 2 21 10V22H15V14H9V22H3Z'],
 ['Patrol','M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
 ['Report','M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3M8 3V21M12 8H17M12 12H15'],
 ['More','M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z']]){
   const link=document.createElement('a')
   link.href='/onwatch/'+(name==='Home'?'':'#'+name.toLowerCase())
   link.setAttribute('aria-label',name);link.title=name;link.innerHTML=svg(path);dock.append(link)
 }
 document.body.append(dock)
 fetch('/onwatch/scheduler/identity',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(person=>{
   if(!person?.site)return
   const a=header.querySelector('.owAvatar'),site=header.querySelector('.owSite')
   if(person.photo?.startsWith('data:image/'))a.firstChild.src=person.photo
   else a.textContent=person.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()
   a.title=person.name;site.textContent=person.site
   site.insertAdjacentHTML('beforeend',svg('M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4'))
   if(officer){
     if(person.manage)swap.hidden=false
     document.dispatchEvent(new CustomEvent('ow-site',{detail:person.site}))
   }
 }).catch(()=>{})
 })
})()

// Measure a single wash for the entire group, including variable-height posts.
document.addEventListener('DOMContentLoaded',()=>{
 const table=document.getElementById('scheduleTable')
 if(!table||!document.documentElement.classList.contains('owStyled'))return
 let pending=false
 function measure(){
   pending=false
   const groups=[]
   for(const header of table.querySelectorAll('tr.shift-row')){
     const anchor=header.querySelector('.selcol')
     if(!anchor)continue
     let last=header
     while(last.nextElementSibling?.matches('tr[data-row]'))last=last.nextElementSibling
     const scale=Number(getComputedStyle(table.closest('#app')).zoom)||1
     const origin=anchor.getBoundingClientRect()
     const end=last.getBoundingClientRect()
     groups.push([anchor,(end.right-origin.left)/scale,(end.bottom-origin.top)/scale])
   }
   for(const [anchor,width,height] of groups){
     anchor.style.setProperty('--group-width',width+'px')
     anchor.style.setProperty('--group-height',height+'px')
   }
 }
 function queue(){if(!pending){pending=true;requestAnimationFrame(measure)}}
 const resize=new ResizeObserver(queue)
 function refresh(){
   resize.disconnect()
   resize.observe(table)
   for(const row of table.querySelectorAll('tbody tr'))resize.observe(row)
   queue()
 }
 new MutationObserver(refresh).observe(table,{childList:true,subtree:true})
 refresh()
})

document.addEventListener('click',event=>{
 const target=event.target
 if(target.id==='modalBack')document.getElementById('cancelEdit')?.click()
 if(target.id==='detailBack')document.getElementById('closeDetail')?.click()
 const panel=document.getElementById('officerAdminPanel')
 if(panel?.classList.contains('open')&&!target.closest('#officerAdminPanel,#officerAdminButton,.modalback,dialog'))
   document.getElementById('closeOfficerPanel')?.click()
})
