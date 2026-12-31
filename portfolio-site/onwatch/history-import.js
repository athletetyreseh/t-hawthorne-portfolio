function historyImport(parent){
 const box=el(parent,'details')
 el(box,'summary','Import TrackTik reports')
 const choose=el(box,'input')
 choose.type='file'
 choose.accept='.json'
 const status=el(box,'p','Choose a historical export for '+data.site+'. Existing TrackTik numbers are skipped.')
 const run=button(box,'Import into '+data.site,async()=>{
   if(!choose.files.length)return
   const member=data.id,site=data.site,session=token
   run.disabled=choose.disabled=true
   let done=0,existing=0
   try{
     const rows=JSON.parse(await choose.files[0].text())
     if(!Array.isArray(rows)||!rows.length||rows.some(r=>r.site!==site)||new Set(rows.map(r=>r.number)).size!==rows.length)throw Error('Check site or duplicate numbers')
     while(done<rows.length){
       let batch=[],size=0
       for(const row of rows.slice(done,done+12)){
         const length=JSON.stringify(row).length
         if(size+length>3800000)break
         batch.push(row)
         size+=length
       }
       if(!batch.length)throw Error('Attachment too large')
       if(data.id!==member||token!==session)throw Error('Site changed')
       const response=await fetch('/onwatch/v1',{method:'POST',headers:{Authorization:auth(session),'Content-Type':'application/json'},body:JSON.stringify({op:'tracktikHistory',expectedMember:member,site,rows:batch})})
       if(!response.ok)throw Error('Import paused ('+response.status+'). Resume with the same file.')
       const result=await response.json()
       if(result.site!==site||result.saved.length!==batch.length||result.saved.some((r,i)=>r.number!==batch[i].number||!r.stored))throw Error('Check saved records')
       existing+=result.saved.filter(r=>r.duplicate).length
       done+=batch.length
       status.textContent=site+' · '+done+' / '+rows.length+' saved · '+existing+' already present'
     }
     status.textContent+=' · Complete'
   }catch(e){status.textContent=done+' saved · '+e.message}
   finally{run.disabled=choose.disabled=false}
 })
}
