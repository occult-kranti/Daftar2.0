function validate(value) {
  if(!Number.isSafeInteger(value)||value<0||value>1e12) throw new Error('Invalid USD micros')
}

export function ledger(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS usage(
    workspace TEXT NOT NULL, request TEXT NOT NULL, job TEXT NOT NULL, reserved INTEGER, settled INTEGER,
    PRIMARY KEY(workspace,request));
    CREATE TABLE IF NOT EXISTS accepted(workspace TEXT, job TEXT, PRIMARY KEY(workspace,job));
    CREATE TABLE IF NOT EXISTS caps(workspace TEXT PRIMARY KEY, amount INTEGER NOT NULL);`)
}

export function budget(db,workspace) {
  const row=db.prepare(`SELECT coalesce(sum(reserved),0) reservedMicros,
    coalesce(sum(settled),0) settledMicros, count(*)-count(settled) pendingCount
    FROM usage WHERE workspace=?`).get(workspace)
  const limitMicros=db.prepare('SELECT amount FROM caps WHERE workspace=?').get(workspace)?.amount??0
  const accepted=db.prepare('SELECT count(*) n FROM accepted WHERE workspace=?').get(workspace).n
  const perAcceptedMicros=accepted&&!row.pendingCount?row.settledMicros/accepted:null
  return {...row,accepted,perAcceptedMicros,limitMicros,currency:'USD',remainingMicros:limitMicros-row.reservedMicros-row.settledMicros}
}



export function localUsage(job,request=null) {
  return {currency:'USD',quoteId:'local:'+job.id,providerRequestId:request,reservedMicros:0,
    settledMicros:request?0:null,reconciliation:request?'settled':'quoted',estimatedMicros:0}
}

function write(db,action) {
  if(db.isTransaction) return action()
  db.exec('BEGIN IMMEDIATE')
  try {
    action()
    db.exec('COMMIT')
  } catch(error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function reserve(db,workspace,job,request,micros) {
  validate(micros)
  write(db,()=>{
    const existing=db.prepare('SELECT job,reserved,settled FROM usage WHERE workspace=? AND request=?').get(workspace,request)
    if(existing) {
      if(existing.job===job&&existing.reserved===micros&&existing.settled===null) return
      throw new Error('Conflicting or closed reservation')
    }
    if(micros>budget(db,workspace).remainingMicros) throw new Error('Budget exceeded')
    db.prepare('INSERT INTO usage VALUES(?,?,?,?,null)').run(workspace,request,job,micros)
  })
}

export function settle(db,workspace,request,micros) {
  validate(micros)
  write(db,()=>{
    const row=db.prepare('SELECT settled FROM usage WHERE workspace=? AND request=?').get(workspace,request)
    if(!row) throw new Error('Unknown request')
    if(row.settled!==null&&row.settled!==micros) throw new Error('Conflicting receipt')
    db.prepare('UPDATE usage SET reserved=0, settled=? WHERE workspace=? AND request=?').run(micros,workspace,request)
  })
}
