// Use the live officer application's dates, permissions, requests and export handlers.
;(()=>{
 if(!document.documentElement.classList.contains('owStyled'))return
 const $=s=>document.querySelector(s)
 const list=$('#scheduleList'),bar=$('.schedule-masthead')
 const make=(tag,cls,text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el}
 const icon=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
 const control=(label,path)=>{
   const b=make('button','owControl');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=icon(path);return b
 }
 const title=make('div','owHeading')
 const back=make('a','owControl');back.href='/onwatch/#schedule';back.setAttribute('aria-label','Schedule overview')
 back.innerHTML=icon('M21 12H3M11 4L3 12L11 20')
 const search=control('Find officer','M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21')
 const more=control('Schedule options','M4 12h.2M12 12h.2M20 12h.2')
 const options=make('div','owActions');options.hidden=true
 options.append($('.view-mode-panel'),$('#currentWeek'),$('#refreshButton'),$('#syncStatus'))
 title.append(back,make('h1','','Schedule'),search,more,options)
 const find=make('input','owFind');find.type='search';find.placeholder='Find an officer';find.hidden=true
 find.setAttribute('aria-label',find.placeholder)
 const picker=make('div','owProperties')
 const banner=make('section','owBanner')
 const siteName=make('h2','')
 const photo=make('img','');photo.alt=''
 banner.append(photo,siteName)
 const calendar=make('div','owCalendar')
 const period=make('div','owRange')
 const day=make('button','','Day'),seven=make('button','','Week')
 const prev=$('#previousWeek'),next=$('#nextWeek')
 prev.innerHTML=back.innerHTML;next.innerHTML=icon('M3 12H21M13 4L21 12L13 20')
 calendar.append(prev,period,next,day,seven)
 const legacy=make('div','');legacy.hidden=true
 legacy.append(...bar.childNodes)
 bar.append(title,find,picker,banner,calendar,legacy)
 let chosen='',single=false,column=0,ready=false
 const setMenu=open=>{options.hidden=!open;more.setAttribute('aria-expanded',String(open))}
 more.onclick=()=>setMenu(options.hidden)
 options.addEventListener('click',e=>{if(e.target.closest('button'))setMenu(false)})
 document.addEventListener('pointerdown',e=>{if(!more.contains(e.target)&&!options.contains(e.target))setMenu(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)})
 search.onclick=()=>{find.hidden=!find.hidden;if(!find.hidden)find.focus();else{find.value='';filter()}}
 function filter(){
   const term=find.value.trim().toLowerCase()
   for(const row of list.querySelectorAll('tr[data-guard]'))row.hidden=!(row.dataset.guard||'').toLowerCase().includes(term)
 }
 find.oninput=filter
 function refresh(){
   const sections=Array.from(list.querySelectorAll('.site-schedule-section'))
   const whole=sections.length>0
   banner.hidden=picker.hidden=search.hidden=!whole
   if(!whole){find.hidden=true;find.value='';single=false}
   day.hidden=seven.hidden=!whole
   const current=sections.find(s=>s.dataset.site.toLowerCase()===chosen)||sections.find(s=>s.id==='site-block-23')||sections[0]
   if(current){
     picker.replaceChildren()
     for(const section of sections){
       const name=section.querySelector('h2').textContent
       section.hidden=section!==current
       const b=make('button','',name);b.setAttribute('aria-pressed',String(section===current))
       b.onclick=()=>{chosen=section.dataset.site.toLowerCase();refresh()}
       picker.append(b)
     }
     siteName.textContent=current.querySelector('h2').textContent
     const src='/onwatch/'+(current.id==='site-block-23'?'block-23':'cityscape')+'.jpg'
     if(photo.getAttribute('src')!==src)photo.src=src
     const headers=[...current.querySelectorAll('thead th')].slice(1)
     if(!ready){column=Math.max(0,headers.findIndex(h=>h.classList.contains('is-today')));ready=true}
     for(const row of current.querySelectorAll('tr')){
       if(row.cells.length!==8)continue
       for(let i=1;i<=7;i++){
         const cell=row.cells[i]
         cell.hidden=single&&i!==column+1
         cell.classList.toggle('is-today',headers[i-1].hasAttribute('aria-current'))
       }
     }
     current.classList.toggle('owDay',single)
     current.querySelector('.guard-column').textContent='Officer'
     for(const h of headers){
       const date=h.querySelector('small')
       if(date)date.textContent=' '+date.textContent.split(' ').pop()
     }
     for(const cell of current.querySelectorAll('.guard-cell:not([data-ready])')){
       cell.dataset.ready='1'
       const link=cell.querySelector('.guard-view-button')
       link.textContent=cell.querySelector('strong').textContent
       cell.querySelector('strong').replaceWith(link)
       const ot=cell.querySelector('small'),hours=cell.querySelector('span')
       hours.textContent=hours.textContent.replace(' hrs',' h')+(hours.classList.contains('has-ot')?' · '+ot.textContent.replace('OT: ','').replace(' hrs',' OT'):'')
       ot.remove()
     }
     for(const s of current.querySelectorAll('.off-word'))s.textContent='—'
     for(const s of current.querySelectorAll('.table-shift strong'))s.textContent=s.textContent.replace(/(\d\d)(\d\d) - (\d\d)(\d\d)/,'$1:$2–$3:$4').replace(' - ','–')
     for(const note of current.querySelectorAll('.table-shift:not(.is-public-off) small')){
       if(!['PTO','Training','Escort'].includes(note.textContent))note.hidden=true
     }
     filter()
     if(single)period.textContent=headers[column].textContent
   }
   if(!single)period.textContent=$('#weekText').textContent.replace(' - ',' – ')
   day.setAttribute('aria-pressed',String(single));seven.setAttribute('aria-pressed',String(!single))
   prev.setAttribute('aria-label',single?'Previous day':'Previous week')
   next.setAttribute('aria-label',single?'Next day':'Next week')
 }
 for(const [button,step] of [[prev,-1],[next,1]])button.addEventListener('click',e=>{
   if(!single)return
   column+=step
   if(column>=0&&column<7){e.stopImmediatePropagation();refresh()}
   else column=(column+7)%7
 },true)
 day.onclick=()=>{single=true;refresh()}
 seven.onclick=()=>{single=false;refresh()}
 $('#currentWeek').addEventListener('click',()=>{ready=false},true)
 document.addEventListener('ow-site',e=>{if(!chosen){chosen=e.detail.toLowerCase();refresh()}})
 new MutationObserver(refresh).observe(list,{childList:true})
 refresh()
})()
