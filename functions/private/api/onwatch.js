import { requireSameOrigin,ownerEmailFor } from '../../_shared/private-access.js'
import { bootstrap,reply } from '../../_shared/onwatch.js'
export async function onRequestPost(context){
  const {request,env,data}=context
  if(!requireSameOrigin(request)||!data.privateUser?.isAdmin||data.privateUser.email!==ownerEmailFor(context))return reply({},403)
  try{
    const {site,name,organization}=await request.json()
    if(organization!==undefined && (![organization,site].every(s=>typeof s==='string'&&s.trim()&&s.length<=55&&!s.includes(' / '))))return reply({},400)
    if(!organization&&!['Block 23','CityScape','Market Hall','North Garage'].includes(site))return reply({},400)
    const workspace=organization?organization.trim()+' / '+site.trim():site
    return reply(await bootstrap(env.SCHEDULER_DB,workspace,name))
  }catch(e){return reply({},e.status||503)}
}
