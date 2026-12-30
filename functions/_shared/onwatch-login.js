import {createRemoteJWKSet,jwtVerify} from 'jose'

const providers={
  google:{
    title:'Google',issuer:'https://accounts.google.com',
    authorize:'https://accounts.google.com/o/oauth2/v2/auth',
    token:'https://oauth2.googleapis.com/token',
    keys:'https://www.googleapis.com/oauth2/v3/certs'
  },
  microsoft:{
    title:'Microsoft',issuer:'https://login.microsoftonline.com',
    authorize:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    keys:'https://login.microsoftonline.com/common/discovery/v2.0/keys'
  },
  apple:{
    title:'Apple',issuer:'https://appleid.apple.com',
    authorize:'https://appleid.apple.com/auth/authorize',
    token:'https://appleid.apple.com/auth/token',
    keys:'https://appleid.apple.com/auth/keys'
  }
}
const signingKeys=new Map()
export function loginProviders(env){
  return Object.entries(providers).filter(([key])=>{
    const prefix='OW_'+key.toUpperCase()
    return env[prefix+'_ID']&&env[prefix+'_SECRET']
  }).map(([key,provider])=>({key,title:provider.title}))
}

export async function authenticateProvider(request,env,callback,provider,sessionState){
  const config=providers[provider]
  const prefix='OW_'+provider.toUpperCase()
  const client_id=env[prefix+'_ID']
  const fields={client_id,redirect_uri:callback}
  if(!sessionState){
    const state=crypto.randomUUID(),nonce=crypto.randomUUID()
    const query=new URLSearchParams({...fields,response_type:'code',scope:'openid email profile',state,nonce})
    if(provider==='apple'){
      query.set('response_mode','form_post')
      query.set('scope','openid email name')
    }
    return {location:config.authorize+'?'+query,cookie:[provider,state,nonce].join('.')}
  }
  const [savedProvider,state,nonce]=sessionState.split('.')
  const params=request.method==='POST'?new URLSearchParams(await request.text()):new URL(request.url).searchParams
  if(provider!==savedProvider||!nonce||!state||params.get('state')!==state||!params.get('code'))return null
  const response=await fetch(config.token,{method:'POST',body:new URLSearchParams({
    ...fields,grant_type:'authorization_code',client_secret:env[prefix+'_SECRET'],code:params.get('code')
  })})
  if(!response.ok)return null
  const {id_token}=await response.json()
  if(!signingKeys.has(provider))signingKeys.set(provider,createRemoteJWKSet(new URL(config.keys)))
  const {payload}=await jwtVerify(id_token,signingKeys.get(provider),{
    algorithms:['RS256'],audience:client_id,requiredClaims:['exp','iat','iss','sub','nonce']
  })
  if(payload.nonce!==nonce||!payload.sub)return null
  let issuer=config.issuer
  if(provider==='microsoft'){
    if(!/^[0-9a-f-]{36}$/i.test(payload.tid||''))return null
    issuer+='/'+payload.tid+'/v2.0'
  }
  if(payload.iss!==issuer)return null
  const email=String(payload.email||'').toLowerCase()
  const verified=payload.email_verified===true||payload.email_verified==='true'
  const login=provider==='google'&&verified&&email&&email===env.OWNER_EMAIL?.toLowerCase()
    ?'owner:'+email:provider+':'+(provider==='microsoft'?payload.tid+':':'')+payload.sub
  return {login,email:verified?email:'',name:String(payload.name||email||config.title+' member').slice(0,60)}
}
