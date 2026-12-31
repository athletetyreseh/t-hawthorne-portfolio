;(()=>{
 const root=document.documentElement
 const classic=()=>{try{return localStorage.getItem('ow.classicRoster')==='true'}catch{return false}}
 const theme=()=>root.classList.toggle('owDark',!classic())
 theme()
 addEventListener('storage',theme)
 addEventListener('pageshow',theme)
 document.addEventListener('DOMContentLoaded',()=>{
 const header=document.createElement('div')
 header.id='owTop'
 header.innerHTML='<a class="owAvatar" href="/onwatch/#profile" aria-label="My profile"><img src="/onwatch/logo.png" alt=""></a><a class="owSite" href="/onwatch/sites/">OnWatch</a><span class="owSpacer"></span><a class="owSwitch" href="officers/">Officer schedule</a><button type="button" aria-label="Schedule settings" aria-expanded="false"></button>'
 const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
 const gear=header.querySelector('button')
 gear.innerHTML=svg('M10 2h4l.7 2.6 2.1.9 2.4-1.3 2.7 3-1.4 2.2.9 2.1 2.1.6v3l-2.8.6-1 1.9.9 2.1-3 2.3-2.1-1.5-2.2.5-.7 2.4h-3L9 21l-2.2-.8-2.2 1-2.3-3 1.4-2.1-.6-2L.5 13v-3l2.7-.7 1-2-1-2.1 3-2.1 2 1.5L10 4ZM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0')
 const menu=document.createElement('div')
 menu.id='owOptions';menu.hidden=true
 menu.innerHTML='<label><input type="checkbox"> Original TH theme</label><a href="/onwatch/#appearance">Appearance settings</a>'
 const toggle=menu.querySelector('input')
 toggle.onchange=()=>{try{localStorage.setItem('ow.classicRoster',String(toggle.checked))}catch{}root.classList.toggle('owDark',!toggle.checked)}
 const show=open=>{menu.hidden=!open;gear.setAttribute('aria-expanded',String(open));toggle.checked=!root.classList.contains('owDark')}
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
   if(officer&&person.manage)swap.hidden=false
 }).catch(()=>{})
 })
})()
