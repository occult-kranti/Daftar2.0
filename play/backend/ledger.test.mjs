import test from 'node:test'
import assert from 'node:assert/strict'
import {open} from './memory.mjs'
import {ledger,budget,reserve,settle} from './ledger.mjs'
test('local default prevents external spend',()=>{
  const db=open()
  ledger(db)
  reserve(db,'w','j','r',0)
  settle(db,'w','r',0)
  assert.equal(budget(db,'w').settledMicros,0)
  assert.throws(()=>reserve(db,'w','j','r2',1),/Budget/)
  db.close()
})
test('quote, reserve, settle, retry, reject invalid units',()=>{
  const db=open()
  ledger(db)
  db.exec("INSERT INTO caps VALUES('w',50000)")
  reserve(db,'w','j','r',40000)
  assert.equal(budget(db,'w').pendingCount,1)
  assert.equal(budget(db,'x').pendingCount,0)
  assert.throws(()=>reserve(db,'w','j','r2',40000),/Budget/)
  assert.throws(()=>settle(db,'x','r',1),/Unknown/)
  for(const invalid of [-1,.1,NaN,Infinity,null]) assert.throws(()=>settle(db,'w','r',invalid),/Invalid/)
  settle(db,'w','r',31400)
  settle(db,'w','r',31400)
  assert.throws(()=>settle(db,'w','r',1),/Conflicting/)
  assert.equal(budget(db,'w').remainingMicros,18600)
  assert.equal(budget(db,'w').pendingCount,0)
  db.close()
})
test('overage stays visible, reservations cannot reopen settled receipts',()=>{
  const db=open()
  ledger(db)
  reserve(db,'w','j','r',0)
  reserve(db,'w','j','r',0)
  assert.equal(budget(db,'w').perAcceptedMicros,null)
  settle(db,'w','r',1)
  assert.equal(budget(db,'w').remainingMicros,-1)
  assert.throws(()=>reserve(db,'w','j','r',0),/closed/)
  assert.throws(()=>reserve(db,'w','k','s',0),/Budget/)
  db.exec("INSERT INTO accepted VALUES('w','job')")
  assert.equal(budget(db,'w').perAcceptedMicros,1)
  db.close()
})
test('local attempt ledger workload',t=>{
  const db=open()
  ledger(db)
  const times=Array.from({length:500},(_,i)=>{
    const start=performance.now()
    reserve(db,'w','job','request'+i,0)
    settle(db,'w','request'+i,0)
    return performance.now()-start
  })
  assert.equal(budget(db,'w').pendingCount,0)
  t.diagnostic('reserve + settle p95 ms '+times.sort((a,b)=>a-b)[474].toFixed(3))
  db.close()
})
import {setup,run} from './workflow.mjs'
test('manager limit requires a fresh value and preserves outstanding spend',()=>{
 const db=open();setup(db)
 const actor={role:'manager',workspace:'w',id:'a'}
 const cmd={id:'local',action:'cap',idempotencyKey:'1',expectedLimit:0,amount:100}
 assert.throws(()=>run(db,{...actor,role:'viewer'},cmd))
 run(db,actor,cmd)
 assert.equal(budget(db,'w').remainingMicros,100)
 reserve(db,'w','j','r',60)
 assert.throws(()=>run(db,actor,{...cmd,idempotencyKey:'2',expectedLimit:100,amount:55}))
 assert.throws(()=>run(db,actor,{...cmd,idempotencyKey:'3'}))
 db.close()
})
