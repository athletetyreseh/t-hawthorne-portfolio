import {memberDigest,resolveDevice,watchDb} from '../_shared/onwatch-device.js'
import { workspace, reply } from '../_shared/onwatch.js'
export async function onRequestPost({env,request}){
  const origin=request.headers.get('Origin')
  if(origin&&origin!==new URL(request.url).origin)return reply({},403)
  const bearer=request.headers.get('Authorization')||''
  const device=bearer==='Device'?await resolveDevice(request,env):null
  if(!device&&!bearer.startsWith('Bearer '))return reply({},403)
  if(Number(request.headers.get('Content-Length'))>4000000)return reply({},413)
  try{
    const body=await request.text()
    if(body.length>4000000)return reply({},413)
    return reply(await workspace(watchDb(env),device?.digest||bearer.slice(7),JSON.parse(body),{deviceDigest:device?.digest||await memberDigest(watchDb(env),bearer.slice(7))}))
  }catch(e){return reply({},e.status||((e instanceof SyntaxError||e instanceof TypeError)?400:503))}
}
