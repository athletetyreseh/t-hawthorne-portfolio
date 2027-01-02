function openLeaderboard(){
     const dialog=el(document.body,'dialog')
     dialog.className='ratingDialog'
     dialog.addEventListener('close',()=>dialog.remove(),{once:true})
     dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()})
     const panel=el(dialog,'section')
     button(panel,'Close',()=>dialog.close()).className='ratingsClose'
     ratingLeaderboard(panel)
     dialog.showModal()
}
function profileRating(){
 const rating=data.rating
 if(rating){
   const card=button(main,'',openLeaderboard)

   card.className='scoreCard'
   card.setAttribute('aria-label',rating.score.toFixed(2)+' out of 5. Open employee leaderboard')
   el(card,'small','RATING')
   const score=el(card,'div',rating.score.toFixed(2));score.className='ratingNumber'
   el(score,'span','of 5.00')
   const stars=el(card,'div','★★★★★');stars.className='ratingStars'
   stars.style.setProperty('--filled',20*rating.score+'%')
   stars.setAttribute('aria-hidden','true')
   el(card,'span','›').className='ratingChevron'
 }
 const billing=el(main,'a','Billing')
 billing.href='/onwatch/billing/'
 billing.className='profileBilling'
 const slide=el(main,'label');el(slide,'span','Swipe to sign out').style.gridArea='1/1'
 slide.className='exitSlide'
 const bar=el(slide,'input')
 bar.type='range';bar.min=0;bar.max=100;bar.value=0
 bar.setAttribute('aria-label','Swipe to sign out')
 bar.oninput=()=>slide.style.setProperty('--progress',bar.value+'%')
 bar.onchange=()=>{
   if(+bar.value>=94&&confirm('Sign out? Your current shift will remain unchanged.'))leave()
   bar.value=0;bar.oninput()
 }
}
async function directChat(){
 const uid=data.id,session=token
 const box=el(main,'section');box.className='conversation'
 const peer=el(box,'select');peer.setAttribute('aria-label','Choose a teammate')
 peer.add(new Option('Choose a teammate',''))
 const status=el(box,'small','Loading contacts…')
 const thread=el(box,'div');thread.className='passdownThread'
 const form=el(box,'form'),input=el(form,'textarea')
 input.placeholder='Private message';input.maxLength=2000;input.required=true
 const send=el(form,'button','Send')
 form.hidden=true
 async function apiChat(fields){
   const res=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(session),'Content-Type':'application/json'},body:JSON.stringify({op:'chat',expectedMember:uid,...fields})})
   if(!res.ok)throw Error('Check your connection and site access.')
   return res.json()
 }
 let busy=false,last=0,retry=null
 async function update(post=false){
   if(busy||!peer.value||!box.isConnected)return
   const text=input.value.trim()
   if(post&&!text)return
   if(post&&retry?.message!==text)retry={message:text,id:crypto.randomUUID()}
   busy=true;peer.disabled=send.disabled=true
   try{
     const {messages}=await apiChat({peer:peer.value,...post?retry:{}})
     if(post){if(input.value.trim()===text)input.value='';retry=null}
     status.textContent=messages.length?'Most recent 100 messages':'Start a conversation'
     if(messages.at(-1)?.seq===last)return
     last=messages.at(-1)?.seq
     const follow=post||thread.scrollTop+thread.clientHeight>=thread.scrollHeight-40
     thread.replaceChildren()
     for(const m of messages){
       const line=el(thread,'article'),mine=m.sender===uid
       line.className='passdownMessage'+(mine?' mine':'')
       el(line,'small',(mine?'You':peer.selectedOptions[0].text)+' · '+new Date(m.stamp).toLocaleString())
       el(line,'div',m.message).className='passdownBubble'
     }
     if(follow)thread.scrollTop=thread.scrollHeight
   }catch(e){status.textContent=e.message}
   finally{busy=false;peer.disabled=send.disabled=false}
 }
 try{
   const {people}=await apiChat({})
   for(const p of people)peer.add(new Option(p.name+' · '+p.site,p.id))
   status.textContent=people.length?'Site and company teammates':'No other active teammates yet'
 }catch(e){status.textContent=e.message;return}
 peer.onchange=()=>{
   input.value='';last=0;retry=null;thread.replaceChildren()
   form.hidden=!peer.value;status.textContent=''
   update()
 }
 form.onsubmit=e=>{e.preventDefault();update(true)}
 const timer=setInterval(()=>{
   if(!box.isConnected||session!==token)return clearInterval(timer)
   if(!document.hidden)update()
 },5000)
}

async function ratingLeaderboard(parent){
 const page=el(parent,'section');page.className='ratingPage'
 const loading=el(page,'p','Loading employee ratings…')
 const currentSite=data.id
 try{
   const response=await fetch('/onwatch/v1',{
     method:'POST',headers:{Authorization:auth(token),'Content-Type':'application/json'},
     body:JSON.stringify({op:'leaderboard',expectedMember:currentSite})
   })
   if(!response.ok)throw Error('Could not load the leaderboard.')
   const {employees,site,targets}=await response.json()
   if(!page.isConnected||currentSite!==data?.id)return
   function list(restore){
     page.replaceChildren()
     el(page,'h2','Employee leaderboard')
     el(page,'p',site+' · All recorded activity')
     const rows=el(page,'ol');rows.className='ratingRows'
     employees.forEach(employee=>{
       const row=button(el(rows,'li'),'',()=>details(employee))
       el(row,'span','#'+employee.rank).className='employeeRank'
       el(row,'span',initials(employee.name)).className='site-avatar'
       const identity=el(row,'span')
       el(identity,'strong',employee.name)
       el(identity,'small',employee.id===currentSite?'You · '+employee.role:employee.role)
       el(row,'strong',employee.score.toFixed(2)).className='employeeScore'
       el(row,'span','›').setAttribute('aria-hidden','true')
       if(restore===employee.id)row.focus()
     })
   }
   function details(employee){
     page.replaceChildren()
     button(page,'← Leaderboard',()=>list(employee.id)).focus()
     el(page,'h2',employee.name)
     el(page,'p','#'+employee.rank+' at '+site+' · '+employee.score.toFixed(2)+' of 5.00')
     for(const [field,label,unit] of [
       ['days','Attendance','days clocked in'],['scans','Checkpoint scans','recorded scans'],['reports','Reports','submitted reports']
     ]){
       const section=el(page,'article');section.className='ratingMetric'
       el(section,'h3',label)
       el(section,'p',employee[field]+' '+unit+' · target '+targets[field])
       const meter=el(section,'progress')
       meter.max=targets[field];meter.value=Math.min(targets[field],employee[field])
       meter.setAttribute('aria-label',label+' progress toward target')
       el(section,'small',Math.round(100*Math.min(1,employee[field]/targets[field]))+'% of target')
     }
     el(page,'p','The score averages the three percentages, capped at 100% each. Attendance counts distinct local days with a recorded clock-in. Reports exclude archived reports.')
   }
   list()
 }catch{
   loading.textContent='Could not load employee ratings.'
   button(page,'Retry',()=>{page.remove();ratingLeaderboard(parent)})
 }
}
