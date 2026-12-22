import { requireSameOrigin,ownerEmailFor } from '../../_shared/private-access.js'
import { bootstrap,reply } from '../../_shared/onwatch.js'
export async function onRequestPost(context){
  const {request,env,data}=context
  if(!requireSameOrigin(request)||!data.privateUser?.isAdmin||data.privateUser.email!==ownerEmailFor(context))return reply({},403)
  try{
    const {site,name}=await request.json()
    return reply(await bootstrap(env.SCHEDULER_DB,site,name))
  }catch(e){return reply({},e.status||503)}
}
