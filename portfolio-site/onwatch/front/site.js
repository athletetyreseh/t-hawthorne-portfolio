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
  activity:'On-duty officers and recent NFC and QR scans',
  keys:'Key inventory with checked-in and checked-out sets',
  notes:'Pass-down messages between officers'
}
function show(view){
  select('.steps','view',view)
  $('#screen').src='/onwatch/front/'+view+'.jpg'
  $('#screen').alt=screens[view]
}
for(const el of all('[data-view]'))el.onclick=()=>show(el.dataset.view)
show('home')

function cycle(value){
  select('#cycles','cycle',value)
  $('#plans').innerHTML=plans.map(plan=>'<article><h3>'+plan.name+'</h3><p>'+plan.capacity+'</p><strong>$'+price(plan,value).toLocaleString('en-US')+'</strong> / '+(value==='annual'?'year':'month')+
    '<a class="pill" href="/onwatch/billing/?plan='+plan.id+'&cycle='+value+'">Request '+plan.name+' <span class="chev"></span></a><ul>'+
    plan.features.map(f=>'<li>'+f+'</li>').join('')+'</ul></article>').join('')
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
