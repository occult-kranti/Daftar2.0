import {isText,verifyText} from './writing.mjs'
import {gitRepair} from './git-repair.mjs'
import {budget} from './ledger.mjs'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

function restart(save,policy) {
  return {checkpoint:policy.preserve?save.checkpoint:0,lives:3}
}
function repair(job) {
  const path=mkdtempSync(join(tmpdir(),'daftar-'))
  try {
    const file=join(path,'restart.json')
    writeFileSync(file,'{"preserve":false}')
    const fixture=join(path,'save.json')
    if(job.fixture==='checkpoint-v1') writeFileSync(fixture,'{"checkpoint":7,"lives":0}')
    const read=f=>JSON.parse(readFileSync(f,'utf8'))
    let save
    try {save=read(fixture)} catch(e) {
      if(e.code==='ENOENT') return {blocker:'Missing checkpoint save',correction:'Select the bundled fixture'}
      throw e
    }
    const before=restart(save,read(file))
    writeFileSync(file,'{"preserve":true}')
    const policy=read(file)
    const after=restart(save,policy)
    const unchanged=JSON.stringify(read(fixture))===JSON.stringify(save)
    return {artifact:{before,after,policy,unchanged},detail:'Checkpoint '+before.checkpoint+' → '+after.checkpoint}
  } finally {rmSync(path,{recursive:true,force:true})}
}


import {createHash} from 'node:crypto'
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const fallback={width:64,height:40,tiles:[{x:13,y:9},{x:32,y:8},{x:51,y:9},{x:13,y:29},{x:51,y:29}]}
function layout(input=fallback) {
  const {width,height,tiles}=input??{}
  const valid=n=>Number.isInteger(n)&&n>0&&n<=512
  const blocked=blocker=>({blocker,correction:'Archive and submit a corrected floor plan'})
  if(!valid(width)||!valid(height)||!Array.isArray(tiles)||!tiles.length||tiles.length>1024)
    return blocked('Expected floor dimensions 1–512 and 1–1024 tiles')
  const seen=new Set()
  for(const tile of tiles) {
    const {x,y}=tile??{}
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=width||y>=height)
      return blocked('Tile outside floor at index '+seen.size)
    const id=y*width+x
    if(seen.has(id)) return blocked('Duplicate tile at '+x+','+y)
    seen.add(id)
  }
  return {artifact:{width,height,count:seen.size,source:hash(input)},detail:seen.size+' unique tiles in bounds'}
}

function report(db,workspace) {
  const {orders}=db.prepare('SELECT count(*) AS orders FROM jobs WHERE workspace=?').get(workspace)
  const totals=budget(db,workspace)
  if(totals.pendingCount>1) return {blocker:'Unreconciled charges',correction:'Reconcile pending receipts before reporting'}
  const {currency,accepted,settledMicros}=totals
  return {artifact:{orders,currency,accepted,settledMicros},detail:orders+' orders at report time'}
}

function tests(job,a) {
  if(job.family==='restart') {
    const save={checkpoint:12,lives:0}
    const result=restart(save,a.policy)
    return [
      ['Reproduced checkpoint loss',a.before.checkpoint===0],
      ['Restored checkpoint',a.after.checkpoint===7],
      ['Save untouched',a.unchanged===true],
      ['Independent second run',restart(result,a.policy).checkpoint===12],
      ['Fresh lives unchanged',result.lives===3&&a.before.lives===3],
      ['New game unchanged',restart({checkpoint:0},a.policy).checkpoint===0]
    ]
  }
  if(job.family==='layout') return [
    ['In bounds and unique',hash(layout(job.layout).artifact)===hash(a)],
    ['Dimensions',a.count<=a.width*a.height]
  ]
  return [['Order count',a.orders>=a.accepted],['USD micros',Number.isSafeInteger(a.settledMicros)&&a.settledMicros>=0]]
}

export function toolsFor(db,workspace) {
  return {
    execute(job) {
      if(!['restart','layout','report'].includes(job.family)) return {blocker:'Tool unavailable',correction:'Choose an offered task'}
      if(job.skill&&job.family==='restart'&&!job.fixture) return {
        blocker:'Missing checkpoint save (preflight)',correction:'Select the bundled fixture'
      }
      const result=job.family==='restart'?repair(job):job.family==='layout'?layout(job.layout):report(db,workspace)
      if(result.blocker) return result
      const a=result.artifact
      if(job.family==="restart"&&process.env.DAFTAR_GIT_REPAIR==="1"){try{Object.assign(a,gitRepair())}catch{return {blocker:"Git repair failed",correction:"Check local Git and Node configuration"}}}
      const checks=tests(job,a).map(([name,pass])=>({name,pass}))
      if(checks.some(c=>!c.pass)) return {blocker:'Regression check failed',correction:'Archive and review evidence'}
      const manifest={family:job.family,jobId:job.id,revision:job.revision,version:1,checks}
      result.artifact={...a,manifest,digest:hash([a,manifest])}
      return result
    },
    verify(job) {
      if(!job.artifact) return false
      if(isText(job)) return verifyText(job)
      const {manifest,digest,...a}=job.artifact
      return digest===hash([a,manifest])&&manifest.jobId===job.id&&manifest.family===job.family&&
        tests(job,a).every(([,pass])=>pass)&&manifest.checks.every(check=>check.pass)
    }
  }
}
