const prefs=$('#prefs')
const categories={
 Account:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 7 0 0 1 16 0',
 'Access key':'M15 14a6 6 0 1 0-5-5L3 16v5h5v-3h3v-3z M16 7h.01',
 Appearance:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 3v18',
 Workspace:'M4 21V4h11v17M15 10h5v11M2 21h20M8 9h3M8 14h3'
}
function appearance(name,on){
 document.documentElement.classList.toggle(name,on)
}
for(const key of ['light','large','contrast','classicRoster']){
 try{appearance(key,localStorage.getItem('ow.'+key)==='true')}catch{}
}
function settings(section='Account'){
 prefs.replaceChildren()
 const side=el(prefs,'aside'),content=el(prefs,'section')
 el(side,'b','Settings')
 const links=[]
 function show(category){
   for(const link of links)link.setAttribute('aria-current',link.textContent===category)
   content.replaceChildren()
   const heading=el(content,'h2',category)
   const close=button(heading,'',()=>prefs.close())
   close.className='prefs-close';close.setAttribute('aria-label','Close settings')
   close.innerHTML='<svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>'
   function group(title){
     el(content,'h3',title)
     const card=el(content,'div');card.className='group'
     return (title,subtitle,action,handler)=>{
       const row=el(card,'div');row.className='option'
       const name=el(row,'span',title)
       if(subtitle)el(name,'small',subtitle)
       if(action)return button(row,action,handler)
       return row
     }
   }
   function go(t){
     if(editing&&!confirm('Leave the current page and discard unsaved changes?'))return
     prefs.close();editing=false;tab=t;draw()
     if(t==='Reports')main.querySelector('details')?.setAttribute('open','')
   }
   if(category==='Account'){
     const account=group('PERSONAL')
     account(data.profile?.name||data.name,data.role+' · '+data.site,'Edit profile',()=>go('Profile'))
     account('Certifications','CPR and Guard Card','View',()=>go('Certifications'))
     if(data.shortcuts){
       const shortcuts=group('DRAWER FAVORITES · UP TO THREE')
       const choices=['Equipment','Certifications','Training','Restricted persons','Post orders','Profile','Reports','Schedule','Pass-down','Patrol','LifeOps','Live activity','Team board','Visitors','Activity log','Incident analytics','Site tools','Team access','Reference catalogue','Settings','Shift'].filter(name=>!['Team access','Reference catalogue'].includes(name)||data.staff).filter(name=>name!=='Incident analytics'||data.rights.includes('analytics')).filter(name=>name!=='LifeOps'||data.staff||data.rights.includes('lifeops'))
       const selected=choices.map(name=>{
         const check=el(shortcuts(name),'input');check.type='checkbox';check.checked=data.shortcuts.pins.includes(name);check.setAttribute('aria-label',name)
         check.onchange=()=>{if(selected.filter(x=>x.checked).length>3){check.checked=false;alert('Remove another shortcut first.')}}
         return check
       })
       button(content,'Save shortcuts',()=>{
         if(editing&&!confirm('Saving shortcuts will discard edits on the current page. Continue?'))return
         prefs.close();api({op:'shortcuts',previous:data.shortcuts.revision,pins:choices.filter((_,i)=>selected[i].checked)})
       })
     }
     const exit=button(content,'Sign out',()=>{if(!editing||confirm('Sign out and discard unsaved changes?'))leave()})
     exit.className='exit'
   }
   if(category==='Access key'){
     if(token==='device'){
       el(content,'p','This browser is signed in securely. Your original personal key is not stored here.')
       el(content,'a','Manage sites and Android keys').href='/private/onwatch/'
       return
     }
     const key=group('PERSONAL KEY')
     async function copy(btn,value){
       try{await navigator.clipboard.writeText(value);btn.textContent='Copied';setTimeout(()=>btn.textContent='Copy',2200)}
       catch{btn.textContent='Copy';status.textContent='Clipboard unavailable. Allow clipboard access and try again.'}
     }
     const secret=key('••••  ••••  ••••',data.name+' · '+data.role,'Copy',()=>{
       if(confirm('Copy your personal access key? It grants your permissions. Use a trusted sign-in or secret store.'))copy(secret,token)
     })
     secret.setAttribute('aria-label','Copy personal access key')
     el(content,'p','Use this key for your own Android or web sign-in. Each team member needs their own key.')
     const agent=group('AGENT CONNECTION')
     const url=new URL('/onwatch/agent/',location.origin).href
     const address=agent('Agent address',url,'Copy',()=>copy(address,url))
     address.setAttribute('aria-label','Copy agent address')
     const status=el(content,'p','Send the key as a Bearer token. Keep it out of URLs and chat messages.')
     status.setAttribute('role','status')
   }
   if(category==='Appearance'){
     const option=group('THIS BROWSER')
     for(const [name,label] of [['light','Light mode'],['classicRoster','Original TH schedule theme'],['large','Larger text'],['contrast','Higher contrast labels']]){
       const toggle=el(option(label),'input')
       toggle.type='checkbox';toggle.checked=document.documentElement.classList.contains(name)
       toggle.setAttribute('aria-label',label)
       toggle.onchange=()=>{appearance(name,toggle.checked);try{localStorage.setItem('ow.'+name,String(toggle.checked))}catch{}}
     }
   }
   if(category==='Workspace'){
     const site=group('CURRENT SITE')
     site(data.site,data.role)
     site('Companies & clients','Property portfolios, contacts and branding','Open',()=>location.assign('/onwatch/sites/?companies=1'))
     site('Connection',$('#sync').textContent,'Refresh',()=>{if(!editing){prefs.close();api()}else alert('Finish your current edit before refreshing.')})
     if(data.staff){
       const team=group('ADMINISTRATION')
       team('Team access','Accounts and permissions','Manage',()=>go('Access'))
       team('Report recipients','Routing by priority','Manage',()=>go('Reports'))
     }
     if(data.rights.includes('operations'))site('Report templates','','Manage',()=>go('Templates'))
   }
 }
 for(const [name,path] of Object.entries(categories)){
   const link=button(side,name,()=>show(name))
   link.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>')
   const palette=['#61afff','#bc93ff','#64dec2','#ffac63','#ff839d','#91d46a','#ffda70','#83dafa']
   link.querySelector('svg').style.stroke=palette[links.length%palette.length]
   links.push(link)
 }
 show(typeof section==='string'?section:'Account')
 prefs.showModal()
}
$('#gear').onclick=settings
prefs.onclose=()=>prefs.replaceChildren()
