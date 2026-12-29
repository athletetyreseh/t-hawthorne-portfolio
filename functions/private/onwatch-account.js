import {accounts} from '../onwatch/account.js'
import {ownerEmailFor} from '../_shared/private-access.js'
export function onRequestGet(context){
  const user=context.data.privateUser
  if(!user?.isAdmin||!user.email||user.email!==ownerEmailFor(context))return new Response('Owner only',{status:403})
  return accounts(context,user.email)
}
