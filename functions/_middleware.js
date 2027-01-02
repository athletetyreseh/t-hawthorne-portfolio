// This Pages deployment also serves the existing portfolio. Only expose OnWatch
// and its required application endpoints on the OnWatch hostname.
export async function onRequest({request,next,env}){
  const url=new URL(request.url)
  const path=url.pathname
  // Retire old tour assets even when the static cache still has a copy.
  if(/^\/onwatch\/front\/(home|keys|activity|notes)\.jpg$/i.test(path)){
    return new Response(null,{status:410,headers:{'Cache-Control':'no-store'}})
  }
  if(['t-hawthorne.com','www.t-hawthorne.com'].includes(url.hostname)&&
    ['GET','HEAD'].includes(request.method)&&['/onwatch','/onwatch/','/onwatch/sites/','/onwatch/sites'].includes(path)){
    url.hostname='onwatchops.com'
    return Response.redirect(url,302)
  }
  if(!['onwatchops.com','www.onwatchops.com'].includes(url.hostname))return next()
  if(url.hostname==='www.onwatchops.com'){
    url.hostname='onwatchops.com'
    return Response.redirect(url,308)
  }
  if(path==='/'&&['GET','HEAD'].includes(request.method)){
    const signedIn=/(?:^|; *)__Host-ow-device=.+/.test(request.headers.get('Cookie')||'')
    url.pathname=signedIn?'/onwatch/':'/onwatch/front/'
    const asset=await env.ASSETS.fetch(new Request(url,request))
    const response=new Response(asset.body,asset)
    if(!signedIn)response.headers.delete('X-Robots-Tag')
    return response
  }
  if(['GET','HEAD'].includes(request.method)&&(path.startsWith('/private/')||path.startsWith('/badges/'))){
    url.hostname='t-hawthorne.com'
    return Response.redirect(url,307)
  }
  if(/^\/tools\/(th-operations-scheduler|guard-rotation|shift-scheduler|fire-drill-training)\//.test(path))return next()
  if(path==='/onwatch'||path.startsWith('/onwatch/')||
    path.startsWith('/lifeops/api/v1/')||path.startsWith('/officer-schedule/'))return next()
  return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}})
}
