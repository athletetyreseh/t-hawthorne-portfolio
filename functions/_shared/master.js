// A site owns one recurring week and sparse dated exceptions. Names are labels only.
export function roster(input,staff,check){
 const text=(x,n=100)=>{check(typeof x==='string'&&x.trim().length>0&&x.length<=n);return x.trim()}
 const list=x=>{check(Array.isArray(x)&&x.length<=250);return x}
 const key=x=>{check(typeof x==='string'&&/^[a-z0-9-]{1,64}$/i.test(x));return x}
 const date=x=>{check(typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x));return x}
 const time=x=>{check(typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x));return x}
 check(input&&[7,14,28].includes(input.cycle))
 const links=new Set(),ids=new Set(),rows=new Set()
 const people=list(input.people).map(p=>{
   check(p&&!ids.has(key(p.id)));ids.add(p.id)
   if(p.member){check(!links.has(p.member)&&staff.some(s=>s.id===p.member&&s.enabled));links.add(p.member)}
   return {id:p.id,name:text(p.name),member:p.member||''}
 })
 const shifts=list(input.shifts).map(s=>{
   check(s&&!rows.has(key(s.id))&&s.start!==s.end);rows.add(s.id)
   return {id:s.id,label:text(s.label),start:time(s.start),end:time(s.end)}
 })
 const cells={}
 for(const [k,v] of Object.entries(input.cells||{})){
   const [row,day,...rest]=k.split('/')
   check(rows.has(row)&&!rest.length&&(/^[0-6]$/.test(day)||date(day))&&(v===''||ids.has(v)))
   cells[k]=v
 }
 return {job:text(input.job,60),label:text(input.label),anchor:date(input.anchor),cycle:input.cycle,people,shifts,cells,revision:crypto.randomUUID()}
}
