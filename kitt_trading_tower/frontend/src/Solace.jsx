import React,{useEffect,useRef,useState} from 'react'
import {BrainCircuit,ArrowUpRight,Send,MapPin} from 'lucide-react'
import {clock,pct,money} from './Charts'
const topics=['Portfolio','Trades','Proposals','News','Research','Budget','Services','Departments','Sync','Issues']
const patterns=[/portfolio|cash|balance|position|equity|p.?l|profit|exposure/i,/trade|order|fill|broker|journal/i,/proposal|suggest|pending|signal/i,/news|headline|event/i,/research|model|strategy|study|lab|train/i,/budget|gemini|spend|cost|token/i,/server|service|memory|cpu|uptime/i,/staff|department|activity|employee|management|worker/i,/sync|codex|mirror/i,/issue|warning|risk|error|problem|alert|reject/i]
function answer(q,s,lab,sync){
 let n=topics.findIndex(x=>x.toLowerCase()===q.toLowerCase())
 if(n===-1)n=[2,5,9,8,7,3,4,0,1,6].find(j=>patterns[j].test(q))??-1
 const a=s.account,mid=s.bars.at(-1)?.c||0,eq=a.cash+a.qty*mid,total=eq-s.initial,log=[...s.events,...s.research].sort((a,b)=>b.ts-a.ts)
 const issue=log.filter(e=>['error','expired','rejected','uncertain'].includes(e.kind)),age=Date.now()/1000-s.heartbeat
 const out=(message,destination)=>({message,destination,ts:s.ts})
 switch(n){
  case 0:return out('Simulated equity is '+money(eq,4)+' with '+money(a.cash)+' in cash. Net change is '+money(total,4)+' since the '+money(s.initial)+' start. Current exposure is '+pct(a.qty*mid/eq)+'.','Overview')
  case 1:return out('Local simulation\n'+(s.orders.slice(0,4).map(o=>clock(o.ts)+'  '+o.side+'  '+o.quantity.toFixed(5)+'  '+o.status+(o.price?' at '+money(o.price,3):'')).join('\n')||'No orders yet.')+'\nAlpaca paper\n'+(s.paper?s.paper.orders.slice(0,3).map(o=>o.symbol+' '+o.side+' '+o.status).join('\n')||'No orders recorded.':'No broker record on this host.'),'Market')
  case 2:return out(s.pending?'The engine proposed a '+s.pending.side+' for '+s.pending.qty+' units. Risk checks remain authoritative.':'No pending simulation proposal in this snapshot. Last signal difference was '+pct(s.edge)+'.','Risk')
  case 3:return out(s.news.length?s.news.slice(0,4).map(v=>new Date(v.published*1000).toLocaleDateString()+' · '+v.title).join('\n'):'No releases have been collected. The optional feed is independent of the simulation.','Research')
  case 4:return out((lab.local?'ECB study through '+lab.last+'. The local classifier scored '+lab.local.evaluation.brier.toFixed(6)+' against a baseline of '+lab.local.naive.brier.toFixed(6)+' on Brier loss. Lower is better.':'No historical fit available.')+(s.shadow?'\nThe online learner has scored '+s.shadow.scored+' synthetic observations.':'')+' No strategy change has been approved.','Research')
  case 5:return out('Estimated plus reserved usage is '+money(s.cost,5)+' out of $9.00. The separate $1.00 buffer stays unused. Provider status is '+s.provider+'. This briefing uses no model requests.','Services')
  case 6:return out('Engine '+s.mode+' · heartbeat '+Math.max(0,age).toFixed(1)+' s ago. The connected host reports '+s.health.cpu+'% CPU and '+(s.health.memory/2**30).toFixed(1)+' GiB in use. Research heartbeat '+(s.ts-s.researchHeartbeat<90?'current.':'stale or absent.'),'Services')
  case 7:return out([...new Set(log.map(e=>e.service))].slice(0,8).map(v=>{const e=log.find(x=>x.service===v);return clock(e.ts)+'  '+v+' · '+e.kind}).join('\n')||'No recent department activity.','People')
  case 8:return out((sync.status||'No sync report available.')+(sync.time?' · '+new Date(sync.time*1000).toLocaleString()+' · '+sync.pending+' items for review.':'')+' This does not confirm a live connection.','Services')
  case 9:return out([age>6?'Engine heartbeat stale.':'',s.mode!=='running'?'Engine '+s.mode+'.':'',s.paper?.problem||'',...issue.slice(0,5).map(e=>clock(e.ts)+' '+e.service+' · '+e.kind+' '+(e.data?.reason||e.data?.category||''))].filter(Boolean).join('\n')||'No recent errors, expirations or rejected proposals in the dashboard window. Review the financial audit for older entries.','Risk')
  default:return out('I can read the ten local reports below. Try “What is my cash balance?” or “Show recent issues.” I cannot place orders or modify settings.')
 }
}
export default function Solace({s,lab,go,page,sync}){
 const [q,setQ]=useState(''),[log,setLog]=useState(()=>[{question:'Portfolio',...answer('Portfolio',s,lab,sync)}]),bottom=useRef()
 useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest'})},[log])
 function send(v){
  const question=v.trim().slice(0,220)
  if(!question)return
  setLog(old=>[...old.slice(-15),{question,...answer(question,s,lab,sync)}]);setQ('')
 }
 return <div className="assistant">
 <div className="row"><div className="avatar gem"><BrainCircuit/></div><div style={{flex:1}}><h2>Gemini Solace</h2><small>Executive assistant · local reports · no paid calls</small></div>
 <button onClick={()=>go('152','K-0200')}><MapPin size={14}/> Suite</button></div>
 <div className="chat">{log.map((d,i)=><div key={i}><div className="question">{d.question}</div><div className="answer">{d.message}<div className="row"><small>As of {clock(d.ts)}</small>{d.destination&&<button onClick={()=>page(d.destination)}>{d.destination} <ArrowUpRight size={13}/></button>}</div></div></div>)}<div ref={bottom}/></div>
 <div className="topics">{topics.map(n=><button key={n} onClick={()=>send(n)}>{n}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();send(q)}} className="row"><input aria-label="Ask Solace" maxLength={220} placeholder="Ask about this workspace" value={q} onChange={e=>setQ(e.target.value)}/><button type="submit" className="primary" aria-label="Send"><Send size={17}/></button></form>
 </div>
}
