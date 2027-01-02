const sites=['Block 23','CityScape','Market Hall','North Garage']
const defaults=[
 [['Block 23 + Garage Patrol',3,4],['Garage Patrol',4]],
 [['Block 22',5],['Block 77',6],['Block 22 + 77',5,6],['West Stairwell',0],['Central Stairwell',7]],
 [['Full site',0,1,2],['Lobby & loading',1,2,0],['Stairwell sweep',0,2,1]]
]
const stops=['West Stairwell','Main Lobby','Loading Bay','Block 23','Garage','Block 22','Block 77','Central Stairwell']
export function patrols(site,get,records){
 const index=sites.indexOf(site)
 const base=(defaults[index]||defaults[2]).map(([name,...ids],slot)=>{
  const id='base-'+slot
  return get('patrolBase',id)?.body||{id,name,slot,version:'',points:ids.map(n=>{
   const p=get('checkpoints','point-'+n)?.body
   return {name:p?.name||stops[n],tag:p?.tag||'ONWATCH-'+(index+1)+'-'+(n+1),floor:p?.floor||'',photo:p?.photo||''}
  })}
 })
 for(const row of records.values())if(row.kind==='routes'){
  const x=row.body
  base.push({...x,name:x.name||x.id,slot:-1,points:x.points.map((p,i)=>{
   const guide=get('checkpoints','route-'+x.version+'-'+i)?.body
   return {...p,floor:p.floor??guide?.floor??'',photo:p.photo??guide?.photo??''}
  })})
 }
 return base
}
export function savePatrol({q,site,records,get,put,check,fail,valid,uuid}){
 const x=q.item
 check(x&&valid(x.id)&&valid(x.name,70)&&x.name===x.name.trim()&&Number.isInteger(x.slot)&&x.slot>=-1)
 const all=patrols(site,get,records),builtin=x.slot>=0
 const old=all.find(r=>r.id===x.id&&(r.slot>=0)===builtin)
 check(old?old.slot===x.slot:!builtin&&uuid(x.id))
 if((old?.version??'')!==q.previous)fail(409)
 check(!all.some(r=>r!==old&&r.name.trim().toLowerCase()===x.name.toLowerCase()))
 check(Array.isArray(x.points)&&x.points.length&&x.points.length<=150)
 const tags=new Set()
 const points=x.points.map(p=>{
  check(p&&valid(p.name)&&valid(p.tag))
  const point={name:p.name.trim(),tag:p.tag.trim()}
  if(p.visitPhotos!=null){
   check(Number.isInteger(p.visitPhotos)&&p.visitPhotos>=0&&p.visitPhotos<=2)
   point.visitPhotos=p.visitPhotos
  }
  for(const [field,max] of [['nfc',250],['floor',36],['note',1000],['photo',18000]]){
   if(p[field]!=null&&p[field]!==''){check(valid(p[field],max));point[field]=p[field].trim()}
  }
  for(const tag of new Set([point.tag,point.nfc].filter(Boolean))){check(!tags.has(tag));tags.add(tag)}
  if(['lat','lng','radius'].some(k=>k in p)){
   check([p.lat,p.lng,p.radius].every(Number.isFinite)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180&&p.radius>=20&&p.radius<=1000)
   Object.assign(point,{lat:p.lat,lng:p.lng,radius:p.radius})
  }
  return point
 })
 const body={id:x.id,name:x.name,slot:x.slot,points,version:crypto.randomUUID()}
 const cover=x.cover??old?.cover
 if(cover){
  check(typeof cover==='string'&&cover.length<=18000&&/^\/9j\/[A-Za-z0-9+/]+=*$/.test(cover))
  body.cover=cover
 }
 check(JSON.stringify(body).length<=400000)
 put(builtin?'patrolBase':'routes',x.id,body)
}
