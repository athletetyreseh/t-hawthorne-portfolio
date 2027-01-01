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
 if(data.noticePeople){
  const post=button(row,'Post message',()=>composeNews(root));post.className='publish';newsIcon(post,'post')
 }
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
  el(head,'small',[n.archived?'Archived':null,!actual?n.status:future?'Scheduled':expired?'Expired':!n.read?'Unread':null,n.likesTotal?'♥ '+n.likesTotal:null,expanded?'−':'+'].filter(Boolean).join('   ·   '))
  const line=el(head,'div');line.className='news-line'
  const avatar=el(line,'span',initials(n.name));avatar.className='site-avatar'
  if(data.activityPhotos?.[n.name]){avatar.replaceChildren();el(avatar,'img').src=data.activityPhotos[n.name]}
  el(line,'b',n.name)
  const copy=el(line,'div');copy.className='news-copy';n.rich?renderRich(copy,n.rich):newsText(copy,n.details||'')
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
  button(actions,(n.ack?'♥ Acknowledged':'Acknowledge')+(n.likesTotal?' · '+n.likesTotal:''),()=>act('advance',{kind:'notices'})).disabled=n.ack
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
 const editor=el(form,'div');editor.className='message-editor'
 const tools=el(editor,'div');tools.className='format-bar';tools.setAttribute('role','toolbar')
 const body=el(editor,'div');body.contentEditable='true';body.setAttribute('role','textbox');body.setAttribute('aria-label','Message');body.setAttribute('aria-multiline','true')
 if(n.rich)renderRich(body,n.rich)
 else if(n.details)newsText(body,n.details)
 body.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}
 body.ondrop=e=>e.preventDefault()
 for(const [label,cmd,glyph,arg] of [
  ['Bold','bold','B'],['Italic','italic','I'],['Underline','underline','U'],['Strike through','strikeThrough','S'],
  ['Heading','formatBlock','H','h3'],['Paragraph','formatBlock','¶','p'],['Quote','formatBlock','❞','blockquote'],
  ['Bullet list','insertUnorderedList','• ☰'],['Numbered list','insertOrderedList','1. ☰'],
  ['Undo','undo','↶'],['Redo','redo','↷'],['Clear formatting','removeFormat','Tx']
 ]){
  const control=button(tools,glyph,()=>{body.focus();document.execCommand(cmd,false,arg);update()})
  control.onmousedown=e=>e.preventDefault()
  control.title=label;control.setAttribute('aria-label',label);control.dataset.command=cmd
 }
 function update(){
  for(const c of tools.children)c.setAttribute('aria-pressed',document.queryCommandState(c.dataset.command))
 }
 body.onkeyup=body.onmouseup=body.oninput=update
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
  file.parentNode.className='attach-control'
  newsIcon(file.parentNode,title==='Pictures'?'picture':'file')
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
 const save=el(form,'button','Save message');save.className='publish';newsIcon(save,'save')
 for(const [field,icon] of [[category,'category'],[access,'people'],[start,'calendar'],[end,'calendar'],[status,'status']])newsIcon(field.parentNode,icon)
 button(form,'Cancel',()=>{editing=false;draw()})
 form.onsubmit=async e=>{
  e.preventDefault()
  const audience=people.hidden?[]:members.filter(p=>p.box.checked).map(p=>p.id)
  if(!people.hidden&&!audience.length){error.textContent='Select at least one person.';return}
  const publish=Date.parse(start.value),expires=Date.parse(end.value)||0
  if(expires&&expires<=publish){error.textContent='Expiration must follow publication.';return}
  const details=body.innerText.trim(),rich=messageTree(body)
  if(!details||details.length>20000||JSON.stringify(rich).length>45000){error.textContent='Enter a message up to 20,000 characters with less formatting.';return}
  const id=n.id||crypto.randomUUID()
  openNotice(id)
  if(n.archived)newsFilters[1]='All including archived'
  await api({op:'noticeSave',previous:n.revision,item:{id,details,rich,category:category.value,status:status.value,publish,expires,audience,files}})
  if(form.isConnected)error.textContent=$('#error').textContent||'Please retry.'
 }
 form.scrollIntoView({block:'start'})
}
// Store a small text tree. Never insert saved HTML or copy editor attributes.
const richTags=new Set('b i u s strong em strike br ol ul li blockquote div h3 p'.split(' '))
function messageTree(node,depth=0){
 return Array.from(node.childNodes,c=>{
  if(c.nodeType===3||depth>=16)return c.textContent
  const tag=c.localName
  return richTags.has(tag)?[tag,messageTree(c,depth+1)]:c.textContent
 })
}
function renderRich(parent,tree,depth=0){
 if(!Array.isArray(tree)||depth>16)return
 for(const node of tree){
  if(typeof node==='string')parent.append(node)
  else if(Array.isArray(node)&&richTags.has(node[0]))renderRich(el(parent,node[0]),node[1],depth+1)
 }
}
function newsIcon(parent,key){
 const paths={
  post:'M2 5H22V19H2ZM2 6L12 13L22 6',
  category:'M3 3H12L22 13L13 22L3 12ZM8 8H8.1',
  people:'M15 21V18A6 6 0 0 0 3 18V21M13 7A4 4 0 1 1 5 7A4 4 0 1 1 13 7M17 4Q23 7 17 11M18 14Q22 15 22 21',
  calendar:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M7 15H11',
  status:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M7 12L11 16L17 9',
  picture:'M3 4H21V20H3ZM3 17L9 11L14 16L17 13L21 17M15 8H16',
  file:'M9 13L15 7Q19 5 18 9L10 17Q4 21 5 14L15 4Q22 -1 22 8L11 20Q2 26 2 15',
  save:'M4 12L10 18L21 6'
 }
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[key])
 svg.append(path);parent.prepend(svg)
}
