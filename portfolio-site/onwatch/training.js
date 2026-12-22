const hire={id:null,index:0,mark:'',date:''}
function trainingView(){
 if(!data.training){el(main,'p','Refresh the workspace to load training.');return}
 const {topics,packets}=data.training
 const all=topics.flat(),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Phoenix'}).format(new Date())
 const box=el(main,'section');box.className='hire'
 const packet=packets.find(p=>p.id===hire.id)
 const complete=r=>r.trainee&&r.trainer
 const group=()=>{const row=el(box,'div');row.className='row';return row}
 const select=p=>{
   hire.id=p.id;hire.mark='';hire.date=today
   const role=p.traineeId===data.id?'trainee':'trainer'
   hire.index=Math.max(0,p.rows.findIndex(r=>!r[role]))
   editing=false;draw()
 }
 if(!packet){
   el(box,'h3','New hire training')
   for(const p of packets){
     const line=el(box,'article')
     button(line,p.trainee,()=>select(p))
     el(line,'small',p.start+' · '+p.trainer+' · '+(p.submitted?'Submitted':p.rows.filter(complete).length+' / '+all.length+' complete'))
   }
   const create=el(box,'details')
   create.open=!packets.length
   el(create,'summary','＋  Start a packet')
   const trainee=input(create,'Officer',data.directory,data.name)
   const trainer=input(create,'Trainer',['Select trainer',...data.directory])
   const start=input(create,'Start date');start.type='date';start.value=today
   const warning=el(create,'p')
   button(create,'Start training',async()=>{
     if(!trainer.selectedIndex||trainer.value===trainee.value||!start.value)return warning.textContent='Select two different team members and a start date.'
     const id=crypto.randomUUID()
     await api({op:'trainingStart',id,trainee:trainee.value,trainer:trainer.value,start:start.value})
     const found=data.training.packets.find(p=>p.id===id)
     if(found)select(found)
   }).className='primary'
   return
 }
 const p=packet, side=p.traineeId===data.id?'trainee':p.trainerId===data.id?'trainer':null
 const count=p.rows.filter(complete).length
 const due=n=>new Date(Date.parse(p.start)+n*86400000).toISOString().slice(0,10)
 const bar=group()
 if(document.body.classList.contains('training-app'))el(box,'small',data.site+' · '+data.name)
 button(bar,'‹ Packets',()=>{hire.id=null;hire.mark='';editing=false;draw()})
 function print(phase){
   document.querySelector('.paper')?.remove()
   const paper=el(document.body,'div');paper.className='paper'
   let offset=0
   topics.forEach((rows,j)=>{
     if(phase==null||phase===j){
       const sheet=el(paper,'section')
       el(sheet,'h2','Security Officer – New Hire Phase Training')
       el(sheet,'div','Officer’s name   '+p.trainee+'     •     Start date   '+p.start)
       ;[7,14,30].forEach((n,i)=>el(sheet,'div','Phase '+(i+1)+' completion deadline  ·  Within '+n+' days     '+due(n)))
       el(sheet,'div','Trainer name   '+p.trainer)
       const table=el(sheet,'table')
       el(table,'caption','PHASE '+(j+1))
       const head=el(table,'tr')
       for(const label of ['Training topic','Date trained','Trainee initials','Trainer initials'])el(head,'th',label)
       rows.forEach((text,k)=>{
         const entry=p.rows[offset+k],row=el(table,'tr')
         for(const value of [text,entry.date,entry.trainee?.initials,entry.trainer?.initials])el(row,'td',value||'')
       })
       el(sheet,'small',p.submitted?'Submitted by '+p.submittedBy+' · '+new Date(p.submitted).toLocaleDateString():'Draft')
     }
     offset+=rows.length
   })
   if(location.hash==='#training-app')location.href='onwatch://print-training'
   else window.print()
 }
 button(bar,'Print packet',()=>print(null))
 el(box,'h3',p.trainee)
 el(box,'small','Trainer · '+p.trainer+'   /   Started '+p.start)
 const done=el(box,'progress');done.max=all.length;done.value=count;done.setAttribute('aria-label','Completed topics')
 el(box,'small',count+' of '+all.length+' signed by both'+(p.submitted?' · Submitted':''))
 const phases=group(),i=hire.index,row=p.rows[i]
 let offset=0,current
 topics.forEach((rows,j)=>{
   const start=offset,active=i>=start&&i<start+rows.length
   if(active)current=j
   const go=button(phases,'Phase '+(j+1),()=>{
     const next=p.rows.slice(start,start+rows.length).findIndex(r=>side?!r[side]:!complete(r))
     hire.index=start+Math.max(0,next);draw()
   })
   if(active)go.className='primary'
   offset+=rows.length
 })
 const start=topics.slice(0,current).flat().length
 const picker=el(box,'details')
 el(picker,'summary','Topic '+(i-start+1)+' / '+topics[current].length+'   ·   Due '+due([7,14,30][current]))
 topics[current].forEach((text,k)=>button(picker,(complete(p.rows[start+k])?'✓ ':'')+(k+1)+'. '+text,()=>{hire.index=start+k;draw()}))
 el(box,'h3',all[i])
 if(i===all.length-1)el(box,'small','Source text ends here. Confirm the full instruction with your trainer.')
 el(box,'p','Trainee  '+(row.trainee?.initials||'—')+'     ·     Trainer  '+(row.trainer?.initials||'—')+(row.date?'     ·     '+row.date:''))
 const command={id:p.id,previous:p.revision,index:i}
 if(side&&!p.submitted){
   if(!row[side]){
     const controls=group()
     const mark=input(controls,'Your initials · '+side,null,hire.mark)
     mark.maxLength=5;mark.style.width='110px';mark.oninput=()=>{hire.mark=mark.value.trim().toUpperCase()}
     const date=input(controls,'Date trained');date.type='date';date.min=p.start;date.max=today
     date.value=row.date||hire.date;date.disabled=!!row.date;date.onchange=()=>hire.date=date.value
     const hint=el(box,'small','Confirm only the topic shown. Your initials will carry forward.')
     const sign=button(box,'Initials and next',async()=>{
       if(!/^\p{L}{1,5}$/u.test(hire.mark)||!date.value||!date.validity.valid){
         hint.textContent='Enter 1–5 letters and a training date between the start date and today.';return
       }
       sign.disabled=true
       await api({...command,op:'trainingInitial',initials:hire.mark,date:date.value})
       sign.disabled=false
       const saved=data.training.packets.find(x=>x.id===p.id)
       if(hire.id!==p.id||tab!=='Training'||!saved?.rows[i][side])return
       const next=saved.rows.findIndex((r,k)=>k>i&&!r[side])
       hire.index=next>=0?next:Math.max(0,saved.rows.findIndex(r=>!r[side]))
       draw()
     })
     sign.className='primary sign'
   }else button(box,'Undo my initials',()=>api({...command,op:'trainingUndo'}))
 }
 const actions=group()
 button(actions,'Refresh',()=>api())
 button(actions,'‹ Previous',()=>{hire.index--;draw()}).disabled=i===0
 button(actions,'Next ›',()=>{hire.index++;draw()}).disabled=i===all.length-1
 button(actions,'Print phase',()=>print(current))
 if(!p.submitted&&count===all.length){
   button(box,'Submit packet',()=>{if(confirm('Submit and lock all three phases?'))api({...command,op:'trainingSubmit'})}).className='primary sign'
 }else if(!p.submitted&&side&&p.rows.every(r=>r[side]))el(box,'p','Your entries are complete. Waiting for the other participant.')
}
