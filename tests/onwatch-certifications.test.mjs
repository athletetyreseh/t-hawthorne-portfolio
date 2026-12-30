import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from './onwatch.test.mjs'
import {bootstrap,workspace} from '../functions/_shared/onwatch.js'
import {syncCertifications} from '../lifeops/onwatch-certifications.js'
import {siteEnv} from '../lifeops/sites.js'

test('Certification renewals stay site scoped and reuse the same LifeOps record',async()=>{
  const watch=localDB(),life=localDB(),env={LIFE:life}
  const siteId='a'.repeat(32)
  const target=siteEnv(env,siteId).LIFE
  await life.batch([life.prepare('CREATE TABLE lo_'+siteId+'_items(id TEXT PRIMARY KEY,space TEXT,kind TEXT,data TEXT,actor TEXT,creator TEXT,created INTEGER,updated INTEGER,action TEXT,version INTEGER DEFAULT 1,request TEXT)')])
  const {key}=await bootstrap(watch,'Block 23','Manager')
  const person=(await workspace(watch,key,{})).id
  const edit=(previous,expiry)=>workspace(watch,key,{op:'credential',kind:'CPR',person,previous,expiry})
  const refresh=()=>syncCertifications(env,'Block 23',siteId,watch)
  const get=()=>target.prepare('SELECT * FROM items').first()
  await edit('','2027-01-21')
  await refresh()
  const created=await get()
  assert.equal(JSON.parse(created.data).expiration,'2027-01-21')
  await refresh()
  assert.equal((await get()).version,1)
  await edit('2027-01-21','2028-01-21')
  await refresh()
  const renewed=await get()
  assert.equal(renewed.id,created.id)
  assert.equal(JSON.parse(renewed.data).expiration,'2028-01-21')
  await edit('2028-01-21','')
  await refresh()
  assert.equal(JSON.parse((await get()).data).status,'cancelled')
})
