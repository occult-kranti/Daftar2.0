import {open,recall} from './memory.mjs'
import {setup,getJob,run} from './workflow.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const manager={workspace:'w',id:'m',role:'manager'}
const draft={action:'draft',prompt:'Fix restart',employee:'daisy',idempotencyKey:'draft-001'}
const action=(job,action)=>({id:job.id,expectedRevision:job.revision,idempotencyKey:job.id+job.revision+action,action})
test('restart branch records a scoped failure',()=>{
  const db=open()
  setup(db)
  const job=run(db,manager,draft)
  const blocked=run(db,manager,action(job,'approve'),{execute:()=>({blocker:'Missing save'})})
  assert.equal(getJob(db,'w',job.id).status,'blocked')
  assert.equal(getJob(db,'x',job.id),undefined)
  assert.ok(recall(db,'w','daisy').some(n=>n.kind==='reflection'))
  db.close()
})
test('only permitted transitions and bounded meeting',()=>{
  const db=open()
  setup(db)
  assert.throws(()=>run(db,{...manager,role:'viewer'},draft),/Manager/)
  const job=run(db,manager,draft)
  assert.throws(()=>run(db,manager,action(job,'ship')),/unavailable/)
  const blocked=run(db,manager,action(job,'approve'),{execute:()=>({blocker:'Missing save'})})
  const meeting=run(db,manager,action(blocked,'meeting'))
  assert.equal(meeting.meeting.length,3)
  assert.throws(()=>run(db,manager,action(meeting,'meeting')),/already/)
  const fixed=run(db,manager,action(meeting,'fixture'))
  assert.equal(fixed.status,'draft')
  assert.throws(()=>run(db,manager,{...action(job,'approve'),idempotencyKey:'new-approval'}),/Refresh/)
  db.close()
})
test('transaction rollback and idempotent retries',()=>{
  const db=open()
  setup(db)
  const job=run(db,manager,draft)
  assert.deepEqual(run(db,manager,draft),JSON.parse(JSON.stringify(job)))
  assert.throws(()=>run(db,manager,{...draft,prompt:'report'}),/reused/)
  assert.throws(()=>run(db,manager,action(job,'approve')),/unavailable/)
  assert.equal(getJob(db,'w',job.id).revision,1)
  db.close()
})
test('draft workload',t=>{
  const db=open()
  setup(db)
  const times=Array.from({length:120},(_,i)=>{
    const start=performance.now()
    run(db,manager,{...draft,idempotencyKey:String(i)})
    return performance.now()-start
  })
  t.diagnostic('draft p95 ms '+times.sort((a,b)=>a-b)[113].toFixed(3))
  db.close()
})
