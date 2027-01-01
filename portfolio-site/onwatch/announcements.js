const newsFilters=['All categories','All active','Any time']
let newsId='',newsJump=false
function openNotice(id){
 newsId=id
 newsJump=!!id
 newsFilters.splice(0,3,'All categories','All active','Any time')
}
function newsTitle(n){return n.category==='Be on the lookout'?'⚠ BOLO · Be on the lookout':n.category||'Announcement'}
function newsColor(n){return ['#58d69d','#ff6269','#a996ff','#75c4ff','#ffc568','#ff8955'][noticeCategories.indexOf(n.category)]||'#58d69d'}
function unreadNews(){return (data.tools.notices||[]).filter(n=>n.current&&!n.read).sort((a,b)=>b.stamp-a.stamp)}
function noticeTransition(){return data.nextNoticeChange&&Date.now()>=data.nextNoticeChange}
function attention(t){
 if(t==='Team')return unreadNews().length
 if(t==='Post orders')return data.tools.orders?.filter(x=>!x.seen).length
 if(t==='Equipment')return data.tools.equipment?.filter(x=>x.issue).length
 if(t==='Access')return data.joins?.length
 if(t==='Shift')return data.clockReviews?.length
}
function newsText(parent,text){
 for(const line of text.split('\n')){
  const p=el(parent,'div')
  for(const part of line.split(/(\*\*[^*]+\*\*|_[^_]+_|~~[^~]+~~)/g)){
   const tag=part.startsWith('**')&&part.endsWith('**')?'strong':part.startsWith('~~')&&part.endsWith('~~')?'s':part.startsWith('_')&&part.endsWith('_')?'em':''
   const size=tag==='em'?1:2
   if(tag&&part.length>2*size)el(p,tag,part.slice(size,-size))
   else p.append(part)
  }
  if(!line)el(p,'br')
 }
}
function newsMedia(parent,files,remove){
 files.forEach((f,i)=>{
  const box=el(parent,'div')
  if(f.src.startsWith('data:image/')){
   const pic=el(box,'img');pic.src=f.src;pic.alt=f.name
  }else{
   const link=el(box,'a',f.name);link.href=f.src;link.download=f.name
   if(document.body.classList.contains('news-app')){
    link.onclick=e=>{
     e.preventDefault()
     const bytes=Uint8Array.from(atob(f.src.split(',')[1]),v=>v.charCodeAt(0))
     if(f.src.startsWith('data:text'))el(box,'pre',new TextDecoder().decode(bytes))
     else {document.querySelectorAll('[data-save-pdf]').forEach(a=>delete a.dataset.savePdf);link.dataset.savePdf=f.src.split(',')[1];location.href='onwatch://save-pdf'}
    }
   }
  }
  if(remove)button(box,'Remove',()=>remove(i))
 })
}
function announcements(parent){
 const root=el(parent,'div');root.className='news'
 const row=el(root,'div');row.className='news-tools'
 if(data.noticePeople)button(row,'✉  Post message',()=>composeNews(root)).className='publish'
 const options=[['All categories',...noticeCategories],['All active','Acknowledged','Unacknowledged','Acknowledged and archived','Archived','All including archived'],['Any time','Current','Current and future','Future','Expired','Draft','Completed']]
 options.forEach((list,i)=>{
  const sel=input(row,['Category','Acknowledgment','Timing'][i],list,newsFilters[i])
  sel.onchange=e=>{e.stopPropagation();newsFilters[i]=sel.value;newsId='';editing=false;draw()}
  sel.oninput=e=>e.stopPropagation()
 })
 const [category,state,time]=newsFilters
 for(const n of [...(data.tools.notices||[])].sort((a,b)=>b.stamp-a.stamp)){
  const future=n.publish>Date.now(),expired=n.expires&&n.expires<=Date.now(),actual=!n.status||n.status==='Actual'
  if(category!==options[0][0]&&category!==n.category)continue
  if(![!n.archived,n.ack&&!n.archived,!n.ack&&!n.archived,n.ack&&n.archived,n.archived,true][options[1].indexOf(state)])continue
  if(![true,actual&&!future&&!expired,actual&&!expired,actual&&future,expired,n.status==='Draft',n.status==='Completed'][options[2].indexOf(time)])continue
  const card=el(root,'div');card.className='news-card'
  card.style.setProperty('--tone',newsColor(n))
  const expanded=n.id===newsId
  const head=button(card,'',()=>{
   newsId=expanded?'':n.id;draw()
  })
  head.className='news-head';head.setAttribute('aria-expanded',expanded)
  el(head,'strong',newsTitle(n)).className='news-type'
  el(head,'small',[n.archived?'Archived':null,!actual?n.status:future?'Scheduled':expired?'Expired':!n.read?'Unread':null,'♥ '+n.likesTotal,expanded?'−':'+'].filter(Boolean).join('   ·   '))
  const line=el(head,'div');line.className='news-line'
  const avatar=el(line,'span',initials(n.name));avatar.className='site-avatar'
  if(data.activityPhotos?.[n.name]){avatar.replaceChildren();el(avatar,'img').src=data.activityPhotos[n.name]}
  el(line,'b',n.name)
  const copy=el(line,'div');copy.className='news-copy';newsText(copy,n.details||'')
  const image=n.files?.find(f=>f.src.startsWith('data:image/'))
  if(image&&!expanded)el(line,'img').src=image.src
  if(!expanded)continue
  if(newsJump){newsJump=false;requestAnimationFrame(()=>card.scrollIntoView({block:'nearest'}))}
  const act=(op,extra={})=>api({op,id:n.id,previous:n.revision,...extra})
  if(!n.read)queueMicrotask(()=>{if(newsId===n.id&&card.isConnected&&!pending)act('noticeRead')})
  const date=t=>new Date(t).toLocaleString()
  el(card,'small','Created '+date(n.stamp)+' · Visible to '+n.available)
  el(card,'small','Published '+date(n.publish||n.stamp)+(n.expires?' · Expires '+date(n.expires):''))
  newsMedia(el(card,'div'),n.files||[])
  const actions=el(card,'div');actions.className='news-actions'
  const readers=n.readers?.join(', ')||'No readers yet'
  const who=button(actions,'Read · '+(n.readers||[]).length,()=>{list.hidden=!list.hidden})
  who.title=readers
  const list=el(card,'p',readers);list.hidden=true
  button(actions,(n.ack?'♥ Acknowledged':'♡ Acknowledge')+' · '+n.likesTotal,()=>act('advance',{kind:'notices'})).disabled=n.ack
  if(n.canEdit){
   button(actions,n.archived?'Restore':'Archive',()=>act('noticeArchive'))
   button(actions,'Edit',()=>composeNews(root,n))
   button(actions,'Delete',e=>{e.target.textContent='Confirm delete';e.target.onclick=()=>act('noticeDelete')})
  }
  for(const c of n.comments||[]){
   const reply=el(card,'p');el(reply,'b',c.name+'  ');el(reply,'small',date(c.stamp));el(reply,'div',c.text)
  }
  const form=el(card,'form');form.className='news-reply'
  const field=el(form,'input');field.placeholder='Add a comment';field.required=true;field.maxLength=2000
  el(form,'button','Send')
  form.onsubmit=e=>{e.preventDefault();if(field.value.trim())act('noticeComment',{text:field.value})}
 }
 if(root.children.length===1)el(root,'p','No messages match these filters.')
}
async function newsFile(file){
 if(file.type.startsWith('image/')){
  const image=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),ratio=Math.min(1,1080/Math.max(image.width,image.height))
  canvas.width=image.width*ratio;canvas.height=image.height*ratio
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  return {name:file.name,src:canvas.toDataURL('image/jpeg',.7)}
 }
 if(!['application/pdf','text/plain'].includes(file.type)||file.size>255000)throw Error('Choose a PDF or text file under 255 KB.')
 return new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve({name:file.name,src:reader.result})
  reader.onerror=reject;reader.readAsDataURL(file)
 })
}
function composeNews(root,n={}){
 editing=true
 root.replaceChildren()
 const form=el(root,'form');form.className='news-card'
 el(form,'h3',n.id?'Edit message':'Post message')
 const category=input(form,'Message category',noticeCategories,n.category)
 const tools=el(form,'div');tools.className='news-actions'
 const body=el(form,'textarea');body.required=true;body.maxLength=20000;body.placeholder='Write your message…';body.value=n.details||''
 const preview=el(form,'div')
 for(const [label,mark] of [['Bold','**'],['Italic','_'],['Strike','~~'],['List','• ']]){
  button(tools,label,()=>{
   const a=body.selectionStart,b=body.selectionEnd,t=body.value.slice(a,b)||'text'
   body.setRangeText(mark+(label==='List'?t.replaceAll('\n','\n• '):t+mark),a,b)
   body.focus();body.setSelectionRange(a+mark.length,a+mark.length+t.length)
  })
 }
 button(tools,'Preview',()=>{preview.replaceChildren();newsText(preview,body.value)})
 const access=input(form,'Available to',['Everyone','Selected people'],n.audience?.length?'Selected people':'Everyone')
 const people=el(form,'div')
 const members=(data.noticePeople||[]).map(p=>{
  const box=input(people,p.name);box.type='checkbox';box.checked=n.audience?.includes(p.id)||false
  return {id:p.id,box}
 })
 access.onchange=()=>people.hidden=access.value==='Everyone';access.onchange()
 function date(label,t){
  const field=input(form,label);field.type='datetime-local'
  if(t)field.value=new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16)
  return field
 }
 const start=date('Publish date',n.publish||Date.now()),end=date('Expiration date (optional)',n.expires)
 start.required=true
 const status=input(form,'Status',['Actual','Draft','Completed'],n.status)
 const files=[...(n.files||[])]
 const media=el(form,'div'),error=el(form,'p')
 function render(){media.replaceChildren();newsMedia(media,files,i=>{files.splice(i,1);render()})}
 render()
 for(const [title,accept] of [['Pictures','image/*'],['Attachments','application/pdf,text/plain']]){
  const file=input(form,title);file.type='file';file.accept=accept;file.multiple=true
  file.onchange=async()=>{
   save.disabled=true;error.textContent=''
   try{
    for(const f of file.files){
     const item=await newsFile(f)
     if(files.length>=8||JSON.stringify([...files,item]).length>345000)throw Error('Up to 8 files and 250 KB total after compression. Remove a file or use a smaller one.')
     files.push(item);render()
    }
   }catch(e){error.textContent=e.message||'Could not read this file.'}
   finally{save.disabled=false;file.value=''}
  }
 }
 const save=el(form,'button','Save message');save.className='publish'
 button(form,'Cancel',()=>{editing=false;draw()})
 form.onsubmit=async e=>{
  e.preventDefault()
  const audience=people.hidden?[]:members.filter(p=>p.box.checked).map(p=>p.id)
  if(!people.hidden&&!audience.length){error.textContent='Select at least one person.';return}
  const publish=Date.parse(start.value),expires=Date.parse(end.value)||0
  if(expires&&expires<=publish){error.textContent='Expiration must follow publication.';return}
  const id=n.id||crypto.randomUUID()
  openNotice(id)
  if(n.archived)newsFilters[1]='All including archived'
  await api({op:'noticeSave',previous:n.revision,item:{id,details:body.value,category:category.value,status:status.value,publish,expires,audience,files}})
  if(form.isConnected)error.textContent=$('#error').textContent||'Please retry.'
 }
 form.scrollIntoView({block:'start'})
}
