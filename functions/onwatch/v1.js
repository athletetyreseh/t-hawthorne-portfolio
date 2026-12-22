import { workspace, reply } from '../_shared/onwatch.js'
export async function onRequestPost({env,request}){
  const origin=request.headers.get('Origin')
  if(origin&&origin!==new URL(request.url).origin)return reply({},403)
  const bearer=request.headers.get('Authorization')||''
  if(!bearer.startsWith('Bearer '))return reply({},403)
  if(Number(request.headers.get('Content-Length'))>4000000)return reply({},413)
  try{
    const body=await request.text()
    if(body.length>4000000)return reply({},413)
    return reply(await workspace(env.SCHEDULER_DB,bearer.slice(7),JSON.parse(body)))
  }catch(e){return reply({},e.status||((e instanceof SyntaxError||e instanceof TypeError)?400:503))}
}
