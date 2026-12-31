const reportSpecs=[
  [
    "Daily activity report",
    "*Date & time",
    "*Incident type",
    "*Location",
    "*Description",
    "Photo:4",
    "Upload:3",
    "*Initials"
  ],
  [
    "Incident report",
    "*Date & time",
    "*Incident type",
    "*Location",
    "*Subject name",
    "*Address",
    "*Phone",
    "*Description",
    "#Emergency response",
    "Medical care refused?",
    "Phoenix Police on site?",
    "Phoenix Fire on site?",
    "Officer and badge",
    "#Witnesses",
    "Witnesses available?",
    "Witness 1 name",
    "Witness 1 address",
    "Witness 1 phone",
    "Witness 1 statement",
    "Witness 2 name",
    "Witness 2 address",
    "Witness 2 phone",
    "Witness 2 statement",
    "#Injuries and damage",
    "Bodily injuries?",
    "Draw injury",
    "Insurance?",
    "Insurer",
    "Policy number",
    "Vehicle make",
    "Vehicle model",
    "License plate",
    "Property damage",
    "#Notifications",
    "*Primary contact notified?",
    "Secondary contact notified?",
    "Management notified?",
    "Photo:10",
    "Upload:10",
    "*Signature"
  ],
  [
    "Maintenance",
    "*Date",
    "*Time",
    "*Maintenance category",
    "*Issue type",
    "*Location",
    "*Detailed location",
    "*Description",
    "Photo:3",
    "Upload:3",
    "*Signature"
  ],
  [
    "Lost & found",
    "*Date",
    "*Time",
    "*Property category",
    "*Item type",
    "*Where found",
    "*Found by",
    "Notes",
    "*Storage location",
    "*Item photo",
    "Photo:1",
    "Upload:1",
    "*Signature"
  ],
  [
    "Guard check-in",
    "*Date",
    "*Time",
    "Location",
    "*Officer relieved or N/A",
    "*Equipment working?",
    "*Malfunction details",
    "*Keys and HID received?",
    "*Keys and HID photo",
    "*Key count",
    "Replacement and damage notes",
    "Damage photo",
    "*Radio photo",
    "*Body camera photo",
    "*Guard card photo",
    "*Signature"
  ],
  [
    "Golf cart check out / in",
    "*Date & time",
    "*Cart handoff",
    "*New damage?",
    "Damage notes",
    "Draw cart damage",
    "*Rear and plate photo",
    "*Front photo",
    "Photo:3",
    "*Signature"
  ],
  [
    "Supplemental report",
    "*Date",
    "*Time",
    "*Original report number",
    "*Incident type",
    "*Location",
    "*Detailed location",
    "*Agencies",
    "*Other agency",
    "*Subject 1 name",
    "*Subject 1 address",
    "*Subject 1 phone",
    "*Subject 1 vehicle",
    "#Subject 2",
    "Subject 2 name",
    "Subject 2 address",
    "Subject 2 phone",
    "Subject 2 vehicle",
    "#Subject 3",
    "Subject 3 name",
    "Subject 3 address",
    "Subject 3 phone",
    "Subject 3 vehicle",
    "#Supplement",
    "*Description",
    "Photo:4",
    "Upload:4",
    "Draw vehicle 1",
    "Draw vehicle 2",
    "Draw injury",
    "*Signature"
  ],
  [
    "Incident report \u00b7 General",
    "*Date & time",
    "*Incident type",
    "*Location",
    "*Subject name",
    "*Address",
    "*Phone",
    "*Description",
    "#Emergency response",
    "Medical care refused?",
    "Phoenix Police on site?",
    "Phoenix Fire on site?",
    "Officer and badge",
    "#Witnesses",
    "Witnesses available?",
    "Witness 1 name",
    "Witness 1 address",
    "Witness 1 phone",
    "Witness 1 statement",
    "Witness 2 name",
    "Witness 2 address",
    "Witness 2 phone",
    "Witness 2 statement",
    "#Injuries and damage",
    "Bodily injuries?",
    "Draw injury",
    "Insurance?",
    "Insurer",
    "Policy number",
    "Vehicle make",
    "Vehicle model",
    "License plate",
    "Property damage",
    "#Notifications",
    "*Site lead notified?",
    "Secondary contact notified?",
    "Management notified?",
    "Photo:10",
    "Upload:10",
    "*Signature"
  ],
  [
    "IPSA \u00b7 Lost & found",
    "*Date",
    "*Time",
    "*Property category",
    "*Item type",
    "*Where found",
    "*Found by",
    "Notes",
    "Workspeed number",
    "*Storage location",
    "*Item photo",
    "Photo:1",
    "Upload:1",
    "Signature"
  ],
  [
    "IPSA \u00b7 Maintenance",
    "*Maintenance category",
    "*Issue type",
    "*Location",
    "*Detailed location",
    "Block 23 DAR or incident filed?",
    "*Description",
    "Photo:3",
    "Upload:3",
    "*Signature"
  ]
]
const incidentOptions=[
  "ACCESS CONTROL \u00b7 1",
  "ACCIDENT TRIP AND FALL \u00b7 2",
  "ALARM \u00b7 3",
  "ASSAULT \u00b7 4",
  "ASSAULT / AGGRAVATED \u00b7 5",
  "ASSAULT WITH WEAPON \u00b7 6",
  "BODILY FLUIDS \u00b7 7",
  "BOMB THREAT \u00b7 8",
  "CCTV REPORT \u00b7 9",
  "CODE OF CONDUCT VIOLATION \u00b7 10",
  "NOISE COMPLAINT (CONSTRUCTION) \u00b7 11",
  "DISTURBANCE \u00b7 13",
  "DRONE RELATED \u00b7 14",
  "ELEVATOR / ESCALATOR / STARTUP / SHUTDOWN \u00b7 15",
  "ELEVATOR / ESCALATOR / DAMAGE \u00b7 16",
  "ELEVATOR / ESCALATOR / INJURED \u00b7 17",
  "ELEVATOR INSPECTIONS / DAILY / MONTHLY \u00b7 18",
  "EMERGENCY DRILL \u00b7 19",
  "EMERGENCY / HOMICIDE \u00b7 20",
  "EMERGENCY / MEDICAL \u00b7 21",
  "EMERGENCY / OTHER \u00b7 22",
  "ENFORCE PROPERTY RULES \u00b7 23",
  "EQUIPMENT ISSUE \u00b7 24",
  "ESCORT / ASSIST \u00b7 25",
  "FENCE LINE INSPECTION \u00b7 26",
  "FIRE \u00b7 27",
  "FIRE WATCH INSPECTIONS \u00b7 28",
  "FLOODING \u00b7 29",
  "FRAUD \u00b7 30",
  "GARAGE PAY STATION INCIDENT \u00b7 31",
  "GAS LEAK \u00b7 32",
  "GRAFFITI \u00b7 33",
  "HAZARD \u00b7 34",
  "INFORMATION REPORT \u00b7 35",
  "LIGHTING INSPECTION \u00b7 37",
  "JUMP START \u00b7 38",
  "LEWDNESS / INDECENT EXPOSURE \u00b7 39",
  "LIGHT OUT / ISSUE \u00b7 40",
  "LOST / FOUND \u00b7 41",
  "MAINTENANCE REQUEST \u00b7 42",
  "MISSING / FOUND CHILD \u00b7 43",
  "MOTORIST JUMP START \u00b7 44",
  "MOTOR VEHICLE RELATED \u00b7 45",
  "NOISE COMPLAINT (NON-CONSTRUCTION) \u00b7 46",
  "ORGANIZED RETAIL THEFT \u00b7 47",
  "PARKING ENFORCEMENT \u00b7 48",
  "PARKING GATE / ARM DAMAGE \u00b7 49",
  "PARKING VIOLATION \u00b7 50",
  "PATROLS / GENERAL INSPECTION \u00b7 51",
  "PERSONAL ACCIDENT / INJURY \u00b7 52",
  "PIPE LEAK \u00b7 53",
  "POWER FAILURE \u00b7 54",
  "PROPERTY DAMAGE \u00b7 55",
  "PROTEST / GATHERING / SPECIAL EVENT \u00b7 56",
  "RELEASE OF FOUND PROPERTY \u00b7 57",
  "SEXUAL OFFENSE \u00b7 58",
  "SHOPLIFTING \u00b7 59",
  "ACCIDENT SLIP AND FALL \u00b7 60",
  "SOLICITING \u00b7 61",
  "START OF SHIFT REPORT \u00b7 62",
  "SUSPICIOUS ACTIVITY \u00b7 63",
  "SUSPICIOUS ACTIVITY (PERSON/VEHICLE) \u00b7 64",
  "THEFT \u00b7 66",
  "THEFT FROM VEHICLE \u00b7 67",
  "TRASH / LITTERING \u00b7 68",
  "TRESPASS / ARREST \u00b7 69",
  "TRESPASS / ASKED TO LEAVE \u00b7 70",
  "TRESPASS / TRESPASSER ON SITE \u00b7 71",
  "UNSECURE DOOR / GATE \u00b7 73",
  "VANDALISM \u00b7 74",
  "VEHICLE ACCIDENT \u00b7 75",
  "WILD ANIMAL \u00b7 76",
  "DAILY CHECKS / INSPECTIONS / TASK \u00b7 77",
  "HOUSEKEEPING \u00b7 77",
  "CityScape Dispatch Report \u00b7 N/A"
]
function siteIncidentOptions(){
 return data.incidentCategories?.filter(category=>category.visible).map(category=>category.name+' · '+category.code)||incidentOptions
}
function reportEditor(source,selection,resume=false){
 const dialog=el(document.body,'dialog')
 dialog.className='report-editor'
 dialog.setAttribute('aria-label','Create report')
 dialog.onclose=()=>dialog.remove()
 dialog.showModal()
 const key='ow.drafts.'+data.id
 const drafts=()=>JSON.parse(localStorage.getItem(key)||'{}')
 const templates=reportSpecs.map(([name,...fields],form)=>({name,form,fields})).filter(t=>t.form!==5||data.site==='CityScape')
 for(const form of data.tools.forms||[])if(!form.archived)templates.push({name:form.id,form:12,schema:form.fields})
 function begin(t,copy={},saved=false){
   dialog.replaceChildren()
   const time=new Date(Date.now()-7*3600000).toISOString().slice(0,16)
   const report=saved?copy:{id:crypto.randomUUID(),form:t.form,template:t.form<7?data.site+' · '+t.name:t.name,site:data.site,state:'New',priority:'Routine',Date:time.slice(0,10),Time:time.slice(11),'Date & time':time.replace('T',' ')}
   if(t.schema)report.schema=t.schema
   el(dialog,'h2',t.name)
   const form=el(dialog,'form')
   const controls=[],files=new Map()
   const status=el(dialog,'output')
   const attachmentKey=key+'.'+report.id
   function field(label,type,required,name,ifYes){
     const parent=el(form,'label',label+(required?' *':''))
     const previous=controls.at(-1)
     const item={name,parent,required,enabled:()=>!ifYes||previous?.value()==='Yes'}
     controls.push(item)
     if(type==='Signature'||type==='Drawing'){
       const canvas=el(parent,'canvas')
       canvas.width=680;canvas.height=360
       const ctx=canvas.getContext('2d')
       ctx.scale(2,2);ctx.strokeStyle='white';ctx.lineWidth=2
       let path=saved?report[name]||'':name==='Initials'?copy.Initials||'':''
       function paint(){
         ctx.clearRect(0,0,340,180);ctx.beginPath()
         for(const point of path.split(';')){
           const [op,x,y]=point.split(',')
           if(op==='M')ctx.moveTo(+x,+y)
           if(op==='L')ctx.lineTo(+x,+y)
         }
         ctx.stroke()
       }
       function point(e,op){
         const box=canvas.getBoundingClientRect()
         path+=op+','+Math.round(340*(e.clientX-box.left)/box.width)+','+Math.round(180*(e.clientY-box.top)/box.height)+';'
         paint()
       }
       canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);point(e,'M')}
       canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))point(e,'L')}
       button(parent,'↶ Undo',()=>{path=path.slice(0,Math.max(0,path.lastIndexOf('M,')));paint()})
       paint()
       item.value=()=>path.includes('L,')?path:''
       return
     }
     const control=el(parent,type==='Notes'?'textarea':type==='Yes or no'||type==='Priority'?'select':'input')
     item.control=control
     if(type==='Notes')dictate(parent,control)
     if(type==='Photo'||type==='Files'){
       control.type='file';control.multiple=type==='Files'
       if(type==='Photo')control.accept='image/*'
       const clear=button(parent,'Remove files',()=>{control.value='';clear.hidden=true})
       clear.hidden=true
       control.onchange=()=>clear.hidden=!control.files.length
       item.value=()=>control.files.length?'attached':''
       item.file=true
       return
     }
     if(type==='Yes or no')for(const choice of ['','Yes','No'])el(control,'option',choice)
     if(name==='priority')for(const priority of ['Routine','Important','Urgent'])el(control,'option',priority)
     if(control.tagName==='INPUT')control.type=({'Date & time':'datetime-local',Date:'date',Time:'time',Number:'number'})[type]||'text'
     if(type==='Date'||type==='Date & time'){
       control.addEventListener('click',()=>{
         try{control.showPicker?.()}catch{ /* Native editing remains available. */ }
       })
     }
     if(type==='Incident type'){
       const choices=siteIncidentOptions()
       control.placeholder='Search incident types'
       control.autocomplete='off'
       let selected=report[name]??copy[name]??''
       control.value=selected
       const results=el(parent,'div')
       results.style.cssText='max-height: min(240px,35dvh);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y'
       results.hidden=true
       function filterTypes(query){
         results.replaceChildren()
         for(const option of choices){
           if(!option.toLowerCase().includes(query.trim().toLowerCase()))continue
           const row=button(results,option,()=>{
             selected=control.value=option
             results.hidden=true
             control.blur()
             control.dispatchEvent(new Event('change',{bubbles:true}))
           })
           row.type='button'
           row.style.cssText='display:block;width:100%;min-height:48px;text-align:left'
         }
         if(!results.childElementCount)el(results,'small','No matching incident types')
         results.scrollTop=0
         results.hidden=false
       }
       control.onfocus=()=>{control.select();filterTypes('')}
       control.oninput=()=>filterTypes(control.value)
       parent.onfocusout=event=>{
         if(!parent.contains(event.relatedTarget)){
           control.value=selected
           results.hidden=true
         }
       }
       item.value=()=>selected
       return
     }
     if(type==='Location'){
       const list=el(parent,'datalist');list.id=crypto.randomUUID();control.setAttribute('list',list.id)
       for(const v of [data.site,'Garage','Lobby','Loading bay',...(data.tools.locations||[]).map(x=>x.name)])el(list,'option',v)
     }
     control.value=report[name]??copy[name]??''
     item.value=()=>control.type==='datetime-local'?control.value.replace('T',' '):control.value.trim()
   }
   if(data.role==='Site manager')field('Priority','Priority',false,'priority',false)
   if(t.schema)t.schema.forEach((f,i)=>{
     const name=['Incident type','Location','Signature'].includes(f.type)?f.type:(f.type==='Drawing'?'Draw ':'')+(i+1)+'. '+f.label+(f.type==='Photo'?' photo':'')
     field(f.label,f.type,f.required,name,f.ifYes)
   })
   else for(const spec of t.fields){
     if(spec.startsWith('#')){el(form,'h3',spec.slice(1));continue}
     if(/^(Photo|Upload):/.test(spec))continue
     const name=spec.replace(/^\*/,'')
     const type=/photo$/i.test(name)?'Photo':/^(Signature|Initials)$/.test(name)?'Signature':name.startsWith('Draw ')?'Drawing':name.endsWith('?')?'Yes or no':/Description|notes|statement|details/i.test(name)?'Notes':name
     field(name,type,spec.startsWith('*'),name,false)
   }
   const checklist=el(form,'section')
   let checklistCategory
   function refreshChecklist(){
     const choice=controls.find(item=>item.name==='Incident type')?.value()
     if(choice===checklistCategory)return
     checklistCategory=choice
     checklist.replaceChildren()
     const category=data.incidentCategories?.find(item=>item.name+' · '+item.code===choice)
     for(const [index,question] of (category?.checklist||[]).entries()){
       const answer=el(el(checklist,'label',question),'textarea')
       answer.name='Checklist '+(index+1)+' · '+question
       answer.value=report[answer.name]||copy[answer.name]||''
     }
   }
   field('Attach files','Files',false,'Attachments',false)
   function refresh(){for(const c of controls)c.parent.hidden=!c.enabled()}
   form.onchange=()=>{refresh();refreshChecklist()};form.onsubmit=e=>e.preventDefault();refresh();refreshChecklist()
   function collect(validate){
     files.clear()
     for(const name of Object.keys(report))if(name.startsWith('Checklist '))delete report[name]
     for(const answer of checklist.querySelectorAll('textarea'))report[answer.name]=answer.value.trim()
     for(const old of report.evidence||[])delete report[old.field]
     report.evidence=[]
     for(const c of controls){
       if(!c.enabled()){delete report[c.name];continue}
       const value=c.value()
       if(validate&&c.required&&!value){c.parent.scrollIntoView();c.control?.focus();throw Error('Complete '+c.name)}
       if(!c.file){report[c.name]=value;continue}
       for(const file of c.control.files){
         if(!file.size||file.size>8388608)throw Error('Choose files up to 8 MiB each.')
         const field=c.name==='Attachments'?'Additional file '+(files.size+1):c.name
         const id=crypto.randomUUID()
         files.set(id,file)
         report[field]='ow-file/'+id
         report.evidence.push({field,id,name:file.name.slice(0,160)})
       }
     }
     if(validate&&t.form===6&&!data.reports.some(r=>r.form!==6&&'OW-'+r.id.slice(0,8).toUpperCase()===report['Original report number'].toUpperCase()))throw Error('Enter an existing OW report number.')
   }
   const save=button(dialog,'Save draft',async()=>{
     try{
       collect(false)
       const groups=controls.filter(c=>c.file&&c.enabled()&&c.control.files.length).map(c=>[c.name,Array.from(c.control.files)])
       if(groups.length||report.hasFiles)await draftFiles('put',attachmentKey,groups)
       report.hasFiles=!!groups.length
       const draft={...report,evidence:[]}
       for(const f of report.evidence)delete draft[f.field]
       localStorage.setItem(key,JSON.stringify({...drafts(),[draft.id]:draft}))
       dialog.close()
       if(tab==='Reports'||tab==='My reports'||tab==='Home')draw()
     }catch(e){status.textContent=e.message}
   })
   const reuse=input(dialog,'Save as template on this browser');reuse.type='checkbox'
   const title=input(dialog,'Template name',null,t.name);title.parentElement.hidden=true
   reuse.onchange=()=>title.parentElement.hidden=!reuse.checked
   const cancel=button(dialog,'Cancel',()=>dialog.close())
   let frozen=false
   const submit=button(dialog,'Review report',async()=>{
     try{
       if(!frozen){
         collect(true)
         if(!confirm(report.template+'\n\n'+controls.filter(c=>c.enabled()&&c.value()).map(c=>c.name+' · '+(c.control?c.value():'Signed')).join('\n')+'\n\nSubmit report?'))return
         if(reuse.checked){
           const values={form:report.form,template:report.template}
           for(const [k,v] of Object.entries(report))if(typeof v==='string'&&!/date|time|signature|^draw |photo|^id$|^site$|^state$|^revision$/i.test(k)&&!v.startsWith('ow-file/')&&!v.startsWith('data:'))values[k]=v
           templateStore().write({id:report.id,name:title.value.trim()||t.name,values,star:false,color:'#68c6ac'})
         }
         delete report.hasFiles
         report.submitted=report.updated=Date.now()
         frozen=true;save.disabled=true;form.inert=true
       }
       submit.disabled=cancel.disabled=true
       status.textContent='Submitting…'
       const headers={Authorization:auth(token)}
       const response=await fetch('/onwatch/v1',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({expectedMember:data.id,op:'sync',reports:[report]})})
       if(!response.ok||!(await response.json()).accepted?.includes(report.id))throw Error('Submission unconfirmed. Retry this report.')
       for(const [id,file] of files){
         const upload=await fetch('/onwatch/evidence?report='+report.id+'&file='+id,{method:'PUT',headers,body:file})
         if(!upload.ok)throw Error('Report filed. Retry to finish uploading '+file.name)
       }
       draftFiles('delete',attachmentKey).catch(()=>{})
       const remaining=drafts();delete remaining[report.id];localStorage.setItem(key,JSON.stringify(remaining))
       dialog.close();tab=data.rights.includes('reports')?'Reports':'My reports';editing=false;await api()
     }catch(e){status.textContent=e.message;if(frozen)submit.textContent='Retry'}
     finally{submit.disabled=cancel.disabled=false}
   })
   if(saved&&report.hasFiles){
     form.inert=true;save.disabled=submit.disabled=true
     draftFiles('get',attachmentKey).then(groups=>{
       if(!groups?.length)throw Error('Missing files')
       for(const [name,items] of groups){
         const field=controls.find(c=>c.name===name).control
         const transfer=new DataTransfer()
         for(const file of items)transfer.items.add(file)
         field.files=transfer.files
         field.onchange()
       }
       form.inert=false;save.disabled=submit.disabled=false
     }).catch(()=>status.textContent='Could not restore the saved attachments on this browser.')
   }
   submit.className='primary'
   dialog.oncancel=e=>{if(submit.disabled)e.preventDefault()}
   dialog.scrollTop=0
 }
 const matching=r=>templates.find(t=>t.form===Number(r.form)&&(t.form!==12||t.name===r.template))
 if(selection){begin(selection.template,selection.values);return}
 if(source&&matching(source)){begin(matching(source),source,resume);return}
 button(dialog,'Close',()=>dialog.close())
 el(dialog,'h2','Create report')
 for(const draft of Object.values(drafts()))if(matching(draft))button(dialog,'Resume · '+draft.template,()=>begin(matching(draft),draft,true))
 const query=el(dialog,'input');query.type='search';query.placeholder='Search forms or incident types'
 const choices=el(dialog,'div')
 function filter(){
   choices.replaceChildren()
   const terms=query.value.toLowerCase().trim().split(/\s+/)
   const match=s=>terms.every(word=>s.toLowerCase().includes(word))
   for(const t of templates){
     if(match(t.name+(t.form===0?' DAR':'')))button(choices,t.name,()=>begin(t)).className='choice'
     if(query.value.trim()&&[0,1,7].includes(t.form))for(const type of siteIncidentOptions().filter(match))
       button(choices,t.name+' → '+type,()=>begin(t,{'Incident type':type})).className='choice'
   }
 }
 query.oninput=filter;filter();query.focus()
}

async function draftFiles(action,key,value){
 const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('onwatch-report-files',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('files')
   request.onerror=()=>reject(request.error)
   request.onsuccess=()=>resolve(request.result)
 })
 try{
   return await new Promise((resolve,reject)=>{
     const tx=db.transaction('files',action==='get'?'readonly':'readwrite')
     const store=tx.objectStore('files')
     const request=action==='put'?store.put(value,key):store[action](key)
     tx.oncomplete=()=>resolve(request.result)
     tx.onabort=()=>reject(tx.error)
   })
 }finally{db.close()}
}
function dictate(parent,control){
 const Engine=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!Engine)return
 const speech=new Engine()
 speech.continuous=true
 speech.interimResults=false
 let active=false,start,end
 const microphone=button(parent,'Dictate',()=>{
   if(active){speech.stop();return}
   start=control.selectionStart
   end=control.selectionEnd
   speech.start()
   active=true
   microphone.textContent='Stop dictation'
 })
 speech.onresult=e=>{
   for(let i=e.resultIndex;i<e.results.length;i++){
     if(!e.results[i].isFinal)continue
     const prefix=start&&/\S/.test(control.value[start-1])?' ':''
     control.setRangeText(prefix+e.results[i][0].transcript.trim(),start,end,'end')
     start=end=control.selectionEnd
   }
 }
 speech.onend=()=>{active=false;microphone.textContent='Dictate'}
 speech.onerror=()=>{el(parent,'small','Dictation unavailable. Check microphone access.')}
 parent.closest('dialog').addEventListener('close',()=>speech.abort(),{once:true})
}

function dateRange(start,end,apply){
 const d=el(document.body,'dialog');d.className='report-editor';d.onclose=()=>d.remove()
 let month=new Date((start.value||new Date().toLocaleDateString('sv-SE')).slice(0,7)+'-01T12:00'),first=''
 function draw(){
   d.replaceChildren()
   const bar=el(d,'div');bar.className='row'
   const move=n=>{month.setMonth(month.getMonth()+n);draw()}
   button(bar,'‹',()=>move(-1))
   el(bar,'strong',month.toLocaleDateString('en-US',{month:'long',year:'numeric'}))
   button(bar,'›',()=>move(1))
   el(d,'p',first?first+' · Select last date':'Select first date')
   const grid=el(d,'div');grid.className='rangeGrid'
   for(const day of 'SMTWTFS')el(grid,'small',day)
   for(let i=0;i<month.getDay();i++)el(grid,'span')
   for(let i=1;i<=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();i++){
     const key=new Date(month.getFullYear(),month.getMonth(),i).toLocaleDateString('sv-SE')
     const b=button(grid,i,()=>{
       if(!first){first=key;draw();return}
       const pair=[first,key].sort();start.value=pair[0];end.value=pair[1];apply();d.close()
     })
     if(first===key||!first&&key>=start.value&&key<=end.value)b.className='primary'
   }
   button(d,'Cancel',()=>d.close())
 }
 draw();d.showModal()
}
function reportPreview(row,plus,r,id){
 let timer,preview
 function close(){clearTimeout(timer);preview?.remove();preview=null}
 async function open(host){
   const status=el(host,'p','Preparing PDF…')
   try{
     const response=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(token),'Content-Type':'application/json'},body:JSON.stringify({op:'reportPdf',id:r.id,expectedMember:data.id})})
     if(!response.ok||!response.headers.get('content-type')?.includes('application/pdf'))throw Error()
     const blob=await response.blob()
     if(!host.isConnected)return
     status.remove()
     const url=URL.createObjectURL(blob)
     const link=el(host,'a','Download PDF');link.href=url;link.download=id+'.pdf'
     const frame=el(host,'iframe');frame.title=id;frame.src=url
     const observer=new MutationObserver(()=>{if(!host.isConnected){URL.revokeObjectURL(url);observer.disconnect()}})
     observer.observe(document.body,{subtree:true,childList:true})
   }catch{status.textContent='PDF unavailable. Check attachments and retry.'}
 }
 plus.onmouseenter=()=>{timer=setTimeout(()=>{
   if(!plus.isConnected)return
   preview=el(row.querySelector('summary'),'aside');preview.className='pdfPeek'
   preview.style.top=Math.max(8,Math.min(innerHeight*.33,plus.getBoundingClientRect().top-100))+'px'
   open(preview)
 },400)}
 plus.onmouseleave=close
 row.ontoggle=close
 button(row,'View PDF',()=>{
   const d=el(document.body,'dialog');d.className='report-editor pdfDialog'
   button(d,'Close',()=>d.close());d.onclose=()=>d.remove();d.showModal();open(d)
 })
}
function templateStore(){
 const key='ow.personalTemplates.'+JSON.stringify([data.site,data.id])
 return {read:()=>JSON.parse(localStorage.getItem(key)||'{}'),write:item=>localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)||'{}'),[item.id]:item}))}
}
function personalTemplates(parent){
 const store=templateStore()
 el(parent,'small','Saved on this browser. Select Save as template while filing a report.')
 const grid=el(parent,'div');grid.className='templateGrid'
 function draw(){
   grid.replaceChildren()
   for(const item of Object.values(store.read()).sort((a,b)=>Number(b.star)-Number(a.star))){
     const card=el(grid,'article');card.style.borderTop='4px solid '+item.color
     button(card,item.name,()=>reportEditor(item.values)).className='templateOpen'
     el(card,'small',item.values.template)
     button(card,item.star?'★':'☆',()=>{item.star=!item.star;store.write(item);draw()}).ariaLabel=item.star?'Unstar':'Star'
     button(card,'Rename',()=>{const name=prompt('Template name',item.name)?.trim();if(name){item.name=name;store.write(item);draw()}})
     const color=el(card,'input');color.type='color';color.value=item.color;color.ariaLabel='Card color'
     color.onchange=()=>{item.color=color.value;store.write(item);draw()}
   }
 }
 draw()
}
