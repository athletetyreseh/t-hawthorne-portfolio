export const plans = [
  {id:'site', name:'Site', monthly:49, included:15, capacity:'1 site · 15 staff', features:[
    'QR and NFC patrols with photos','Incident reports and PDF exports','Live activity and time entries','Pass-down, announcements and post orders']},
  {id:'operations', name:'Operations', monthly:119, included:40, capacity:'3 sites · 40 staff', features:[
    'Everything in Site','Visitors and restricted persons','Key and equipment tracking','Incident analytics and custom templates']},
  {id:'portfolio', name:'Portfolio', monthly:249, included:100, capacity:'8 sites · 100 staff', features:[
    'Everything in Operations','Company-wide site administration','Guided rollout across locations','Manager onboarding sessions']}
]
export const extraRate=3
export const price = (plan,cycle,staff=0) => (plan.monthly+Math.max(0,staff-plan.included)*extraRate) * (cycle==='annual'?10:1)
