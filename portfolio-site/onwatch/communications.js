function profileRating(){
 const r=data.rating
 if(r){
   const card=el(main,'section');card.className='scoreCard'
   el(card,'small','SITE ACTIVITY RATING')
   el(card,'h2',r.scans+r.days+r.reports?r.score.toFixed(2)+' / 5':'No activity yet')
   el(card,'p',r.scans+' scans · '+r.reports+' reports · '+r.days+' days clocked in')
   el(card,'small','Equal weight for 100 scans, 10 reports and 10 attendance days. Based on recorded site activity.')
 }
 const slide=el(main,'label');el(slide,'span','Swipe to sign out').style.gridArea='1/1'
 slide.className='exitSlide'
 const bar=el(slide,'input')
 bar.type='range';bar.min=0;bar.max=100;bar.value=0
 bar.onchange=()=>{
   if(+bar.value>=94&&confirm('Sign out? Your current shift will remain unchanged.'))leave()
   bar.value=0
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
