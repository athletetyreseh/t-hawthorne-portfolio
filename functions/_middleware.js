// This Pages deployment also serves the existing portfolio. Only expose OnWatch
// and its required application endpoints on the OnWatch hostname.
export function onRequest({request,next}){
  const url=new URL(request.url)
  if(!['onwatchops.com','www.onwatchops.com'].includes(url.hostname))return next()
  if(url.hostname==='www.onwatchops.com'||url.pathname==='/'){
    url.hostname='onwatchops.com'
    if(url.pathname==='/')url.pathname='/onwatch/'
    return Response.redirect(url,308)
  }
  const path=url.pathname
  if(path==='/onwatch'||path.startsWith('/onwatch/')||
    path.startsWith('/lifeops/api/v1/')||path.startsWith('/officer-schedule/'))return next()
  return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}})
}
