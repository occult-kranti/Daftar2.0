import test from 'node:test'
import assert from 'node:assert/strict'
import {toolsFor} from './tools.mjs'

test('save repair needs a supplied fixture and fixes a real regression',()=>{
  const tools=toolsFor()
  const job={family:'restart'}
  assert.match(tools.execute(job).blocker,/Missing/)
  job.fixture='checkpoint-v1'
  const {artifact}=tools.execute(job)
  assert.equal(artifact.before.checkpoint,0)
  assert.equal(artifact.after.checkpoint,7)
  assert.ok(tools.verify({...job,artifact}))
})
test('layout handles collisions, boundary and tampered receipts',()=>{
  const tools=toolsFor()
  const input={width:1,height:1,tiles:[{x:0,y:0}]}
  const job={family:'layout',layout:input}
  job.artifact=tools.execute(job).artifact
  assert.ok(tools.verify(job))
  job.artifact.count=2
  assert.equal(tools.verify(job),false)
  input.tiles.push(input.tiles[0])
  assert.match(tools.execute(job).blocker,/Duplicate/)
  input.tiles=[{x:-1,y:0}]
  assert.match(tools.execute(job).blocker,/outside/)
})
test('trusted fixture throughput',t=>{
  const tools=toolsFor()
  const job={family:'restart',fixture:'checkpoint-v1'}
  const times=Array.from({length:100},()=>{
    const start=performance.now()
    job.artifact=tools.execute(job).artifact
    assert.ok(tools.verify(job))
    return performance.now()-start
  })
  t.diagnostic('repair + verify p95 ms '+times.sort((a,b)=>a-b)[94].toFixed(3))
})
