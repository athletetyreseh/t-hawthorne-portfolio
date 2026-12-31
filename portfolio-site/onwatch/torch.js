function mountScanTorch(video,initial){
  const track=video.srcObject?.getVideoTracks()[0]
  if(!track||!video.isConnected||track.readyState==='ended')return
  video.clearTorch?.()
  const button=document.createElement('button')
  button.type='button'
  button.style.cssText='display:grid;place-items:center;margin:0 0 4px auto;border:0;width:46px;height:46px;border-radius:50%;padding:0;background:#252527;color:#c5c6c9'
  video.before(button)
  let lit=false
  function display(enabled){
    lit=enabled
    button.setAttribute('aria-pressed',String(lit))
    button.title=button.ariaLabel=lit?'Turn flash off':'Turn flash on'
    button.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="'+(lit?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M14 2 4 14h7l-2 8 11-13h-8z"/>'+(lit?'':'<path d="M3 3l18 18" stroke="#252527" stroke-width="4"/><path d="M3 3l18 18"/>')+'</svg>'
  }
  function unavailable(){
    button.disabled=true;button.style.opacity='.52'
    button.title=button.ariaLabel='Flash unavailable'
  }
  async function apply(on){
    button.disabled=true
    try{
      await track.applyConstraints({advanced:[{torch:on}]})
      display(track.getSettings?.().torch??on)
      button.disabled=false
    }catch{unavailable()}
  }
  video.clearTorch=()=>{button.remove();delete video.clearTorch}
  display(false)
  if(!track.getCapabilities?.().torch)unavailable()
  else if(initial)apply(true)
  button.onclick=()=>apply(!lit)
}
