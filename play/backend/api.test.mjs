import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {handle} from './index.mjs'

test('local HTTP lifecycle, attachment scope and permissions',async t=>{
  process.env.DAFTAR_WORK_DB=':memory:'
  const server=createServer((req,res)=>handle(req,res,{
    id:'tester',workspace:req.headers.scope||'w',role:req.headers.role||'manager'
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/work/'
  const send=(data,headers={})=>fetch(base+'command',{method:'POST',
    headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)})
  delete process.env.DAFTAR_OLLAMA_MODEL
  const disabled=await fetch(base+'plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employee:'daisy',prompt:'plan'})})
  assert.equal(disabled.status,503)
  const draft={action:'draft',prompt:'restart',employee:'daisy',idempotencyKey:'one'}
  assert.equal((await send(draft,{role:'viewer'})).status,403)
  assert.equal((await send({...draft,prompt:'x'.repeat(33000)})).status,413)
  let job=(await (await send(draft)).json()).job
  for(const action of ['approve','fixture','approve','review','accept','ship']) {
    const result=await send({action,id:job.id,expectedRevision:job.revision,idempotencyKey:action+job.revision})
    assert.equal(result.status,200)
    job=(await result.json()).job
  }
  assert.equal(job.status,'shipped')
  assert.equal(job.quality,100)
  assert.equal(job.events.filter(e=>e.usage?.settledMicros===0).length,2)
  const url=base+'artifact/'+job.id
  assert.equal((await fetch(url,{headers:{scope:'other'}})).status,404)
  const artifact=await fetch(url)
  assert.match(artifact.headers.get('content-disposition'),/^attachment/)
  assert.equal((await artifact.json()).digest,job.release.digest)
  const state=await (await fetch(base+'state')).json()
  assert.equal(state.skills.length,1)
  assert.equal(state.jobs.length,1)
  assert.equal(state.budget.perAcceptedMicros,0)
  const second=(await (await send({...draft,idempotencyKey:'two'})).json()).job
  assert.equal(second.skill.id,state.skills[0].id)
  const report=(await (await send({...draft,prompt:'budget',idempotencyKey:'three'})).json()).job
  const approved=await send({action:'approve',id:report.id,expectedRevision:1,idempotencyKey:'four'})
  assert.equal((await approved.json()).job.artifact.orders,3)
})
