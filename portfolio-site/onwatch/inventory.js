// Category IDs 0–3 match the original shared equipment register.
const inventoryNames=['Keys','Radios','Access cards','Body cameras','Pepper spray','Flashlights','Handcuffs']
const inventorySymbols=[
 'M14 13a6 6 0 1 0-3-3l-9 9v3h4v-3h3v-3h2z M17 7h.1',
 'M6 7h12v15H6z M8 7V2m7 5V5h2v2 M9 10h6v4H9z M10 18h4',
 'M2 5h20v14H2z M2 9h20 M6 15h4',
 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2 M16 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M10 18h4',
 'M7 9h10v13H7z M9 9V5h6v4 M12 5V2h5 M20 3h2',
 'M5 2h14v5l-3 4v11H8V11L5 7z M5 7h14 M12 13v2',
 'M11 15a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M23 15a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M6 10V6h12v4',
 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'
]
let stockState={}
function inventorySelect(view,type=0,focus=''){
 stockState={member:view.id,type,focus,selected:new Map(),more:typeof type==='string'||type>3}
}
function equipmentView(parent,view){
 if(stockState.member!==view.id)inventorySelect(view)
 const state=stockState, tools=view.tools, manage=['Site manager','Supervisor'].includes(view.role)
 const items=tools.equipment, chosen=state.selected
 const categories=[...inventoryNames.map((label,id)=>({id,label})),...(tools.equipmentCategory||[])]
 const title=id=>categories.find(x=>x.id===id)?.label||'Equipment'
 const wrap=el(parent,'section');wrap.className='stock'
 const group=(parent,cls)=>{const node=el(parent,'div');node.className=cls;return node}
 function icon(node,id){
   node.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="'+(inventorySymbols[id]||inventorySymbols[7])+'"/></svg>')
 }
 async function image(node,id){
   if(!id)return
   try{
     const result=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(token),'Content-Type':'application/json'},body:JSON.stringify({op:'equipmentPhoto',id,expectedMember:view.id})})
     const {photo}=await result.json()
     if(!photo)throw Error()
     node.replaceChildren();Object.assign(el(node,'img'),{src:photo,alt:'Equipment photo'})
   }catch{node.title='Photo unavailable'}
 }
 function picture(node,item){
   const box=group(node,'stockImage')
   box.style.setProperty('--accent',item.color||'#999')
   icon(box,item.type)
   if(item.photo){
     const observer=new IntersectionObserver(([entry])=>{
       if(entry.isIntersecting){observer.disconnect();image(box,item.photo)}
     })
     observer.observe(box)
   }
 }
 function modal(heading,large=false){
   const d=el(document.body,'dialog');d.className='stock stockDialog'+(large?' stockFull':'')
   d.setAttribute('aria-label',heading)
   const top=group(d,'stockRow')
   el(top,'h2',heading);button(top,'Close',()=>d.close())
   d.onclose=()=>d.remove()
   d.showModal()
   return d
 }
 function action(d,text,get,done=()=>{}){
   const msg=el(d,'output')
   const save=button(d,text,async()=>{
     try{
       const payload=get()
       if(!payload)return
       save.disabled=true
       const res=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(token),'Content-Type':'application/json'},body:JSON.stringify({...payload,expectedMember:view.id})})
       if(!res.ok)throw Error(res.status===409?'This item changed or already exists. Refresh and check the register.':'Unable to save. Check the fields and your access.')
       const result=await res.json()
       if(data.id!==view.id)return d.close()
       done();d.close()
       if(result.revision>=data.revision)data=result
       draw()
     }catch(e){msg.textContent=e.message;save.disabled=false}
   })
   save.className='primary stockCommit'
 }
 function upload(d){
   const file=input(d,'Photo');file.type='file';file.accept='image/*'
   const preview=group(d,'stockPreview')
   let photo='',busy=false
   file.onchange=async()=>{
     photo='';preview.replaceChildren()
     if(!file.files.length)return
     busy=file.disabled=true
     try{
       const bitmap=await createImageBitmap(file.files[0]),canvas=document.createElement('canvas')
       for(const size of [960,640,420]){
         const scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height))
         canvas.width=Math.max(1,bitmap.width*scale);canvas.height=Math.max(1,bitmap.height*scale)
         canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
         const src=canvas.toDataURL('image/jpeg',.78)
         if(src.length<=125000){photo=src;break}
       }
       bitmap.close()
       if(!photo)throw Error()
       el(preview,'img').src=photo
     }catch{preview.textContent='Choose a smaller readable photo.'}
     finally{busy=file.disabled=false}
   }
   return ()=>{if(busy||file.files.length&&!photo)throw Error('Wait for a valid photo.');return photo}
 }
 function addItem(item,detail){
   const d=modal((item?'Edit item':'Add item')+' · '+title(state.type))
   const label=input(d,'Name'),number=input(d,'Asset number')
   label.maxLength=80;number.maxLength=40
   const count=state.type===0?input(d,'Keys in this set'):null
   if(count)Object.assign(count,{type:'number',min:1,max:999})
   const color=input(d,'Card accent');color.type='color';color.value=item?.color||'#bcbec2'
   if(item){
     label.value=item.label;number.value=item.number||''
     if(count)count.value=item.count||''
     if(item.photo)el(d,'small','Leave the photo blank to keep the current one.')
   }
   const photo=upload(d)
   if(item&&!item.holder)button(d,'Delete item',()=>{
     const confirmation=modal('Delete '+item.label+'?')
     action(confirmation,'Delete',()=>({op:'inventoryDelete',id:item.id,previous:item.revision}),()=>{
       d.close()
       detail?.close()
     })
   })
   action(d,item?'Save changes':'Add item',()=>{
     if(!label.value.trim())throw Error('Enter an item name.')
     if(count&&!count.reportValidity())return
     return {op:item?'inventoryEdit':'inventory',id:item?.id,type:state.type,label:label.value,previous:item?.revision||'',number:number.value,color:color.value,photo:photo(),count:count?.value?Number(count.value):null}
   },()=>{detail?.close();chosen.clear()})
 }
 function category(){
   const d=modal('New category'),label=input(d,'Category name')
   label.maxLength=40
   action(d,'Add category',()=>({op:'inventoryCategory',label:label.value}),()=>{state.more=true})
 }
 function review(list){
   const out=!list[0].holder
   const d=modal(list.length===1?list[0].label:list.length+' items',true)
   const content=group(d,'stockReview')
   for(const x of list){
     const box=group(content,'stockDetail')
     picture(box,x);describe(box,x)
     if(manage&&list.length===1)button(box,'Edit item',()=>addItem(x,d))
     if(x.issue){
       el(box,'h3','Malfunction · '+x.issue.by)
       el(box,'p',x.issue.notes)
       if(x.issue.photo)image(group(box,'stockEvidence'),x.issue.photo)
       if(manage&&list.length===1){
         button(box,'Mark repaired',()=>{
           const confirm=modal('Return to service?')
           action(confirm,'Mark repaired',()=>({op:'inventoryResolve',id:x.id,previous:x.revision}),()=>{chosen.clear();d.close()})
         })
         if(view.role==='Site manager')button(box,'Share issue…',async()=>{
           const text=[view.site,x.label,x.number,x.issue.notes].filter(Boolean).join(' · ')
           const src=box.querySelector('.stockEvidence img')?.src
           const payload={text}
           try{
             if(x.issue.photo&&!src)throw Error('Wait for the issue photo to load.')
             if(src)payload.files=[new File([await (await fetch(src)).blob()],'issue.jpg',{type:'image/jpeg'})]
             if(navigator.canShare?.(payload))await navigator.share(payload)
             else{
               await navigator.clipboard.writeText(text);el(box,'small','Issue copied. Choose a recipient in your mail app.')
               if(src)Object.assign(el(box,'a','Download issue photo'),{href:src,download:'issue.jpg'})
             }
           }catch(e){if(e.name!=='AbortError')el(box,'small',e.message)}
         })
       }
     }else if(list.length===1)button(box,'Report malfunction',()=>{
       const form=modal('Report malfunction · '+x.label)
       const notes=el(el(form,'label','What went wrong?'),'textarea');notes.maxLength=1500
       const photo=upload(form)
       action(form,'Send to site management',()=>{
         if(!notes.value.trim())throw Error('Describe the problem.')
         return {op:'inventoryIssue',id:x.id,previous:x.revision,notes:notes.value,photo:photo()}
       },()=>{chosen.clear();d.close()})
     })
   }
   if(list.some(x=>x.visitorId)){el(d,'p','Return this card from the visitor record.');return}
   if(out&&list.some(x=>x.issue)){el(d,'p','Unavailable until repaired.');return}
   el(d,'p',out?'Check out to '+(view.profile.name||view.name)+'?':'Confirm return to '+view.site+'?')
   action(d,out?'Check out':'Check in',()=>({op:'inventoryBatch',out,items:list.map(x=>({id:x.id,previous:x.revision}))}),()=>chosen.clear())
 }
 function describe(node,x){
   const tile=node.tagName==='BUTTON'
   if(tile&&x.number)el(node,'span','#'+x.number).className='stockNumber'
   const status=el(node,'span',x.holder?'OUT':'IN')
   status.ariaLabel=x.holder?'Checked out':'Checked in'
   status.className='stockStatus '+(x.holder?'issued':'available')
   el(node,'strong',x.label)
   const info=[x.number&&'#'+x.number,x.count&&x.count+' keys',x.holder].filter(Boolean)
   if(info.length&&!tile)el(node,'small',info.join(' · '))
   if(x.issue)el(node,'b','Needs repair')
 }
 function render(){
   wrap.replaceChildren()
   const tabs=group(wrap,'stockTabs')
   function tabButton(container,c){
     const b=button(container,'',()=>{state.type=c.id;state.more=typeof c.id==='string'||c.id>3;render()})
     icon(b,c.id);b.ariaLabel=b.title=c.label
     const active=state.type===c.id&&(!state.more||container!==tabs)
     b.setAttribute('aria-pressed',active)
     if(active||typeof c.id==='string')el(b,'span',c.label)
   }
   categories.slice(0,4).forEach(c=>tabButton(tabs,c))
   const more=button(tabs,'',()=>{state.more=!state.more;render()});icon(more,7);more.ariaLabel=more.title='More';more.setAttribute('aria-expanded',state.more);if(state.more)el(more,'span','More')
   if(state.more){
     const extra=group(wrap,'stockTabs extra')
     categories.slice(4).forEach(c=>tabButton(extra,c))
     if(manage)button(extra,'＋ Category',category)
   }
   const list=items.filter(x=>x.type===state.type)
   const bar=group(wrap,'stockRow')
   el(bar,'h2',title(state.type))
   el(bar,'small',list.filter(x=>!x.holder&&!x.issue).length+' available · '+list.length+' total')
   if(manage)button(bar,'＋ Add item',()=>addItem()).className='primary'
   if(state.type===2)Object.assign(el(wrap,'a','Open QR card register ↗'),{href:'/onwatch/cards/'})
   if(chosen.size){
     const row=group(wrap,'stockRow')
     button(row,'Review selected ('+chosen.size+')',()=>review([...chosen.values()])).className='primary'
     button(row,'Clear',()=>{chosen.clear();render()})
     el(row,'small','Select up to 25 items with the same check-in status.')
   }
   if(!list.length)el(wrap,'p','No items in this category yet.')
   const grid=group(wrap,'stockGrid')
   for(const x of list){
     const tile=group(grid,'stockTile '+(x.holder?'issued':'available'))
     const card=button(tile,'',()=>review([x]))
     picture(card,x);describe(card,x)
     const select=el(tile,'input')
     select.type='checkbox';select.ariaLabel='Select '+x.label;select.checked=chosen.has(x.id)
     select.disabled=!select.checked&&(chosen.size>=25||chosen.size>0&&!!chosen.values().next().value.holder!==!!x.holder||!!x.issue&&!x.holder||!!x.visitorId)
     select.onclick=()=>{if(select.checked)chosen.set(x.id,x);else chosen.delete(x.id);render()}
   }
   const log=el(wrap,'details');el(log,'summary','Equipment history')
   for(const x of [...tools.equipmentHistory].reverse())el(log,'p',[title(x.type),x.label,x.event,x.by,new Date(x.stamp).toLocaleString()].join(' · '))
 }
 for(const item of chosen.values())if(!items.some(x=>x.id===item.id&&x.revision===item.revision))chosen.delete(item.id)
 render()
 const focus=items.find(x=>x.id===state.focus)
 state.focus=''
 if(focus)review([focus])
}
