const $ = s => document.querySelector(s)
const modal = $('dialog'), body = $('#body'), note = $('#note'), problem = $('#problem')
const native = location.hash === '#android'
let catalog = [], issued = new Set(), filter = 0, version = 0, stream, saving = false
if (native) $('h1').hidden = true

async function request(path, options = {}) {
  const response = await fetch('/badges/' + path, {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(18000), ...options})
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data?.error || 'Please refresh inventory.'), {status:response.status})
  return data
}
function draw() {
  const counts = $('#counts'), list = $('#cards')
  counts.replaceChildren()
  const values = [catalog.length, catalog.length - issued.size, issued.size]
  for (const [index,label] of ['Total','Available','Issued'].entries()) {
    const button = document.createElement('button')
    const number = document.createElement('strong')
    number.className = ['','available','issued'][index]
    number.textContent = values[index]
    button.append(number,label)
    button.setAttribute('aria-pressed',index === filter)
    button.onclick = () => {filter = index; draw()}
    counts.append(button)
  }
  list.replaceChildren()
  const normalize = s => s.toLowerCase().replace(/[^a-z0-9]/g,'')
  const query = normalize($('#search input').value)
  for (const card of catalog) {
    const out = issued.has(card.slug)
    if (filter && filter !== (out ? 2 : 1)) continue
    if (!normalize(card.code+' '+card.group).includes(query)) continue
    const row = document.createElement('button')
    row.innerHTML = '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M3 10h18M6 15h4"/></svg><span></span><em></em>'
    const group = document.createElement('small')
    group.textContent = card.group
    row.querySelector('span').append(card.code,group)
    const status = row.querySelector('em')
    status.className = out ? 'issued' : 'available'
    status.textContent = out ? 'Issued' : 'Available'
    row.onclick = () => openCard(card)
    list.append(row)
  }
  if (!list.childElementCount) list.textContent = 'No matching cards'
}
async function refresh(message = '') {
  const current = ++version
  try {
    const [desk, active] = await Promise.all([request('catalog.json'), request('api/status')])
    if (current !== version) return
    if (!Array.isArray(active) || !Array.isArray(desk.badges)) throw Error()
    catalog = desk.badges
    issued = new Set(catalog.filter(c => active.includes(c.slug)).map(c => c.slug))
    draw()
    $('#scan').disabled = false
    note.textContent = message || 'Updated ' + new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})
  } catch {
    if (current === version) note.textContent = message + ' Inventory unavailable. Refresh to verify counts.'
  }
}
function stopCamera() {
  body.querySelector("video")?.clearTorch?.()
  stream?.getTracks().forEach(track => track.stop())
  stream = null
}
function show(title) {
  stopCamera()
  $('#title').textContent = title
  problem.textContent = ''
  body.replaceChildren()
  if (!modal.open) modal.showModal()
}
$('#close').onclick = () => modal.close()
modal.oncancel = e => {if (saving) e.preventDefault()}
modal.onclose = () => {stopCamera(); body.replaceChildren()}

async function photo(file) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1600 / Math.max(bitmap.width,bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.82))
  if (!blob || blob.size > 2000000) throw Error()
  return blob
}
async function occupied(path) {
  const state = await request(path)
  if (state === null) return false
  if (state?.occupied === true) return true
  throw Error()
}
async function openCard(card) {
  show(card.code)
  const path = 'api/badge/' + card.slug
  const summary = document.createElement('p')
  body.append(summary)
  summary.textContent = 'Checking availability…'
  let out
  try {out = await occupied(path)}
  catch {summary.textContent = 'Unable to verify availability. Close and try again.'; return}
  if (!summary.isConnected || !modal.open) return
  out ? issued.add(card.slug) : issued.delete(card.slug)
  draw()
  summary.textContent = card.group + (out ? ' · Issued' : ' · Available')
  if (out) {
    body.insertAdjacentHTML('beforeend','<form><p>Confirm you received this card back at the desk.</p><button class="primary">Confirm return</button></form>')
  } else body.append($('#issue').content.cloneNode(true))
  const form = body.querySelector('form')
  form.onsubmit = async e => {
    e.preventDefault()
    if (saving) return
    saving = $('#close').disabled = form.querySelector('button').disabled = true
    problem.textContent = ''
    let posted = false, lock = false
    try {
      const options = {method:'POST'}
      if (!out) {
        const data = new FormData(form)
        const file = form.querySelector('[type=file]').files[0]
        if (file) {
          try {data.append('photo',await photo(file),'photo.jpg')}
          catch {problem.textContent = 'Choose a smaller JPEG or PNG image.'; return}
        }
        options.body = data
      }
      if (await occupied(path) !== out) {
        lock = true
        problem.textContent = 'Availability changed. Reopen the card to continue.'
        refresh()
        return
      }
      posted = true
      const result = await request(path + (out ? '/return' : ''),options)
      if (out ? !result.returned : result.badge !== card.code) throw Error()
      modal.close()
      out ? issued.delete(card.slug) : issued.add(card.slug)
      draw()
      refresh(card.code + (out ? ' returned' : ' checked out'))
    } catch (error) {
      lock = error.status === 409 || (posted && (!error.status || error.status >= 500))
      problem.textContent = lock ? 'Check inventory before trying again. Close and reopen the card.' :
        error.status ? error.message : 'Could not check availability. Try again.'
      refresh()
    } finally {
      saving = $('#close').disabled = false
      form.querySelector('button').disabled = lock
    }
  }
}
window.scanCard = result => {
  const value = result.trim()
  const card = catalog.find(c => value === 'https://t-hawthorne.com/badges/b/'+c.slug ||
    value.toLowerCase() === c.slug || value.toUpperCase() === c.code)
  if (card) openCard(card)
  else if (modal.open) problem.textContent = 'Unknown QR code. Scan a visitor card.'
  else note.textContent = 'Unknown QR code. Scan a visitor card.'
}
$('#scan').onclick = async () => {
  if (native) {location.href = 'onwatch://scan-card'; return}
  show('Scan access card')
  const video = document.createElement('video')
  video.playsInline = video.muted = true
  body.append(video)
  try {
    const detector = new BarcodeDetector({formats:['qr_code']})
    const camera = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
    if (!video.isConnected) {camera.getTracks().forEach(t => t.stop()); return}
    stream = video.srcObject = camera
    await video.play()
    if(video.srcObject)mountScanTorch(video,false)
    while (video.isConnected && modal.open) {
      const [code] = await detector.detect(video)
      if (code && video.isConnected && modal.open) window.scanCard(code.rawValue)
      await new Promise(resolve => setTimeout(resolve,220))
    }
  } catch {
    if (video.isConnected) {
      stopCamera()
      video.remove()
      problem.textContent = 'Camera scanning unavailable in this browser. Search by card number or scan with OnWatch for Android.'
    }
  }
}
$('#search input').oninput = () => {if (catalog.length) draw()}
$('#reload').onclick = () => refresh()
document.addEventListener('visibilitychange', () => {
  if (document.hidden && stream) {stopCamera(); modal.close()}
  if (!document.hidden && !modal.open) refresh()
})
setInterval(() => {if (!document.hidden && !modal.open) refresh()},15000)
refresh()

modal.addEventListener('click',e=>{
 if(e.target!==modal||saving)return
 const rect=modal.getBoundingClientRect()
 if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)modal.close()
})
