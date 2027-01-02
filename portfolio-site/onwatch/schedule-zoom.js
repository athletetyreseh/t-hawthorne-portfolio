// Scale the workspace only, keeping the point under the gesture stationary.
function scheduleZoom(surface,scale,apply,scroll,outer=false){
 let start,initial
 surface.style.touchAction='pan-x pan-y'
 function resize(value,x,y){
   const next=Math.max(.4,Math.min(2,value))
   const pane=scroll()
   const before=pane?.getBoundingClientRect()
   const left=pane&&pane.scrollLeft,top=pane&&pane.scrollTop
   const ratio=next/scale
   apply(next)
   if(pane){
     const after=pane.getBoundingClientRect()
     if(!outer){
       pane.scrollLeft=(left+x-before.left)*ratio-(x-after.left)
       pane.scrollTop=(top+y-before.top)*ratio-(y-after.top)
     }else{
     pane.scrollLeft=left+((x-before.left)-(x-after.left)/ratio)/scale
     pane.scrollTop=top+((y-before.top)-(y-after.top)/ratio)/scale
     }
   }
   scale=next
 }
 function pinch(e){
   if(e.touches.length!==2){start=0;return}
   const [a,b]=e.touches
   const span=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
   if(!span)return
   if(e.cancelable)e.preventDefault()
   e.stopPropagation()
   if(!start){start=span;initial=scale;return}
   resize(initial*span/start,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2)
 }
 for(const name of ['touchstart','touchmove','touchend','touchcancel'])surface.addEventListener(name,pinch,{capture:true,passive:false})
 surface.addEventListener('wheel',e=>{
   if(!e.ctrlKey&&!e.metaKey)return
   e.preventDefault()
   resize(scale*Math.exp(-e.deltaY*.008),e.clientX,e.clientY)
 },{passive:false,capture:true})
}
