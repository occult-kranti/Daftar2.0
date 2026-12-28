import test from 'node:test'
import assert from 'node:assert/strict'
import { open, remember, recall } from './memory.mjs'

test('scoped observation stream', () => {
  const db = open()
  const id = remember(db,'w','daisy','j','event','missing save')
  assert.equal(recall(db,'w','daisy')[0].id, id)
  assert.deepEqual(recall(db,'v','daisy'),[])
  assert.deepEqual(recall(db,'w','arthur'),[])
  db.close()
})

import { profile, reflect, learn, skills, retire } from './memory.mjs'
test('ranked recall limits reflections, profiles are stable',()=>{
  const db=open()
  for(let i=0;i<5;i++) reflect(db,'w','daisy','j','missing','check save')
  remember(db,'w','daisy','j','event','engine')
  const notes=recall(db,'w','daisy','engine')
  assert.equal(notes.length,3)
  assert.equal(notes[0].detail,'engine')
  assert.equal(profile('daisy').temperature,.2)
  assert.throws(()=>profile('constructor'))
  db.close()
})
test('retirement is scoped',()=>{
  const db=open()
  const id=learn(db,'w','daisy','accepted','Preflight')
  assert.equal(retire(db,'x','daisy',id),0)
  assert.equal(skills(db,'w','daisy')[0].id,id)
  assert.equal(retire(db,'w','daisy',id),1)
  assert.deepEqual(skills(db,'w','daisy'),[])
  db.close()
})

import { invalidate, archiveNotes } from './memory.mjs'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('reopen journal, recall latency and receipt invalidation',t=>{
  const dir=mkdtempSync(join(tmpdir(),'daftar-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'journal.db')
  let db=open(path)
  const id=learn(db,'w','daisy','accepted','Preflight')
  db.exec('BEGIN')
  for(let i=0;i<1000;i++) remember(db,'w','daisy','job'+i,'event','checkpoint '+i)
  db.exec('COMMIT')
  db.close()
  db=open(path)
  assert.equal(learn(db,'w','daisy','later','Preflight'),id)
  assert.equal(archiveNotes(db,'w','daisy','job0').length,1)
  const times=Array.from({length:100},()=>{
    const start=performance.now()
    assert.equal(recall(db,'w','daisy','checkpoint').length,10)
    return performance.now()-start
  })
  t.diagnostic('recall p95 ms '+times.sort((a,b)=>a-b)[94].toFixed(3))
  assert.equal(invalidate(db,'w','daisy','accepted'),1)
  assert.deepEqual(skills(db,'w','daisy'),[])
  db.close()
})
