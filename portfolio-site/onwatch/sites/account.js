const panel = document.querySelector('#panel');
const actions = document.querySelector('#actions');
const title = document.querySelector('#title');
const identity = document.querySelector('#identity');
const status = document.querySelector('output');
const params = new URLSearchParams(location.search);
let screen = params.has('companies') ? 'companies' : params.has('manage') ? 'manage' : 'sites';
if (location.hash.startsWith('#android=')) {
  const challenge = location.hash.slice(9);
  if (/^[a-zA-Z0-9_-]{43}$/.test(challenge)) {
    sessionStorage.setItem('owAndroidHandoff', JSON.stringify({challenge,expires:Date.now()+900000}));
  }
  history.replaceState(null,'',location.pathname+location.search);
}
const ownerCode=location.hash.startsWith('#owner=')?location.hash.slice(7):'';
if(ownerCode)history.replaceState(null,'',location.pathname+location.search);
sessionStorage.removeItem('owChallenge');
async function ownerSignIn(){
  const verifier=crypto.randomUUID();
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const challenge=Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  sessionStorage.removeItem('owOwnerRedeemed');
  sessionStorage.setItem('owOwnerVerifier',verifier);
  location.assign('https://t-hawthorne.com/private/onwatch-account?onwatchops='+challenge);
}

function androidChallenge() {
  const pending = JSON.parse(sessionStorage.getItem('owAndroidHandoff') || 'null');
  if (pending?.expires > Date.now()) return pending.challenge;
  sessionStorage.removeItem('owAndroidHandoff');
}
async function api(op,fields={}) {
  const response = await fetch('/onwatch/account',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op,...fields}),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Try again.');
  return result;
}
function add(parent,tag,text='') {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}
function run(fn) {
  return async event => {
    event?.preventDefault();
    status.textContent = '';
    const element = event?.submitter || event?.currentTarget;
    if (element?.tagName === 'BUTTON') element.disabled = true;
    try { await fn(); }
    catch (error) { status.textContent = error.message; }
    finally { if (element?.tagName === 'BUTTON') element.disabled = false; }
  };
}
function button(parent,label,fn,className='') {
  const control = add(parent,'button',label);
  control.type = 'button';
  control.className = className;
  control.onclick = run(fn);
  return control;
}
function link(parent,label,url) {
  const anchor = add(parent,'a',label);
  anchor.href = url;
  return anchor;
}
function form(parent,label,op,fields,collapsed=false) {
  if (collapsed) {
    parent = add(parent,'details');
    add(parent,'summary',label);
  }
  const entry = add(parent,'form');
  for (const [name,hint] of Object.entries(fields)) {
    const input = add(add(entry,'label',hint),'input');
    input.name = name;
    input.required = name !== 'address';
    input.maxLength = 256;
    if (['password','key'].includes(name)) input.type = 'password';
    input.autocomplete = name === 'password' ? (op === 'signup' ? 'new-password' : 'current-password') : name === 'login' ? 'username' : 'off';
  }
  add(entry,'button',label).className = 'primary';
  entry.onsubmit = run(async () => {
    await api(op,Object.fromEntries(new FormData(entry)));
    if (screen === 'signup') screen = 'sites';
    await render();
  });
}
function go(next) {
  screen = next;
  return render();
}
async function signOut() {
  await api('logout');
  const device = await fetch('/onwatch/device?logout=1',{method:'POST'});
  if (!device.ok) throw Error('Could not disconnect this browser. Try again.');
  sessionStorage.removeItem('owAndroidHandoff');
  location.replace('/onwatch/sites/');
}
async function openSite(site) {
  await api('open',{id:site.id});
  location.replace('/onwatch/');
}
async function handoff(challenge) {
  const {code} = await api('transfer',{challenge});
  sessionStorage.removeItem('owAndroidHandoff');
  const anchor = link(panel,'Open OnWatch again','intent://account/return?code='+code+'#Intent;scheme=onwatch;package=com.hawthorne.onwatch;end');
  anchor.click();
}
async function render() {
  if(ownerCode&&!sessionStorage.getItem('owOwnerRedeemed')){
    const verifier=sessionStorage.getItem('owOwnerVerifier');
    sessionStorage.removeItem('owOwnerVerifier');
    if(verifier){
      try{await api('ownerHandoff',{code:ownerCode,verifier});}
      catch{status.textContent='Owner sign-in expired. Please try again.';}
    }
    sessionStorage.setItem('owOwnerRedeemed','yes');
  }
  const account = await api('list');
  panel.replaceChildren();
  actions.replaceChildren();
  identity.hidden = !account.name;
  identity.textContent = account.name || '';
  const challenge = androidChallenge();
  if (!account.name) {
    const creating = screen === 'signup';
    title.textContent = creating ? 'Create an account' : 'Sign in';
    for(const provider of account.providers||[]){
      button(panel,'Continue with '+provider.title,()=>location.assign('/onwatch/account?'+provider.key),'primary');
    }
    form(panel,creating?'Create account':'Sign in',creating?'signup':'login',creating
      ? {name:'Full name',login:'Username',password:'Password (at least 12 characters)'}
      : {login:'Username',password:'Password'});
    button(actions,creating?'Back to sign-in':'Create an account',()=>go(creating?'sites':'signup'));
    if (!creating){
      if(location.hostname==='onwatchops.com')button(actions,'Owner sign-in',ownerSignIn);
      else link(actions,'Owner sign-in','/private/onwatch-account');
    }
    return;
  }
  const sites = account.sites || [];
  const pending = account.pending || [];
  const companies = account.companies || [];
  if (screen === 'companies') {
    title.textContent = 'Companies';
    if(account.mailTest){
      button(panel,'Send test PDF to my email',async()=>{
        await api('testReportMail');
        status.textContent='Email provider accepted the test. Check your owner inbox.';
      });
    }
    button(actions,'Back to my sites',()=>go('sites'));
    const setup = add(panel,'details');
    add(setup,'summary','Set up a company');
    form(setup,'Create company','createCompany',{name:'Company name',address:'Company address (optional)'});
    form(panel,'Join a company','joinCompany',{code:'Company invite code'},true);
    for (const company of companies) {
      const card = add(panel,'details');
      add(card,'summary',company.name);
      add(card,'p',company.address || 'Company address has not been added');
      if (company.role === 'Admin') {
        const settings = add(card,'details');
        add(settings,'summary','General information');
        const entry = add(settings,'form');
        const name = add(add(entry,'label','Company name'),'input');
        const address = add(add(entry,'label','Company address'),'input');
        name.value = company.name;
        name.required = true;
        address.value = company.address;
        const logo=add(add(entry,'label','Report logo'),'input');
        logo.type='file';
        logo.accept='image/png,image/jpeg';
        const preview=add(entry,'img');
        preview.style.cssText='max-width:150px;background:white';
        preview.hidden=!company.logo;
        if(company.logo)preview.src=company.logo;
        button(entry,'Remove logo',()=>{company.logo='';preview.hidden=true;logo.value='';});
        const pdf=add(add(entry,'label','Attach a PDF to each routed report email'),'input');
        pdf.type='checkbox';
        pdf.style.width='auto';
        pdf.checked=company.pdf;
        for(const site of sites.filter(s=>s.companyId===company.id)){
          const location=add(card,'form');
          const field=add(add(location,'label',site.siteLabel+' · report address'),'input');
          field.value=site.address;
          field.maxLength=250;
          add(location,'button','Save site address');
          location.onsubmit=run(async()=>{
            await api('reportAddress',{company:company.id,site:site.site,address:field.value});
            status.textContent='Site address saved.';
          });
        }
        add(entry,'button','Save company information').className = 'primary';
        entry.onsubmit = run(async()=>{
          if(logo.files.length){
            const image=await createImageBitmap(logo.files[0]);
            const ratio=Math.min(1,480/image.width,240/image.height);
            const canvas=document.createElement('canvas');
            canvas.width=Math.max(1,Math.round(image.width*ratio));
            canvas.height=Math.max(1,Math.round(image.height*ratio));
            const ctx=canvas.getContext('2d');
            ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.drawImage(image,0,0,canvas.width,canvas.height);
            image.close();
            company.logo=canvas.toDataURL('image/jpeg',0.84);
          }
          await api('companyDetails',{company:company.id,name:name.value,address:address.value,logo:company.logo,pdf:pdf.checked});
          await render();
          status.textContent = 'Company information saved.';
        });
        const invite = add(card,'div');
        button(invite,'Generate company invite',async()=>{
          if(!confirm('Generate a new company code? Any previous code will stop working.'))return;
          const {code}=await api('companyInvite',{company:company.id});
          invite.querySelector('code')?.remove();
          add(invite,'code',code);
          status.textContent='Share this code with people joining your company. Site access is assigned separately.';
        },'text-link');
        const create = add(card,'details');
        add(create,'summary','Set up a site');
        const siteForm = add(create,'form');
        const site = add(add(siteForm,'label','Site name'),'input');
        site.required = true;
        add(siteForm,'button','Create site').className = 'primary';
        siteForm.onsubmit = run(async()=>{
          await api('create',{company:company.id,site:site.value});
          await go('sites');
        });
      } else add(card,'p','Ask your site manager for a site invite or assignment.');
    }
    return;
  }
  if (screen === 'manage') {
    title.textContent = 'Manage site access';
    button(actions,'Back to my sites',()=>go('sites'));
    form(panel,'Join a site','join',{code:'Site invite code'},true);
    form(panel,'Link a site key','claim',{key:'Personal access key'},true);
    button(actions,'Companies',()=>go('companies'));
    const security = add(panel,'details');
    add(security,'summary','Linked devices');
    button(security,'Disconnect linked phones',async()=>{
      if (confirm('Revoke account sign-ins on all phones?')) {
        await api('revoke');
        status.textContent = 'Linked phones disconnected.';
      }
    });
    return;
  }
  title.textContent = challenge ? 'Continue to OnWatch' : sites.length ? 'Your sites' : 'Connect to a site';
  if (challenge && sites.length) {
    button(panel,'Continue in OnWatch for Android',()=>handoff(challenge),'primary');
    button(actions,'Use the website instead',()=>{
      sessionStorage.removeItem('owAndroidHandoff');
      return render();
    });
  } else {
    const grouped = new Map();
    for (const site of sites) {
      const group = site.companyId || '';
      if (!grouped.has(group)) grouped.set(group,[]);
      grouped.get(group).push(site);
    }
    for (const entries of grouped.values()) {
      const section=add(panel,'section');
      section.className='site-group';
      if (grouped.size>1||entries[0].company) add(section,'h2',entries[0].company || 'Other assigned sites');
      for (const site of entries) {
        const control = button(section,'',()=>openSite(site),'site');
        add(control,'strong',site.siteLabel || site.site);
        add(control,'small',site.role);
        add(control,'span','→').setAttribute('aria-hidden','true');
      }
    }
    if (!sites.length && !pending.some(request=>request.status==='Pending')) {
      form(panel,'Request site access','join',{code:'Site invite code'});
    }
    for (const request of pending) add(panel,'small',request.site+' · '+request.status);
    if (pending.some(request=>request.status==='Pending')) button(actions,'Refresh requests',render);
  }
  button(actions,companies.length?'Companies':'Set up or join a company',()=>go('companies'));
  button(actions,'Manage site access',()=>go('manage'));
  button(actions,'Sign out',signOut);
}
run(render)();
