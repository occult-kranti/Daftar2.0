import {directorRequest} from './client.js'
import {HistoryImport} from './HistoryImport.jsx'
import {Branch} from './Branch.jsx'
import {usageSummary} from './meter.mjs'
import React,{useRef,useState,useEffect} from 'react'
import {createPortal} from 'react-dom'
import {Building2,ClipboardList,FileText,Network,Plus,Send,MessageCircle,ArrowLeft,PanelsTopLeft,X,ChevronRight,Download,GitBranch,SquarePen,Check,RotateCcw,Timer,Map,Play,Radio,Users} from 'lucide-react'
import {Account} from './Account.jsx'
import {UserRound} from 'lucide-react'
import {Voice} from './Voice.jsx'
import {Campus} from './Campus.jsx'
import {CloudBoard} from './CloudBoard.jsx'
import {directory} from '../v2/directory.js'
import {download} from '../studio/records.js'
import './director.css'
export const hasDirector=!__PORTABLE__||!!document.querySelector('meta[name="daftar-worker"]')
const personnel=directory.map(([role,name],i)=>({role,name,id:name.toLowerCase(),i:i===5?6:i}))
const labels={archive:'Restored copy',openai:'OpenAI · GPT-5.4 mini',anthropic:'Claude · Haiku 4.5',mixed:'OpenAI Donna + Claude team',local:'Qwen · Office server',office:'Office commands',device:'Qwen · This browser',report:'Project report'}
const sections=[['Chat',MessageCircle],['Projects',Building2],['Assign',Network],['Runs',ClipboardList],['Boards',PanelsTopLeft]]
const onDuty=j=>['queued','running','delivering','waiting'].includes(j.state)
const clock=time=>new Date(time).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const activeKey='daftar.director.project'
function rememberedOffice(){try{return localStorage.getItem(activeKey)}catch{return null}}
const pick=(n)=>Array.from({length:n},(_,i)=><option key={i}>{i+1}</option>)
const employeeName=id=>personnel.find(p=>p.id===id)?.name||id
function phaseOf(job){
 const size=(typeof job.agents==='string'?JSON.parse(job.agents):job.spec.agents).length+1
 const rounds=job.rounds||job.spec.rounds,pass=Math.floor(Math.min(job.total-1,job.cursor)/size)
 return 'Phase '+(1+Math.floor(pass/rounds))+' · Round '+(1+pass%rounds)
}
export function Director({Face,headers,request,close,update,localPanel,canvasBridge}){
 const atlas=document.body.dataset.office==='atlas'
 const followed=useRef(),modal=useRef(),chatEnd=useRef(),lock=useRef(false),seq=useRef(0),advancing=useRef(false)
 const [home,setHome]=useState(null),[pid,select]=useState(rememberedOffice),[tab,show]=useState('Chat'),[error,warn]=useState(''),[busy,wait]=useState(false)
 const [board,openBoard]=useState(null),[walk,campus]=useState(false),[messages,log]=useState([]),[text,write]=useState(''),[reply,answer]=useState(''),[model,choose]=useState('office'),[listen,allow]=useState(false)
 const [form,edit]=useState(''),[preset,seed]=useState({}),[jobId,view]=useState(null),[job,detail]=useState(null)
 const [branch,changeBranch]=useState(''),[preview,showPreview]=useState(null),[shareGit,setShareGit]=useState(false)
 const [chatNotes,includeChatNotes]=useState(false),[meter,setMeter]=useState('')
 function resetSharing(){changeBranch('');showPreview(null);setShareGit(false);includeChatNotes(false);useNotes(false);setMeter('')}
 const [brief,draft]=useState(''),[provider,assign]=useState('report'),[team,pickTeam]=useState(['daisy','arthur']),[phases,phase]=useState(1),[rounds,round]=useState(1),[format,ext]=useState('md'),[notes,useNotes]=useState(false),[goals,plan]=useState([]),[target,repo]=useState(null),[publish,grant]=useState(false),[paid,consent]=useState(false)
 const catalog=home?.catalog||[],projects=home?.jobs||[],config=home?.config||{providers:[]},current=catalog.find(p=>p.projectId===pid)||catalog[0]
 const tabs=config.account?[...sections,['Account',UserRound]]:sections
 const companies=Object.values(catalog.reduce((group,c)=>{group[c.id]??={id:c.id,name:c.name,ceo:c.ceo,projects:0};group[c.id].projects++;return group},{}))
 const runs=projects.filter(j=>j.project===current?.projectId),active=projects.filter(onDuty),providers=config.providers
 const mix=providers.includes('openai')&&providers.includes('anthropic'),report=provider==='report',turns=report?1:phases*rounds*(team.length+1)
 const isPaid=!report&&provider!=='local'
 const opened=!!request&&!walk&&!board
 const api=(op,params)=>directorRequest(headers,op,params)
 async function act(fn){
   if(lock.current)return false
   lock.current=true;wait(true);warn('')
   try{await fn();return true}catch(e){warn(e.message);return false}finally{lock.current=false;wait(false)}
 }
 function switchTo(id){
   resetSharing();seq.current++;select(id);try{localStorage.setItem(activeKey,id)}catch{};detail(null);view(null);warn('');log([]);answer('');write('');edit('');draft('');plan([]);consent(false);grant(false);repo(null);allow(false)
 }
 async function refresh(){
  const n=++seq.current,h=await api('home',atlas?{canvas:true,projectId:pid}:{})
  if(n!==seq.current)return
  setHome(h)
  const current=h.catalog.find(p=>p.projectId===pid)||h.catalog[0]
  if(current&&pid!==current.projectId)select(current.projectId)
  const jobs=h.jobs.filter(onDuty)
  const scoped=h.jobs.filter(j=>j.project===current?.projectId)
  const active=scoped.filter(onDuty)
  update({runs:scoped,checkedAt:Date.now(),account:!!h.config.account,git:h.config.git,providers:h.config.providers,projectId:current?.projectId,catalog:h.catalog,label:current?.name,title:current?.title,ceo:current?.ceo,active:active.length,done:scoped.filter(j=>j.state==='done').length,lead:scoped.find(j=>['blocked','review'].includes(j.state))||active[0]})
  return h
 }
 if(canvasBridge)canvasBridge.current={refresh,switchTo}
 useEffect(()=>{let alive=true,reading=false
  const sync=()=>{
   if(!alive||reading)return
   reading=true
   refresh().catch(e=>{
     if(!alive)return
     warn(e.message)
     if(atlas)update(prev=>({...prev,disconnected:true}))
   }).finally(()=>{reading=false})
  }
  sync()
  const visible=()=>{if(!document.hidden)sync()}
  const id=setInterval(visible,active.length?(atlas?2800:5500):30000)
  document.addEventListener('visibilitychange',visible)
  return()=>{alive=false;clearInterval(id);document.removeEventListener('visibilitychange',visible)}
 },[pid,!!request,active.length>0])
 useEffect(()=>{
   allow(false);consent(false)
   choose(k=>k==='device'||providers.includes(k)?k:providers.includes('local')?'local':!config.account&&providers.includes('openai')?'openai':'office')
   assign(k=>providers.includes(k)||k==='mixed'&&mix?k:mix?'mixed':providers[0]||'report')
 },[providers.join()])
 useEffect(()=>{
  if(!request){resetSharing();repo(null);modal.current?.close();allow(false);consent(false);grant(false);campus(false);openBoard(null);return}
  if(request.switchProject){switchTo(request.switchProject);close();return}
  const agent=request.agent||(atlas&&request.person)
  const prompt=request.prefill??(atlas?request.brief:undefined)
  nav(request.tab||(atlas&&agent?'Assign':'Chat'))
  if(agent&&agent!=='donna'&&personnel.some(p=>p.id===agent))pickTeam([agent,agent==='arthur'?'daisy':'arthur'])
  if(atlas&&agent==='donna')pickTeam(['daisy','arthur'])
  if(atlas&&typeof prompt==='string')openAssign(prompt.slice(0,4000))
  else if(!atlas&&request.prefill)openAssign(request.prefill)
  if(request.gitBranch)changeBranch(request.gitBranch)
  if(request.jobId){
   if(atlas)nav('Runs')
   view(request.jobId)
  }
  modal.current?.showModal()
  if(request.campus){if(atlas)nav('Projects');else campus(true)}
  if(request.board)openBoard(request.board)
 },[request])
 useEffect(()=>{
   if(!request?.linkedRun||!home||followed.current===request)return
   followed.current=request
   const run=home.jobs.find(job=>job.id===request.linkedRun)
   if(run)openRun(run)
   else warn('Run unavailable for this account.')
 },[home,request])
 useEffect(()=>{
   let cancelled=false
   if(!opened||!current)return
   const args={projectId:current.projectId}
   if(tab==='Chat')api('messages',args).then(r=>{if(!cancelled)log(r.messages)}).catch(e=>warn(e.message))
   if(tab==='Runs'&&jobId)api('job',{...args,id:jobId}).then(r=>{if(!cancelled)detail(r)}).catch(e=>warn(e.message))
   return()=>{cancelled=true}
 },[opened,pid,tab,jobId,projects.find(j=>j.id===jobId)?.updated])
 useEffect(()=>{if(error)modal.current?.querySelector('[role=alert]')?.scrollIntoView({block:'nearest'})},[error])
 useEffect(()=>{chatEnd.current?.scrollIntoView({block:'nearest'})},[messages,busy,reply])
 useEffect(()=>{
  // The initial Chat fields may unmount after showModal when a deep link
  // opens a different tab. Keep keyboard focus inside that dialog.
  if(!opened||!current||!modal.current?.open)return
  const node=modal.current
  if(tab==='Chat'&&matchMedia('(pointer:fine)').matches)node.querySelector('.dd-input textarea')?.focus()
  else if(!node.contains(document.activeElement))
    node.querySelector('.dd-tabs button[aria-pressed=true], .dd-top button:last-child')?.focus({preventScroll:true})
 },[opened,current?.projectId,tab])
 useEffect(()=>{consent(false);grant(false)},[brief,provider,team,phases,rounds,goals,format,notes,pid,preview,shareGit,branch])
 // While a manager is present, a long-lived request also services the durable queue.
 useEffect(()=>{
  if(!__PORTABLE__||advancing.current||!home)return
  const row=active.find(j=>j.state==='queued')
  if(!row)return
  advancing.current=true
  api('advance',{id:row.id,projectId:row.project}).then(res=>{advancing.current=false;if(res.worked||res.blocked)refresh().catch(()=>{})}).catch(()=>{advancing.current=false})
 },[home])
 function nav(dest){allow(false);show(dest);view(null);detail(null);edit('');warn('');consent(false);grant(false)}
 function navigate(id,section='Chat'){switchTo(id);nav(section)}
 function companyForm(mode,data={}){nav('Projects');edit(mode);seed(data)}
 async function saveOrg(e){
   e.preventDefault();const params=Object.fromEntries(new FormData(e.currentTarget))
   await act(async()=>{const result=await api(form,{...params,...(form==='project'?{name:params.title}:{}),projectId:pid,company:current.id});await refresh();navigate(result.projectId)})
 }
 function openRun(row){
  if(row.project!==pid)switchTo(row.project)
  nav('Runs');view(row.id)
 }
 function devicePanel(){
   localPanel({brief:brief||text,agents:atlas&&report&&(request?.person||request?.agent)==='donna'?[]:team.length>=2?team:['daisy','arthur'],phases:report?1:phases,rounds:report?1:rounds,format:/^[a-z0-9]{1,12}$/.test(format)?format:'md',goals:report?[]:goals.slice(0,phases)})
 }
 function openAssign(value){draft(value);nav('Assign');if(providers.length&&report)assign(mix?'mixed':providers[0])}
 async function send(raw){
  const q=raw.trim()
  if(!q||busy)return false
  let m
  if(/^(?:visit campus|campus|show companies)[.!]?$/i.test(q)){if(atlas)nav('Projects');else campus(true);write('');return true}
  if((m=q.match(/^(?:new|create|add) (?:a )?project (.+?)[.!]?$/i))){companyForm('project',{title:m[1]});write('');return true}
  if((m=q.match(/^(?:new|create|add) (?:a )?company (.+?)(?: (?:led by|with CEO) (.+?))?[.!]?$/i))){companyForm('company',{name:m[1],ceo:m[2]});write('');return true}
  if((m=q.match(/^(?:visit|switch to|go to) (.+?)[.!]?$/i))){
    const p=catalog.find(c=>[c.title,c.name,c.ceo].some(v=>v.toLowerCase()===m[1].toLowerCase()))
    if(p){navigate(p.projectId);return true}
  }
  if((m=q.match(/^(?:open )?(daisy|arthur|henry|inez|nora|donna)(?:’s|'s)? (?:board|whiteboard)[.!]?$/i))){openBoard(m[1].toLowerCase());write('');return true}
  if((m=q.match(/^(?:delegate|assign|run (?:the )?(?:panel|swarm)|task)[: ,]+([\s\S]+)/i))){openAssign(m[1]);write('');return true}
  if(config.account&&/^(?:open |show )?account[.!]?$/i.test(q)){nav('Account');write('');return true}
  if(/^(?:open |show )?(?:boards|runs|projects|assign)[.!]?$/i.test(q)){nav(q.toLowerCase().includes('project')?'Projects':q.toLowerCase().includes('board')?'Boards':q.toLowerCase().includes('run')?'Runs':'Assign');write('');return true}
  const mode=/^(?:project status|status|portfolio|briefing)[.!]?$/i.test(q)?'office':model
  if(['anthropic','openai'].includes(mode)&&!listen){warn('Approve paid chat first, or choose Office commands.');return false}
  answer('')
  const ok=await act(async()=>{
    let value
    if(mode==='device'){
      const controller=new AbortController()
      const generate=await (await import('../studio/device.js')).prepareDevice(warn,controller.signal,__PORTABLE__)
      warn('')
      const result=await generate({system:'You are Donna, head of operations. Give short practical advice. Never claim to have taken an action.',user:current.name+' · '+current.title+'\n'+messages.slice(-3).map(m=>m.text).join('\n').slice(-1000)+'\n'+q,signal:AbortSignal.timeout(120000)})
      value=await api('chat',{projectId:pid,provider:'device',text:q,deviceReply:result})
    }else value=await api('chat',{projectId:pid,provider:mode,text:q,consent:listen,notes:chatNotes})
    setMeter(value.usage?usageSummary([{provider:mode,usage:value.usage}]):'');write('');answer(value.reply);log((await api('messages',{projectId:pid})).messages)
  })
  if(!ok)throw Error('Message failed')
  return true
 }
 async function launch(){
   await act(async()=>{
    const result=await api('queue',{id:crypto.randomUUID(),projectId:pid,brief,provider,agents:team,phases,rounds,format,goals,notes,consent:paid,publish:!!target,approveGit:publish,target,...(!report&&shareGit&&preview?{gitContext:true,branch:preview.branch,previewHead:preview.commits[0].sha,previewRepo:preview.repo}:{})})
    grant(false);repo(null);consent(false);resetSharing()
    await refresh()
    openRun({project:pid,id:result.id})
   })
 }
 async function control(op){
    if(!confirm(op==='cancel'?'Stop remaining work? A provider request already in progress may be billed.':'Resume delivery or retry the interrupted turn? A new provider call may incur another charge.'))return
    await act(async()=>{await api(op,{projectId:pid,id:job.id,confirm:true});await refresh()})
 }
 if(atlas&&!request)return null
 const label=busy?'Working…':''
 return createPortal(<>
 <dialog ref={modal} className="dd-room" onKeyDown={e=>{
   if(busy||e.target.closest('input,textarea,select'))return
   if(e.altKey&&tabs[+e.key-1]){e.preventDefault();nav(tabs[+e.key-1][0])}
   if(e.target.closest('.dd-tabs')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
     e.preventDefault()
     const i=(tabs.findIndex(([name])=>name===tab)+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)+tabs.length)%tabs.length
     nav(tabs[i][0])
     modal.current.querySelectorAll('.dd-tabs button')[i].focus()
   }
 }} aria-label="Donna headquarters" onCancel={e=>{e.preventDefault();close()}}>
  <div className="dd-top"><Face i={6} size={46}/><div><small>HEAD OF OPERATIONS</small><strong>Donna</strong></div>{!atlas&&<button className="dd-campus-btn" disabled={!current||busy} onClick={()=>campus(true)}><Map/> Campus</button>}<button onClick={close} aria-label={atlas?'Back to canvas':'Return to office'}><X/></button></div>
  <div className="dd-layout">
   <div className="dd-menu">
    {current&&<><label>Active project<select aria-label="Active project" disabled={busy} value={current.projectId} onChange={e=>navigate(e.target.value)}>{catalog.map(p=><option key={p.projectId} value={p.projectId}>{p.name} / {p.title}</option>)}</select></label><div className="dd-ceo">{current.name} · CEO {current.ceo}</div></>}
    <div className="dd-tabs" role="group" aria-label={atlas?'Project sections':'Office sections'}>{tabs.map(([t,Icon],i)=><button key={t} title={t+' · Alt+'+(i+1)} aria-pressed={tab===t} disabled={busy} onClick={()=>nav(t)}><Icon/>{t}{t==='Runs'&&active.length>0&&<b>{active.length}</b>}</button>)}</div>
    <div className="dd-footnote"><Timer/> 2 minutes per turn<br/>{__PORTABLE__?'Project queue · Cloud':'Project queue · Local'}<br/>{config.limit?config.used+' / '+config.limit+' paid calls today':'Paid calls disabled'}</div>
   </div>
   <div className={'dd-main '+(tab==='Chat'?'dd-chat':'')} data-tab={tab} key={tab+pid}>
    {error&&<p role="alert">{error}</p>}
    {!current?<p>{error?<button onClick={()=>act(refresh)}>Reconnect</button>:atlas?'Opening your project…':'Opening your office…'}</p>:<>
    {tab==='Account'&&config.account&&opened&&<Account account={config.account} used={config.used} current={current} api={api} act={act} busy={busy}
      refresh={refresh} onChange={()=>{resetSharing();repo(null);allow(false);grant(false);consent(false)}}
      onRestore={id=>navigate(id,'Boards')} onFree={()=>{choose('device');allow(false);nav('Chat')}}/>}
    {tab==='Import'&&opened&&<><button disabled={busy} onClick={()=>nav('Boards')}><ArrowLeft/>Boards</button><HistoryImport api={api} projectId={current.projectId} open={openBoard} act={act} busy={busy}/></>}
    {tab==='Chat'&&<>
      <div className="dd-between"><h2>Talk to Donna</h2><select aria-label="Chat provider" disabled={busy} value={model} onChange={e=>{choose(e.target.value);allow(false)}}>{['office',...providers,'device'].map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></div>
      {['anthropic','openai'].includes(model)&&<label className="dd-check"><input type="checkbox" checked={listen} onChange={e=>allow(e.target.checked)}/>Allow paid chat with {labels[model]} for text and voice, including recent project results and messages.</label>}
      {providers.includes(model)&&<label className="dd-check"><input type="checkbox" disabled={busy} checked={chatNotes} onChange={e=>{includeChatNotes(e.target.checked);allow(false)}}/>Include recent notes from Donna’s board</label>}
      <div className="dd-scroll">
       {!messages.length&&<div className="dd-welcome"><Face i={6} size={62}/><h3>{current.title}</h3><p>Ask for a project update, create a company or give the team a brief. You’ll review the assignment before it starts.</p></div>}
       {messages.map(m=><div key={m.id} className={'dd-msg '+m.role}><strong>{m.role==='donna'?'Donna':m.role==='device'?'Donna · Qwen':'You'}</strong>{m.text}{m.role==='manager'&&<button onClick={()=>openAssign(m.text)}>Use as brief <ChevronRight/></button>}</div>)}
       {busy&&<p role="status">{label}</p>}<div ref={chatEnd}/>
      </div>
      <div className="dd-short"><button disabled={busy} onClick={()=>send('Project status').catch(()=>{})}>Project status</button><button disabled={busy} onClick={()=>nav('Import')}>Import chats</button><button disabled={busy} onClick={()=>openAssign(text)}>Assign task <ChevronRight/></button></div>
      <form className="dd-input" onSubmit={e=>{e.preventDefault();send(text).catch(()=>{})}}><textarea autoComplete="off" aria-label="Message Donna" maxLength={3000} placeholder="Ask Donna or give a command…" value={text} onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(text).catch(()=>{})}}}/><button className="dd-go" aria-label="Send message" disabled={busy||!text.trim()}><Send/></button></form>
      <Voice key={model} onTranscript={send} reply={reply} enabled={opened&&(!['openai','anthropic'].includes(model)||listen)} busy={busy}/>
      <div className="dd-hint">{meter?meter+' · ':''}{model==='device'?'First use downloads 491 MB. Chat history saves to your project.':model==='office'?'Commands and reports work without a paid model. Choose Qwen for free AI chat.':'Messages are saved to this project.'}</div>
    </>}
    {tab==='Projects'&&<>
     <div className="dd-between"><h2>Companies & projects</h2><button className="dd-go" onClick={()=>companyForm('company')}><Plus/> Company</button></div>
     {form?<form key={form} className="dd-form" onSubmit={saveOrg}>
      <h3>{form==='company'?'Create a company':form==='project'?'New project at '+current.name:'Edit office'}</h3>
      {form!=='project'&&<><label>Company name<input required name="name" maxLength={64} defaultValue={preset.name}/></label><label>CEO<input required name="ceo" maxLength={64} defaultValue={preset.ceo}/></label></>}
      <label>Project name<input required name="title" maxLength={64} defaultValue={preset.title|| (form==='company'?'Operations':'')}/></label>
      <div className="dd-actions"><button className="dd-go" disabled={busy}>Save and enter</button><button type="button" onClick={()=>edit('')}>Cancel</button></div>
     </form>:<>
     <div className="dd-actions"><button onClick={()=>companyForm('project')}><Plus/>Project at {current.name}</button><button onClick={()=>companyForm('rename',current)}><SquarePen/>Edit office</button></div>
     {companies.map((c,i)=><div key={c.id} className="dd-co"><div className="dd-org"><Face i={i%5} size={44}/><div><h3>{c.name}</h3>CEO · {c.ceo}</div></div>
      {catalog.filter(p=>p.id===c.id).map(p=><button className="dd-record" onClick={()=>navigate(p.projectId)} key={p.projectId}>{p.projectId===pid&&<Check/>}<span>{p.title}</span>{projects.filter(j=>j.project===p.projectId&&onDuty(j)).length} active <ChevronRight/></button>)}
     </div>)}</>}
    </>}
    {tab==='Boards'&&<><div className="dd-between"><h2>Project whiteboards</h2><button onClick={()=>nav('Import')}>Import chats</button></div><p>Open a teammate’s board for {current.title}. Each completed run adds the latest handoff to each participant’s board.</p>
     <div className="dd-grid">{personnel.map(person=><button key={person.id} onClick={()=>openBoard(person.id)}><Face i={person.i} size={48}/><span>{person.name}<small>{person.role}</small></span><PanelsTopLeft/></button>)}</div></>}
    {tab==='Assign'&&<>
      <div className="dd-between"><h2>Assign to Donna</h2><span className="dd-pill">{turns} turn{turns!==1?'s':''}</span></div>
      <div className="dd-mode"><div><strong>Background work</strong><span>{current.title} · Saved to project boards</span></div>
      <button onClick={devicePanel} disabled={busy}>Open device panel <ChevronRight/></button></div>
      <label>Execution<select aria-label="Execution" value={provider} onChange={e=>{assign(e.target.value);consent(false);grant(false)}}>{[...(mix?['mixed']:[]),...providers,'report'].map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
      {report?<><p>Donna will compile a project status report from saved tasks and boards, then pin the report to her board. No AI credits used.</p>
      {(!providers.length||brief)&&<div className="dd-notice"><strong>On this device</strong><p>Qwen can write a custom file while this tab stays open. Your device panel uses separate boards. This brief is not included in the status report.</p><label>Device brief<textarea rows="3" value={brief} maxLength={4000} onChange={e=>draft(e.target.value)} placeholder="What should the panel deliver?"/></label></div>}</>:<>
       <label>Brief<textarea aria-label="Brief" rows="4" value={brief} maxLength={4000} onChange={e=>draft(e.target.value)} placeholder="Describe the file Donna should deliver"/></label>
       <div className="dd-grid">{personnel.slice(0,5).map(p=><button key={p.id} aria-pressed={team.includes(p.id)} onClick={()=>pickTeam(team.includes(p.id)?team.filter(k=>k!==p.id):[...team,p.id])}><Face i={p.i} size={36}/><span>{p.name}<small>{p.role}</small></span>{team.includes(p.id)?<Check/>:<Plus/>}</button>)}</div>
       <div className="dd-actions">{[[1,1,'Quick'],[3,5,'Design'],[12,5,'Full']].map(([p,r,label])=><button key={p} aria-pressed={phases===p&&rounds===r} onClick={()=>{phase(p);round(r)}}>{label} · {p} × {r}</button>)}</div>
       <div className="dd-settings"><label>Phases<select aria-label="Phases" value={phases} onChange={e=>phase(+e.target.value)}>{pick(12)}</select></label><label>Rounds<select aria-label="Rounds" value={rounds} onChange={e=>round(+e.target.value)}>{pick(5)}</select></label><label>Text format<input maxLength={12} value={format} onChange={e=>ext(e.target.value)}/></label></div>
       <details><summary>Phase goals</summary>{Array.from({length:phases},(_,i)=><label key={i}>Phase {i+1}<input value={goals[i]||''} maxLength={240} onChange={e=>{const g=[...goals];g[i]=e.target.value;plan(g)}}/></label>)}</details>
       <label className="dd-check"><input type="checkbox" checked={notes} onChange={e=>useNotes(e.target.checked)}/>Include recent board notes from Donna and selected teammates</label>
       {isPaid&&<label className="dd-check"><input type="checkbox" checked={paid} onChange={e=>consent(e.target.checked)}/>Approve {turns} paid calls to {labels[provider]} with the brief, recent project results, handoffs{notes?', board notes':''}{shareGit?' and Git references':''}. Up to 512 output tokens per call. Remaining today: {Math.max(0,config.limit-config.used)}.</label>}
      </>}
       {config.git&&<Branch api={api} projectId={pid} act={act} busy={busy} branch={branch} change={changeBranch} preview={preview} show={showPreview} report={report} accept={shareGit} setAccept={setShareGit} open={openBoard}/>}
      {config.git?<><button onClick={()=>act(async()=>{repo(target?null:await api('repo',{projectId:pid}));grant(false)})}><GitBranch/>{target?'Remove Git export':'Review Git destination'}</button>
      {target&&<label className="dd-check"><input type="checkbox" checked={publish} onChange={e=>grant(e.target.checked)}/>Publish the final file automatically to a new branch of {target.repo} ({target.private?'private':'PUBLIC'}) at {target.sha.slice(0,8)}. May trigger workflows.</label>}</>:<p className="dd-hint">{config.account?'Connect a private GitHub repository in Account to publish a branch.':'Automatic Git branches need a server-side repository token and destination.'}</p>}
      <p className="dd-hint">{__PORTABLE__?'Background work is saved to your project. The next queue check resumes pending turns.':'The local server must stay running.'} Each turn has a two-minute deadline. Work above today’s allowance resumes after midnight UTC.</p>
      <button className="dd-go" disabled={busy||!!target&&!publish||!report&&(team.length<2||!brief.trim()||!/^[a-z0-9]{1,12}$/.test(format)||isPaid&&!paid)} onClick={launch}><Play/>{report?'Queue report':'Queue assignment'}</button>
    </>}
    {tab==='Runs'&&(!jobId?<><h2>Project runs</h2><p>{current.title} · {runs.length} saved</p>{!runs.length&&<button className="dd-go" onClick={()=>nav('Assign')}>Assign work</button>}{runs.map(r=><button className="dd-record" key={r.id} onClick={()=>openRun(r)}><span>{r.brief}<small>{clock(r.created)} · {r.cursor}/{r.total} turns</small></span><b>{r.state}</b><ChevronRight/></button>)}
     {active.some(j=>j.project!==pid)&&<><h3>Elsewhere in the portfolio</h3>{active.filter(j=>j.project!==pid).map(r=><button className="dd-record" key={r.id} onClick={()=>openRun(r)}>{r.brief} · {r.state}</button>)}</>}</>:!job||job.id!==jobId?<p>Opening task…</p>:<>
      <button onClick={()=>nav('Runs')}><ArrowLeft/>All runs</button>
      <h2>{job.spec.brief}</h2>
      <div className="dd-between"><strong>{job.state} · {job.cursor}/{job.total} turns</strong><span>{phaseOf(job)}</span></div>
      <progress max={job.total} value={job.cursor}/>
      {usageSummary(job.handoffs)&&<p className="dd-hint">{usageSummary(job.handoffs)} · Saved turns only</p>}
      {job.spec.gitSnapshot&&<details><summary>Git references · {job.spec.gitSnapshot.branch}</summary>{job.spec.gitSnapshot.commits.map(c=><p key={c.sha}><code>{c.sha.slice(0,8)}</code> {c.message}</p>)}</details>}
      {job.issue&&<p role="alert">{job.issue}</p>}
      {['blocked','review'].includes(job.state)&&<button onClick={()=>control('resume')} disabled={busy}><RotateCcw/>{job.state==='review'?'Approve delivery':'Resume'}</button>}
      {['blocked','review','running','queued','waiting'].includes(job.state)&&<button disabled={busy} onClick={()=>control('cancel')}>Cancel remaining work</button>}
      {job.output&&<><pre>{job.output}</pre><div className="dd-actions"><button className="dd-go" onClick={()=>download([{path:'delivery.'+job.spec.format,content:job.output}])}><Download/> Download</button><button onClick={()=>openBoard('donna')}>Donna’s board</button></div></>}
      {job.receipt&&<a target="_blank" rel="noreferrer" href={JSON.parse(job.receipt).url}>Open GitHub branch ↗</a>}
      {job.spec.provider==='archive'?<p>Restored from a saved project snapshot. No live work or publishing permission was copied.</p>:<h3>Handoffs</h3>}{[...job.handoffs].reverse().map(h=><details key={h.step}><summary>{employeeName(h.employee)} · Phase {h.phase} / Round {h.round} · {labels[h.provider]} · {(h.duration/1000).toFixed(1)}s</summary><pre>{h.text}</pre></details>)}
    </>)}
    </>}
   </div>
  </div>
 </dialog>
 {board&&current&&<CloudBoard employee={board} projectId={current.projectId} request={api} onClose={()=>{openBoard(null);if(request?.board)close()}}/>}
 {!atlas&&walk&&current&&<Campus companies={companies} activeId={current.id} Face={Face} onVisit={id=>{const next=catalog.find(c=>c.id===id);if(next)switchTo(next.projectId);campus(false);close()}} onClose={()=>{campus(false);if(request?.campus)close()}}/>}
 </>,document.body)
}
