const siteTools=[
 ['Directory','Directory','','People & access'],
 ['Emergency contacts','records:contacts','','People & access'],
 ['Access cards','/onwatch/cards/','','People & access'],
 ['Team info','Access','','People & access'],
 ['Post orders','Post orders','','Site operations'],
 ['Equipment','Equipment','','Site operations'],
 ['Site locations','records:locations','','Site operations'],
 ['Vehicles','records:vehicles','','Site operations'],
 ['Officer schedule','/onwatch/scheduler/officers/','','Scheduling & training'],
 ['Operations scheduler','/onwatch/scheduler/','schedule','Scheduling & training'],
 ['New hire training','Training','','Scheduling & training'],
 ['Qualifications','records:skills','schedule','Scheduling & training']
]
function availableTools(){
 return siteTools.filter(([,path,grant])=>{
   if(path==='/onwatch/scheduler/')return data.operationsView?data.operationsView==='manager':data.rights.includes('schedule')
   if(path.startsWith('records:'))return data.rights.includes(grant||'operations')||!!data.tools[path.slice(8)]
   return !grant||data.rights.includes(grant)
 })
}
function filterList(parent,hint,groups){
 const search=el(parent,'input');search.type='search';search.placeholder=hint;search.setAttribute('aria-label',hint)
 search.className='listFilter'
 parent.prepend(search)
 const empty=el(parent,'p','No matches found.');empty.hidden=true
 function filter(){
   const term=normalizeQuery(search.value)
   for(const group of groups){
     for(const row of group.rows)row.hidden=!normalizeQuery(row.textContent+' '+(group.name||'')).includes(term)
     group.panel.hidden=group.rows.every(row=>row.hidden)
   }
   empty.hidden=groups.some(group=>!group.panel.hidden)
 }
 search.oninput=filter
 filter()
}
function toolsPage(change){
 const grid=el(main,'div');grid.className='toolGrid'
 const groups=new Map()
 for(const [name,path,,section] of availableTools()){
   if(!groups.has(section)){
     const panel=el(grid,'section')
     el(panel,'h3',section)
     groups.set(section,{panel,rows:[],name:section})
   }
   const group=groups.get(section)
   const row=button(group.panel,'',()=>openTool(name,path,change))
   row.className='toolItem'
   const art={'Emergency contacts':'Directory','Access cards':'Visitors','Team info':'Access','Site locations':'Patrols','Vehicles':'Equipment','Officer schedule':'Schedule','Operations scheduler':'Schedule','New hire training':'Training',Qualifications:'Certifications'}
   const icon=el(row,'i');icon.className='launch-icon'
   const app=art[name]||name
   setAppArtwork(icon,app)
   el(row,'span',name)
   row.insertAdjacentHTML('beforeend','<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m9 5 7 7-7 7"/></svg>')
   group.rows.push(row)
 }
 filterList(grid,'Search site tools',[...groups.values()])
}
function openTool(name,path,change){
 if(path.startsWith('/onwatch/scheduler/')){change('Schedule');if(tab==='Schedule'){
   if(data.operationsView)openSchedulePane(path)
   else{siteScheduleMode=path.endsWith('officers/')?'officer':'manager';rosterView={owner:data.id};draw()}
 }}
 else if(path.startsWith('records:')){
   change('Operations')
   if(tab!=='Operations')return
   const record=main.querySelector('[data-register="'+path.slice(8)+'"]')
   if(record){record.open=true;record.scrollIntoView({block:'start'})}
 }
 else if(!path.startsWith('/'))change(path)
 else window.open(path,'_blank','noopener')
}
function drawDock(tabs,change){
 nav.className='dock'
 const report=tabs.includes('Reports')?'Reports':'My reports'
 const icons=[
   ['Home','Home','M3 11Q3 9 5 8L10 4Q12 2 14 4L19 8Q21 9 21 11V18Q21 21 18 21H15V17Q15 14 12 14Q9 14 9 17V21H6Q3 21 3 18Z'],
   ['Patrol','Patrol','M5 15C1 5 10 5 10 14L5 15ZM6 18L10 17Q12 22 8 21Q6 21 6 18ZM19 10C23 0 14 0 14 9L19 10ZM18 13L14 12Q12 17 16 16Q18 16 18 13Z'],
   [report,'Report','M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3M8 3V21M12 8H17M12 12H15'],
   ['More','More','M5 3h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2v-3q0-2 2-2ZM5 14h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2v-3q0-2 2-2ZM16 3h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2v-3q0-2 2-2ZM16 14h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2v-3q0-2 2-2Z']
 ]
 for(const [route,name,path] of icons){
   const b=button(nav,name,()=>change(route))
   b.title=name;b.setAttribute('aria-label',name);b.textContent=''
   b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>')
   if(tab===route||route==='More'&&!['Home',report,'Patrol'].includes(tab))b.setAttribute('aria-current','page')
   if(route==='Home'&&data.joins?.length)el(b,'sup',data.joins.length)
 }
}
function personRow(parent,name){
 const item=el(parent,'details')
 const summary=el(item,'summary')
 const photo=data.activityPhotos?.[name]
 if(photo)Object.assign(el(summary,'img'),{src:photo,alt:''})
 else el(summary,'b',initials(name))
 el(summary,'strong',name)
 const duty=data.duty.find(x=>x.name===name)
 el(summary,'small',duty?'On duty':'Off duty')
 if(duty)el(item,'p','Clocked in at '+duty.time)
 if(!(data.tools.shifts||[]).some(x=>x.assigned===name))el(item,'p','No assigned shifts listed.')
 for(const shift of data.tools.shifts||[])if(shift.assigned===name)el(item,'p',shift.id+' · '+shift.details)
}
function normalizeQuery(text){
 return String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim()
}
function nearWord(a,b){
 if(a.length<4||Math.abs(a.length-b.length)>1)return false
 if(a.length>b.length)return nearWord(b,a)
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 if(a.length!==b.length)return a.slice(i)===b.slice(i+1)
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
function connectSearch(destinations,change){
 const field=$('#workspace-query'),results=$('#search-results'),search=$('#workspace-search')
 search.hidden=false
 const historyKey='ow.recent.'+data.id
 const recent=()=>JSON.parse(sessionStorage.getItem(historyKey)||'[]')
 const index=[]
 function add(group,icon,title,detail,action,keywords=''){
   const text=normalizeQuery([title,detail,keywords].join(' '))
   index.push({group,icon,title,detail,action,text,digits:text.replace(/[^0-9]/g,'')})
 }
 function jump(route,text){
   change(route)
   if(tab!==route)return
   const match=[...main.querySelectorAll('article,summary,p,strong')].find(item=>item.textContent.includes(text))
   if(match){
     const container=match.closest('details')
     if(container)container.open=true
     match.scrollIntoView({block:'center'})
     match.animate([{background:'#37564d'},{background:'transparent'}],1800)
   }
 }
 const aliases={More:'all apps menu',Patrol:'tour checkpoint QR NFC scan',Patrols:'setup geofence tag floor routes',Shift:'break hours timekeeping',Access:'roles permissions approve guard',Directory:'staff employees people',Schedule:'roster shifts calendar','My sites':'change switch property',Analytics:'coverage heatmap trends',Settings:'preferences', 'Restricted persons':'banned trespass'}
 for(const t of destinations)add('Apps',t,appNames[t]||t,'',()=>change(t),[t,aliases[t],appKeywords[t]].join(' '))
 for(const [name,path] of availableTools())add('Site tools','Site tools',name,'More → Site tools',()=>openTool(name,path,change),name==='Access cards'?'badge QR inventory':'')
 for(const [section,tags] of [['Account','profile shortcuts'],['Workspace','sign out'],['Appearance','contrast large text light mode theme'],['Access key','personal key']])
   add('Settings','Settings',section,'Settings → '+section,()=>settings(section),tags)
 add('Actions','Shift',data.lastClock?.value.startsWith('Clocked in')?'Clock out':'Clock in',data.lastClock?.value||'Off shift',()=>change('Shift'))
 if(data.staff)add('Actions','Reports','Email recipients','Reports → Priority routing',()=>jump('Reports','Email recipients'))
 for(const [form,[name,...fields]] of reportSpecs.entries()){
   if(form===5&&data.site!=='CityScape')continue
   const template={name,form,fields}
   const start=values=>reportEditor(null,{template,values})
   add('Report forms','Create report',name,'Create report',()=>start({}),form===0?'DAR':'')
   if([0,1,7].includes(form))for(const type of siteIncidentOptions()){
     add('Report forms','Create report',name+' → '+type,'Incident type',()=>start({'Incident type':type}),form===0?'DAR':'')
   }
 }
 for(const t of data.tools.forms||[])if(!t.archived)add('Report forms','Create report',t.id,'Site template',()=>reportEditor(null,{template:{form:12,schema:t.fields,name:t.id},values:{}}))
 for(const r of data.reports){
   const body=Object.entries(r).filter(([k,v])=>typeof v==='string'&&!/^(Signature|Initials|Draw |authorId)/.test(k)&&!v.startsWith('ow-file/')).map(([,v])=>v).join(' ')
   add('Reports','Reports',r.template+' · OW-'+r.id.slice(0,8).toUpperCase(),r.owner+' · '+(r.Description||r.Notes||r['Incident type']||r.state),()=>openSearchReport(r.id),body)
 }
 for(const d of Object.values(JSON.parse(localStorage.getItem('ow.drafts.'+data.id)||'{}')))
   add('Drafts','Reports',d.template,d.Description||'Resume draft',()=>reportEditor(d,null,true),'draft '+(d['Incident type']||''))
 for(const p of [...data.tools.passdowns].reverse())add('Pass-downs','Pass-down',p.owner,p.text,()=>{
   change('Pass-down')
   const note=[...main.querySelectorAll('[data-note]')].find(el=>el.dataset.note===p.id)
   note?.scrollIntoView({block:'center'})
 },p.excerpt)
 for(const name of data.directory)add('People','Directory',name,'Directory',()=>jump('Directory',name))
 for(const route of data.patrols||[]){
   add('Patrols','Patrol',route.name,'Patrol',()=>patrolRun(route),'tour')
   for(const p of route.points)add('Checkpoints','Patrol',p.name,route.name+' · '+(p.floor||''),()=>patrolRun(route,p.name),[p.tag,p.nfc,p.note].join(' '))
 }
 for(const [kind,route] of Object.entries({equipment:'Equipment',restricted:'Restricted persons',visitors:'Visitors',notices:'Team',orders:'Post orders',shifts:'Schedule',locations:'Operations',contacts:'Operations',vehicles:'Operations',rules:'Operations'})){
   for(const r of data.tools[kind]||[]){
     const title=r.name||r.label||r.id
     const fields=Object.entries(r).filter(([key,v])=>typeof v==='string'&&key!=='photo'&&!v.startsWith('data:')).map(([,v])=>v).join(' ')

     if(kind==='restricted'){
       add('Restricted persons',route,title,r.notes,()=>jump(route,title),fields+(r.danger?' danger dangerous':''))
       continue
     }
     if(kind==='visitors'){
       const details=[r.company,r.expected,r.until,r.card,r.contact,r.area,r.phone,r.approver,r.chg,r.jira,r.grid,
         r.departed?'Checked out':'Checked in'].filter(Boolean).join(' · ')
       add('Visitors','Visitors',title,details,()=>{
         change('Visitors')
         const row=[...main.querySelectorAll('[data-visit-id]')].find(item=>item.dataset.visitId===r.id)
         row?.querySelector('.visitExpand[aria-expanded=false]')?.click()
         row?.scrollIntoView({block:'center'})
       })
       continue
     }
     add(appNames[route]||route,route,title,[r.assigned,r.details,r.notes,r.state,r.holder].filter(Boolean).join(' · '),()=>jump(route,title),fields)
   }
 }
 for(const [id,profile] of Object.entries(data.staffProfiles||{})){
   const person=data.staff?.find(row=>row.id===id)
   if(person?.enabled)add('People','Directory',profile.name||person.name,[profile.position,profile.phone,profile.email].filter(Boolean).join(' · '),()=>jump('Access',person.name))
 }
 for(const item of data.tools.equipmentHistory||[])add('Equipment history','Equipment',item.label,item.event,()=>change('Equipment'),item.by)
 for(const [,time,who,kind,value] of data.activity)add('Activity','Activity',who,value,()=>jump('Activity',value),kind+' '+new Date(time).toLocaleDateString())
 function close(){results.hidden=true;field.setAttribute('aria-expanded','false')}
 function render(){
   const query=normalizeQuery(field.value)
   results.scrollTop=0
   results.replaceChildren()
   if(!query){
     if(!recent().length)return close()
     el(results,'h3','Recent searches')
     for(const term of recent())button(results,term,()=>{field.value=term;render()})
     button(results,'Clear',()=>{sessionStorage.removeItem(historyKey);close()})
   }else{
     const groups=new Map()
     const digits=query.replace(/[^0-9]/g,'')
     for(const entry of index){
       const numeric=digits.length>=3&&!/[a-z]/i.test(query)&&entry.digits.includes(digits)
       const title=normalizeQuery(entry.title)
       entry.rank=title===query?0:title.startsWith(query)?1:title.includes(query)?2:numeric||entry.text.includes(query)?3:4
       if(!numeric&&!query.split(' ').every(word=>entry.text.includes(word)||entry.text.split(' ').some(v=>nearWord(word,v))))continue
       if(!groups.has(entry.group))groups.set(entry.group,[])
       groups.get(entry.group).push(entry)
     }
     const priority=group=>group==='Apps'?0:group==='Settings'?1:2
     for(const items of groups.values())items.sort((a,b)=>a.rank-b.rank)
     for(const [group,items] of [...groups].sort(([a,x],[b,y])=>priority(a)-priority(b)||x[0].rank-y[0].rank)){
       el(results,'h3',group+' · '+items.length)
       const list=el(results,'div')
       if(group==='Apps')list.className='launch-grid'
       const page=()=>{
         for(const item of items.splice(0,list.children.length?items.length:5)){
           const b=appButton(list,item.icon,item.title,()=>{
             sessionStorage.setItem(historyKey,JSON.stringify([field.value,...recent().filter(t=>t!==field.value)].slice(0,8)))
             close();item.action()
           })
           if(group!=='Apps')b.className='search-record'
           if(item.detail)el(b.lastChild,'small',item.detail.slice(0,155))
         }
         if(items.length){const more=button(list,'Show all '+group+' ('+items.length+' more)',()=>{more.remove();page()})}
       }
       page()
     }
     if(!groups.size)el(results,'p','No recent matches at '+data.site)
   const archive=el(results,'details')
   el(archive,'summary','Search full site history')
   for(const [kind,label] of Object.entries({activity:'Activity',passdowns:'Pass-downs',visitors:'Visitors',equipmentHistory:'Equipment history'})){
     let offset=0
     const section=el(archive,'div')
     const next=button(section,label,async()=>{
       next.disabled=true
       try{
         const response=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(token),'Content-Type':'application/json'},body:JSON.stringify({op:'searchHistory',expectedMember:data.id,kind,query:query.slice(0,120),offset})})
         if(!response.ok)throw Error()
         const page=await response.json()
         for(const row of page.hits){
           const card=el(section,'article')
           el(card,'strong',row.title+' · '+new Date(row.stamp).toLocaleString())
           el(card,'p',row.detail)
         }
         offset+=page.hits.length
         next.textContent=label+(page.more?' · Show more':' · '+offset+' found')
         section.append(next)
         next.disabled=!page.more
       }catch{next.disabled=false;next.textContent=label+' · Retry'}
     })
   }
   }
   results.hidden=false;field.setAttribute('aria-expanded','true')
 }
 field.oninput=render;field.onfocus=render
 search.onkeydown=e=>{
   if(e.key==='Escape'){field.focus();close()}
   if(results.hidden)return
   const options=[field,...results.querySelectorAll('button')]
   const position=options.indexOf(e.target)
   if(['ArrowDown','ArrowUp'].includes(e.key)){
     e.preventDefault();options[(position+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus()
   }
   if(e.key==='Enter'&&e.target===field)options[1]?.click()
 }
 search.onfocusout=e=>{if(!search.contains(e.relatedTarget))close()}
 if(!results.hidden)render()
}
