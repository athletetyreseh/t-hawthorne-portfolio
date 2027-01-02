import {plans,price} from './plans.js'

const $=s=>document.querySelector(s)
const all=s=>document.querySelectorAll(s)
const menu=$('#menu')
function toggleMenu(open){
  menu.setAttribute('aria-expanded',String(open))
  $('#links').classList.toggle('open',open)
}
document.addEventListener('click',e=>toggleMenu(menu.contains(e.target)&&menu.getAttribute('aria-expanded')==='false'))
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleMenu(false)})

function select(group,key,value){
  for(const b of all(group+' button'))b.setAttribute('aria-pressed',String(b.dataset[key]===value))
}
const screens={
  home:'OnWatch home with shift totals and Pass-down notes',
  activity:'Officers and recent NFC and QR scans',
  keys:'Key inventory with checked-in and checked-out sets',
  notes:'Pass-down messages between officers'
}
function show(view){
  select('.steps','view',view)
  $('#gearTour').hidden=view!=='keys'
  $('#screen').hidden=view==='keys'
  if(view==='keys')return
  $('#screen').src='/onwatch/front/tour-'+view+'.jpg'
  $('#screen').alt='Demo · '+screens[view]
}
for(const el of all('[data-view]'))el.onclick=()=>show(el.dataset.view)
show('home')

function cycle(value){
  select('#cycles','cycle',value)
  const period=value==='annual'?'year':'month'
  $('#plans').innerHTML=plans.map(plan=>{
    const planPrice=price(plan,value).toLocaleString('en-US')
    const destination='/onwatch/billing/?plan='+plan.id+'&cycle='+value
    const mark={site:'M4 21V4Q4 2 6 2H18Q20 2 20 4V21M2 21H22M9 21V16H15V21M8 7H10M14 7H16M8 11H10M14 11H16',operations:'M12 2L22 7L12 12L2 7ZM2 12L12 17L22 12M2 17L12 22L22 17',portfolio:'M3 7H21Q22 7 22 9V19Q22 21 20 21H4Q2 21 2 19V9Q2 7 3 7M8 7V5Q8 3 10 3H14Q16 3 16 5V7M2 12Q12 16 22 12M12 13V16'}
    return '<article><h3><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+mark[plan.id]+'"/></svg>'+plan.name+'</h3>'+
      '<p class="planPrice"><span>Starting at</span><strong>$'+planPrice+'</strong> / '+period+'</p>'+
      '<ul>'+plan.features.map(feature=>'<li>'+feature+'</li>').join('')+'</ul>'+
      '<a class="pill" href="'+destination+'">Choose '+plan.name+' <span class="chev"></span></a></article>'
  }).join('')
}
for(const b of all('#cycles button'))b.onclick=()=>cycle(b.dataset.cycle)
cycle('monthly')

// Demonstration only. Never load workspace or employee data on a public page.
const sites=[
  {points:['East lobby','Loading dock','North stairwell','Garage entrance','Service corridor'],officers:['Avery Chen','Sam Rivera','Jordan Ellis']},
  {points:['Main gate','Visitor entrance','Tower A','Roof access','Parking deck'],officers:['Kai Reed','Alex Morgan','Morgan Park']}
]
const marks=[
  '<path d="M4 19V5l12 14h4V5M9 19v-6M15 5v6"/>',
  '<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h4v4M14 19v2h3M21 14v1"/>'
]
let range='7'
const bars=$('#bars'),tip=$('#tip')
let index=0,values=[],labels=[]
function inspect(i){
  bars.children[index]?.classList.remove('hover')
  index=Math.min(Math.max(i,0),values.length-1)
  bars.children[index].classList.add('hover')
  tip.textContent=labels[index]+' · '+values[index]+' scans'
  tip.hidden=false
  tip.style.left='clamp(60px,'+(100*(index+.5)/values.length)+'%,100% - 60px)'
  tip.style.bottom=bars.children[index].style.getPropertyValue('--bar')
}
function clear(){tip.hidden=true;bars.children[index]?.classList.remove('hover')}
bars.onpointermove=e=>inspect(Math.floor((e.clientX-bars.getBoundingClientRect().left)*values.length/bars.clientWidth))
bars.onpointerleave=bars.onblur=clear
bars.onfocus=()=>inspect(index)
bars.onkeydown=e=>{
  if(e.key==='Escape')return clear()
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  inspect(index+(e.key==='ArrowLeft'?-1:1))
}
function chart(){
  clear()
  select('#ranges','range',range)
  const id=$('#location').selectedIndex,site=sites[id]
  const week=range==='7',day=range==='24',count=week?28:Number(range)
  const pattern=[24,37,31,47,35,26,59,46,29,50,39,56,68,42,34,56,45,62,39,52,71,51,39,55,64,44,57,78,47,63]
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
  values=Array.from({length:count},(_,i)=>Math.round(pattern[(i+id*5+(day?4:0))%pattern.length]*(id ? 0.75:1)*(week?1:day ? 0.25:4)))
  const max=Math.ceil(Math.max(...values)/20)*20
  const time=n=>String(n).padStart(2,'0')+':00'
  labels=values.map((_,i)=>week?days[Math.floor(i/4)]+' '+time(i%4*6):day?time(i):'Jun '+(i+1))
  $('#number').textContent=values.reduce((a,b)=>a+b).toLocaleString('en-US')
  $('#grid').innerHTML=Array.from({length:5},(_,i)=>'<div><span>'+max*(1-i/4)+'</span></div>').join('')
  bars.innerHTML=values.map(v=>'<i style="--bar:'+100*v/max+'%"></i>').join('')
  index=0
  $('#axis').innerHTML=(week?days:day?['00:00','04:00','08:00','12:00','16:00','20:00']:['Jun 1','Jun 6','Jun 11','Jun 16','Jun 21','Jun 26']).map(d=>'<span>'+d+'</span>').join('')
  $('.stats').innerHTML=['Patrols','Reports','Time entries'].map((s,i)=>'<div>'+s+'<strong>'+Math.round([15,8,12][i]*(day?1:week?7:30)*(id ? 0.75:1))+'</strong></div>').join('')
  $('#events').innerHTML=site.points.map((point,i)=>'<div><svg viewBox="0 0 24 24" aria-hidden="true">'+marks[i%2]+'</svg><div>'+point+'<small>'+site.officers[i%3]+' · '+(i%2?'QR':'NFC')+'</small></div></div>').join('')
}
for(const btn of all('#ranges button'))btn.onclick=()=>{range=btn.dataset.range;chart()}
$('#location').onchange=chart
chart()

// Restore a direct workspace shortcut without fetching any site content.
fetch('/onwatch/device',{method:'POST'}).then(r=>r.ok?r.json():null).then(session=>{
  if(!session?.active)return
  $('.login').textContent='My sites'
  for(const link of all('a[href="/onwatch/sites/?signup=1"]')){
    link.href='/onwatch/'
    link.firstChild.textContent='Open workspace '
  }
}).catch(()=>{})

const deck=$('.deck'),slides=[$('.apps'),$('.dashboard'),$('.feed'),...all('.sample')],controls=[...all('.controls button')]
let finishCaption=()=>{}
const pause=$('#pause')
let currentSlide=0, timer, paused=matchMedia('(prefers-reduced-motion: reduce)').matches
function cancelClick(e){e.preventDefault();e.stopImmediatePropagation()}
let held=false,hover=false,start
function scheduleRotation(){
  clearTimeout(timer)
  if(paused||document.hidden||held||hover||deck.querySelector(':focus-visible'))return
  timer=setTimeout(()=>move(currentSlide+1),8500)
}
function move(next){
  const previous=currentSlide
  currentSlide=(next+slides.length)%slides.length
  slides.forEach((slide,i)=>{
    slide.hidden=i>=3&&i!==currentSlide
    slide.classList.toggle('frontCard',i===currentSlide)
    slide.inert=i!==currentSlide
    controls[i].setAttribute('aria-pressed',String(i===currentSlide))
  })
  $('.stage').hidden=currentSlide>=3
  $('.stage').dataset.index=currentSlide
  if(previous!==currentSlide&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
    slides[currentSlide].animate([{opacity:0,transform:'translateX('+(next>previous?32:-32)+'px)'},{opacity:1,transform:'none'}],{duration:380})
  scheduleRotation()
}
function updatePause(){
  document.body.classList.toggle('paused',paused)
  if(paused)finishCaption()
  pause.textContent=paused?'▷':'Ⅱ'
  pause.setAttribute('aria-label',paused?'Resume rotation':'Pause rotation')
  scheduleRotation()
}
pause.onclick=()=>{paused=!paused;updatePause()}
slides.forEach((_,i)=>controls[i].onclick=()=>move(i))
deck.addEventListener('keydown',e=>{
  if(e.target.closest('select,input,#bars'))return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(currentSlide+(e.key==='ArrowRight'?1:-1));controls[currentSlide].focus()}
})
deck.onpointerenter=e=>{hover=e.pointerType==='mouse';scheduleRotation()}
deck.onpointerleave=()=>{hover=false;scheduleRotation()}
deck.onpointerdown=e=>{
  held=true
  if(e.isPrimary&&!e.target.closest('select,.schedule,.controls')){
    start=[e.clientX,e.clientY]
    if(!e.target.closest('a,button'))deck.setPointerCapture(e.pointerId)
  }
  scheduleRotation()
}
window.addEventListener('pointerup',e=>{
  if(!held)return
  held=false
  if(start){
    const dx=e.clientX-start[0],dy=e.clientY-start[1]
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){
      deck.addEventListener('click',cancelClick,{capture:true,once:true})
      setTimeout(()=>deck.removeEventListener('click',cancelClick,true),350)
      move(currentSlide-Math.sign(dx))
    }
    start=null
  }
  scheduleRotation()
})
window.addEventListener('pointercancel',()=>{held=false;start=null;scheduleRotation()})
deck.onfocusin=deck.oninput=deck.onclick=scheduleRotation
deck.addEventListener('scroll',scheduleRotation,true)
deck.onfocusout=()=>setTimeout(scheduleRotation)
document.addEventListener('visibilitychange',scheduleRotation)
move(1)
updatePause()

const officers=['Avery','Sam','Jordan','Riley','Open']
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
const roster=$('.schedule')
roster.innerHTML='<strong>Post description</strong>'+days.map(d=>'<strong>'+d+'</strong>').join('')
for(const [i,post] of ['Front desk','Loading dock','Patrol'].entries()){
  const label=document.createElement('strong')
  label.textContent=post
  roster.append(label)
  days.forEach((d,j)=>{
    const cell=document.createElement('select')
    cell.setAttribute('aria-label',d+' '+post)
    for(const officer of officers)cell.add(new Option(officer))
    cell.selectedIndex=(i+j)%5
    cell.onchange=()=>{
      const conflict=[...roster.querySelectorAll('select')].find((other,k)=>other!==cell&&k%7===j&&other.value===cell.value&&cell.value!=='Open')
      if(conflict)conflict.value='Open'
      coverage()
    }
    const slot=document.createElement('label')
    const time=document.createElement('span')
    time.textContent=['06:00–14:00','14:00–22:00','22:00–06:00'][i]
    slot.append(cell,time)
    slot.dataset.shift=i
    roster.append(slot)
  })
}
const weekPreview=$('.weekPreview')
const demoTabs=all('.demoTabs button')
demoTabs.forEach((button,i)=>button.onclick=()=>{
  roster.hidden=!!i
  weekPreview.hidden=!i
  demoTabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab===button)))
  if(!i)return
  const cells=[...roster.querySelectorAll('select')]
  weekPreview.innerHTML='<strong>Officer</strong>'+days.map(day=>'<strong>'+day+'</strong>').join('')
  for(const name of officers.slice(0,-1)){
    const label=document.createElement('b')
    label.textContent=name
    weekPreview.append(label)
    days.forEach((day,j)=>{
      const entry=cells.find((cell,k)=>k%7===j&&cell.value===name)
      const block=document.createElement('div')
      block.textContent=entry?entry.nextElementSibling.textContent:'—'
      if(entry){
        const post=document.createElement('small')
        post.textContent=entry.getAttribute('aria-label').slice(4)
        block.append(post)
      }
      weekPreview.append(block)
    })
  }
})
function coverage(){
  const open=[...roster.querySelectorAll('select')].filter(c=>c.value==='Open').length
  $('#shift').textContent=(21-open)+' of 21 posts covered   ·   '+open+' open'
}
coverage()
function renderAnalytics(){
const categories=['Access control','Alarm','Parking','Other']
const daily=[[2,3,1,4,2,3,1],[1,2,1,3,1,2,2],[1,1,0,2,1,1,2],[0,1,0,0,1,1,1]]
const sum=values=>values.reduce((a,b)=>a+b,0)
const counts=daily.map(sum)
const total=sum(counts)
const totals=days.map((_,i)=>sum(daily.map(row=>row[i])))
const previous=[3,4,5,4,6,5,5]
const x=i=>26+i*48
const y=n=>128-n*11
const grid=[0,5,10].map(n=>`<path d="M18 ${y(n)}H324" stroke="#ffffff20"/><text x="2" y="${y(n)+4}">${n}</text>`).join('')
const labels=days.map((day,i)=>`<text text-anchor="middle" x="${x(i)}" y="148">${day}</text>`).join('')
function line(values,color,dash){
  return `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}" points="${values.map((n,i)=>x(i)+','+y(n)).join(' ')}"/>`
}
$('#trend').innerHTML=`<strong>Daily incidents</strong>
<svg viewBox="0 0 332 158" role="img" aria-label="Monday to Sunday. This week: ${totals.join(', ')}. Last week: ${previous.join(', ')}">
${grid}${labels}${line(previous,'#9999ab','5 4')}${line(totals,'#65dfbb','none')}
${totals.map((n,i)=>`<circle cx="${x(i)}" cy="${y(n)}" r="4" fill="#65dfbb"/><text x="${x(i)}" y="${y(n)-9}" text-anchor="middle">${n}</text>`).join('')}</svg>
<div><span>This week · ${total}</span> Last week · ${sum(previous)}</div>`
$('.analysis tbody').innerHTML=categories.map((name,i)=>`<tr><td><button>${name}</button></td><td><div class="volume"><b style="width:${counts[i]/Math.max(...counts)*100}%"></b></div>${counts[i]}</td><td>${counts[i]*100/total}%</td></tr>`).join('')
const rows=all('.analysis button')
rows.forEach((b,i)=>b.onclick=()=>{
  rows.forEach(other=>other.setAttribute('aria-pressed',String(other===b)))
  let j=0
  $('#cases').textContent=daily[i].flatMap((n,d)=>Array.from({length:n},()=>{
    const id=3180-i*20-j++
    return '#'+id+' · '+categories[i]+' · '+days[d]+' · '+sites[0].points[id%5]
  })).join('\n')
  $('#cases').scrollTop=0
})
rows[0].click()
}
renderAnalytics()

// Launcher sprite tiles follow the workspace's appArt map. Shared icons
// get distinct captions and are spaced apart in the rotation.
const features=[
  [3,'Scan checkpoints'], [4,'File a report'], [0,'Schedule shifts'],
  [2,'Message your team'], [17,'Analyze incidents'], [6,'Follow live activity'],
  [13,'Clock in'], [1,'Track keys'], [8,'Check in visitors'],
  [11,'Review restrictions'], [12,'Read post orders'], [14,'Review scans'], [2,'Share shift notes'],
  [7,'Find a teammate'], [4,'Browse reports'], [10,'Train your team'],
  [9,'Track credentials'], [5,'Track renewals'], [21,'Edit templates'],
  [18,'Open site tools'], [20,'Manage team access'], [15,'Edit your profile'],
  [12,'Manage operations'], [18,'Switch sites'], [7,'Post announcements'], [21,'Browse references'],
  [16,'Set patrol routes'], [22,'Adjust settings'], [18,'Review billing']
]
// Saturation-weighted rim colors, indexed by launcher_art.jpg tile.
const tileColors=[
  '#eb3f44','#eba008','#07eb77','#0975eb','#8f34eb',
  '#0847eb','#03a1eb','#3c2eeb','#3eeb27','#9229eb',
  '#6b7aeb','#eb1146','#09ebe9','#10dfeb','#a02deb',
  '#055ceb','#31e3eb','#6822eb','#1660eb','#c3ceeb',
  '#eb3691','#eb960f','#aabeeb','#0e34eb','#eb990a'
]
const pulse=$('.pulse')
const hero=$('.hero')
// Each path stays within the space left after subtracting the orb diameter.
for(const [i,orb] of all('.aurora i').entries()){
  const positions=Array.from({length:7},(_,j)=>{
    const x=((i+j)%3+Math.random())/3
    const y=Math.random()
    return {transform:`translate(calc(${x*100}cqw - ${x*100}%),calc(${y*100}cqh - ${y*100}%))`,easing:'ease-in-out'}
  })
  const drift=orb.animate([...positions,positions[0]],{
    duration:34000+i*6400,iterations:Infinity
  })
  if(paused)drift.pause()
  pause.addEventListener('click',()=>paused?drift.pause():drift.play())
}
function showFeature(index){
  const [tile,text]=features[index]
  hero.style.setProperty("--glow",tileColors[tile])
  const frame=document.createElement('span')
  frame.dataset.path=index%5
  const icon=document.createElement('b')
  icon.className='art'
  icon.style.backgroundPosition=(tile%5)*25+'% '+Math.floor(tile/5)*25+'%'
  const caption=document.createElement('small')
  // Reserve the final width. Only one caret exists during typing.
  caption.dataset.label=text
  const typed=document.createElement('em')
  caption.append(typed)
  function type(){
    if(!frame.isConnected)return
    const elapsed=icon.getAnimations()[0]?.currentTime??0
    const length=paused?text.length:Math.max(0,1+Math.floor((elapsed-1000)/65))
    typed.textContent=text.slice(0,length)
    typed.classList.toggle('typing',length>0&&length<text.length)
    if(length<text.length)requestAnimationFrame(type)
  }
  icon.onanimationstart=type
  typed.textContent=paused?text:''
  finishCaption=()=>{typed.textContent=text;typed.classList.remove('typing')}
  frame.append(icon,caption)
  // Only animate the current feature. Pausing cancels the animation.
  icon.onanimationend=()=>showFeature((index+1)%features.length)
  pulse.replaceChildren(frame)
}
showFeature(0)
