const form=document.querySelector('form')
const fields=form.querySelector('fieldset')
const next=form.querySelector('#next')
const back=form.querySelector('#back')
const statusText=form.querySelector('output')
function step(first){
  fields.hidden=fields.disabled=back.hidden=first
  form.querySelector('small').textContent=first?'1 / 2':'2 / 2'
  next.textContent=first?'Continue →':'Contact sales →'
  statusText.textContent=''
  form.elements[first?'email':'name'].focus()
}
back.onclick=()=>step(true)
form.onsubmit=async event=>{
  event.preventDefault()
  if(fields.hidden)return step(false)
  next.disabled=back.disabled=true
  statusText.textContent=''
  try{
    const data=Object.fromEntries(new FormData(form))
    const response=await fetch('/onwatch/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,op:'salesInquiry'})})
    const result=await response.json()
    if(!response.ok||!result.saved)throw Error(result.error||'Please try again.')
    form.innerHTML='<h2 tabindex="-1">Request received</h2><p>Thanks for reaching out. Our team will follow up by email.</p><a href="/">← Return to OnWatch</a>'
    form.querySelector('h2').focus()
  }catch(error){
    statusText.textContent='Could not send. '+error.message
    next.disabled=back.disabled=false
  }
}
