import React,{useEffect,useState,useRef,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {PanelsTopLeft,ChartCandlestick,Building2,Users,FlaskConical,ShieldCheck,Activity,Search,Pause,Play,OctagonX,ChevronRight,ArrowUpRight,ArrowDownRight,Clock3,Layers,LoaderCircle,Radio,BriefcaseBusiness,RotateCcw,ArrowRight,Server,BrainCircuit,Newspaper,X,LogOut,UserRound,MapPin,Check,Command,RefreshCw,Database,ChevronDown,BookOpen,Wallet,Crown,Landmark,LockKeyhole} from 'lucide-react'
import '@fontsource-variable/manrope'
import '@fontsource/ibm-plex-mono/400.css'
import './style.css'
import {Candles,Spark,money,pct,clock} from './Charts'
import Solace from './Solace'
import Explore,{MiniTower} from './Explore'
const pages=[['Overview',PanelsTopLeft],['Accounts',Wallet],['Market',ChartCandlestick],['Tower',Building2],['People',Users],['Research',FlaskConical],['Risk',ShieldCheck],['Services',Activity]]
const urlToken=new URLSearchParams(location.hash.slice(1)).get('access')
if(urlToken)history.replaceState(null,'',location.pathname)
async function request(path,data){
 const r=await fetch('/api/'+path,data!==undefined?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
const delta=x=><span className={x>=0?'up':'down'}>{x>0?'+':''}{money(x,4)}</span>
function Title({children,right}){return <div className="row title"><h3>{children}</h3>{right}</div>}
function Empty({children}){return <p className="empty">{children}</p>}
function Badge({value}){return <span className={'badge '+String(value).replace(' ','-').toLowerCase()}>{value}</span>}
function KeyVal({name,value}){return <div className="row kv"><span>{name}</span><b>{value??'—'}</b></div>}
function Numbers({s}){
 const a=s.account,p=s.bars.at(-1)?.c||0,eq=a.cash+a.qty*p,open=a.qty*(p-a.basis)
 const curve=s.curve.map(v=>v.equity)
 return <div className="metrics">
  <article><span>Fake money equity</span><strong>{money(eq,4)}</strong><Spark values={curve} positive={eq>=s.initial}/><small>From {money(s.initial)}</small></article>
  <article><span>Net P/L</span><strong>{delta(eq-s.initial)}</strong><small>{pct(eq/s.initial-1)} since start</small></article>
  <article><span>Exposure</span><strong>{pct(a.qty*p/eq)}</strong><small>{money(a.cash)} available</small></article>
  <article><span>Gemini budget used</span><strong>{money(s.cost,4)}</strong><small>of $9.00 · $1 buffer</small></article>
 </div>
}
function Orders({s,pick,limit=8}){
 return <div className="panel orders"><Title right={<Badge value="Simulation"/>}>Order journal</Title>
 <div className="scroll"><table><thead><tr>{['Time','Side','Quantity','Fill','Fees','Net P/L','Status',''].map(n=><th key={n}>{n}</th>)}</tr></thead>
 <tbody>{s.orders.slice(0,limit).map(o=><tr key={o.client} onClick={()=>pick({order:o})}><td>{clock(o.ts)}</td><td className={o.side==='buy'?'up':'down'}>{o.side.toUpperCase()}</td><td>{o.quantity.toFixed(5)}</td><td>{o.price?money(o.price,3):'—'}</td><td>{money(o.cost,4)}</td><td>{o.side==='buy'||!o.price?'—':delta(o.pnl)}</td><td><Badge value={o.status}/></td><td><ChevronRight size={14}/></td></tr>)}</tbody></table></div>
 {!s.orders.length&&<Empty>No orders have been processed.</Empty>}</div>
}
function Pulse({s,pick,limit=6}){
 const ev=[...s.events,...s.research].sort((a,b)=>b.ts-a.ts)
 return <div className="panel pulse"><Title right={<Radio size={17} className="up"/>}>Activity feed</Title>
 {ev.slice(0,limit).map(e=><button key={e.service+e.id} onClick={()=>pick({event:e})}>
 <i className={'dot '+e.service}/><span><b>{e.service}</b> {e.kind}</span><time>{clock(e.ts)}</time></button>)}</div>
}
function Watch({s}){
 const quote=s.feed,stale=quote&&Date.now()/1000-quote.ts>5
 return <div className="panel"><Title>Watchlist</Title>
 <KeyVal name="KITT-SIM · synthetic" value={money(s.bars.at(-1)?.c,3)}/>
 <KeyVal name={(quote?.asset||'Alpaca')+' · '+(quote?stale?'stale':quote.source:'unavailable')} value={quote?money(quote.bid,3)+' / '+money(quote.ask,3):'—'}/>
 <KeyVal name="Paper connection" value={s.paper?.heartbeat&&s.ts-s.paper.heartbeat<12?'online':s.paper?'stale':'not configured'}/>
 {s.paper&&<><KeyVal name="Paper cash" value={money(s.paper.account?.cash)}/><KeyVal name="Broker review" value={s.paper.problem||'—'}/>{s.paper.orders.map(o=><KeyVal key={o.client} name={o.symbol+' '+o.side+' '+o.quantity} value={o.status}/>)}</>}
 </div>
}
function News({s}){
 return <div className="panel"><Title>News desk</Title>
 {s.news.length?s.news.slice(0,7).map(n=><a className="article" key={n.id} href={n.url} target="_blank" rel="noopener noreferrer"><small>{n.source} · {new Date(n.published*1000).toLocaleDateString()}</small>{n.title}</a>):<Empty>No permitted releases have been collected.</Empty>}</div>
}
function Accounts({s,pick,command}){
 const [view,setView]=useState('Fake money')
 const acc=s.accounts||{},fake=acc.fake||{},real=acc.real||{},paper=acc.paper||{}
 const a=s.account||{},price=s.bars.at(-1)?.c||0,eq=fake.equity??(a.cash+a.qty*price)
 const total=eq-(fake.initial??s.initial??0),stopped=s.mode==='stopped',running=s.mode==='running'
 const feed=fake.alpacaFeed||s.market||{},broker=paper.account||{},positions=paper.positions||[],paperOrders=paper.orders?.length?paper.orders:(paper.ledgerOrders||[]),ledger=paper.ledger||{}
 const paperReady=Boolean(paper.configured&&paper.connected&&paper.brokerLive&&broker.equity!=null)
 const paperEquity=Number(broker.equity??0),paperPnl=paperEquity-Number(broker.last_equity??paperEquity)
 const paperBadge=paperReady?'live':paper.configured?'starting':'simulation'
 const feedBadge=feed.feedLive?'live':feed.feedConfigured?'starting':'not configured'
 const qtyText=x=>x==null?'—':Number(x).toFixed(6)
 const orderQty=o=>o.qty??o.quantity
 const orderFill=o=>o.filled_avg_price??o.price
 const orderTime=o=>clock(o.submitted_at??o.ts)
 return <div className="stack">
  <div className="row wrap">
   <div className="tabs">{['Fake money','Real money'].map(n=><button key={n} className={view===n?'active':''} onClick={()=>setView(n)}>{n}</button>)}</div>
   <div className="ceoTag"><Crown size={15}/><span>{acc.operator?.name||s.operator?.name||'CEO'}</span><small>{acc.operator?.role||'CEO'} · local operator</small></div>
  </div>
  {view==='Fake money'&&<>
   <div className="columns">
    <div className="panel accountCard">
     <Title right={<div className="row"><Badge value={s.mode}/><Badge value={paperBadge}/></div>}>Fake money account</Title>
     {paperReady?<>
      <div className="balance">{money(paperEquity,2)}</div>
      <p className="sub">Alpaca Paper equity · cash {money(broker.cash,2)} · buying power {money(broker.buying_power,2)} · day P/L <span className={paperPnl>=0?'up':'down'}>{delta(paperPnl)}</span></p>
     </>:<>
      <div className="balance">{paper.configured?'—':money(eq,2)}</div>
      <p className="sub">{paper.configured?'Waiting for the Alpaca Paper account snapshot…':<>Simulation balance · starting capital {money(fake.initial??s.initial,2)} · net P/L <span className={total>=0?'up':'down'}>{delta(total)}</span></>}</p>
     </>}
     <div className="row wrap accountActions">
      {stopped?<button className="primary" onClick={()=>command('reset-stop')}><RotateCcw size={15}/>Reset stop</button>:
       running?<button onClick={()=>command('pause')}><Pause size={15}/>Pause trading</button>:
       <button className="primary" onClick={()=>command('start')}><Play size={15}/>Start trading</button>}
      <button className="danger" disabled={stopped} onClick={()=>command('stop')}><OctagonX size={15}/>Stop trading</button>
     </div>
     <p>Fake money only. Controls pause or resume both local simulation and Alpaca Paper order submission. Stop latches and never liquidates holdings; reset explicitly before restarting.</p>
     {paperReady?<>
      <KeyVal name="Alpaca Paper account" value={(broker.account_last4?'••••'+broker.account_last4+' · ':'')+(broker.status||'active')}/>
      <KeyVal name="Alpaca Paper cash" value={money(broker.cash,2)}/>
      <KeyVal name="Buying power" value={money(broker.buying_power,2)}/>
      <KeyVal name="Portfolio value" value={money(broker.portfolio_value,2)}/>
      <KeyVal name="KITT risk allocation" value={money(fake.initial??s.initial,2)}/>
      <KeyVal name="KITT risk ledger" value={<>{money(ledger.cash,2)} cash{ledger.realized!=null&&<> · realized {delta(ledger.realized)}</>}</>}/>
      <KeyVal name="Alpaca account blocks" value={broker.trading_blocked||broker.account_blocked?'Blocked':'Clear'}/>
     </>:<>
      <KeyVal name="Cash" value={money(fake.cash??a.cash)}/>
      <KeyVal name="Position" value={a.qty?a.qty.toFixed(6)+' units · '+money(a.qty*price):'None'}/>
      <KeyVal name="Realized P/L" value={delta(fake.realized??a.realized??0)}/>
      <KeyVal name="Starting capital" value={money(fake.initial??s.initial,2)}/>
      {paper.configured&&<KeyVal name="Paper gateway review" value={paper.problem||'connecting'}/>}
     </>}
     <KeyVal name="Market engine" value={paperReady?'Alpaca Paper + IEX real-time data':paper.configured?'Alpaca Paper (connecting)':'KITT-SIM synthetic'}/>
    </div>
    <div className="panel accountCard">
     <Title right={<Badge value={feedBadge}/>}>Alpaca market data</Title>
     <div className="marketSource"><Landmark size={22}/><div><b>{feed.feedLive?'Alpaca feed live':feed.feedConfigured?'Alpaca feed waiting for a quote':'Alpaca feed not configured'}</b><small>{feed.feedLive?((feed.quote?.asset||feed.symbol||'SPY')+' · '+feed.source):paper.configured?'Connecting to the Alpaca IEX real-time stream…':'The bot uses the local KITT-SIM synthetic tape until Alpaca Paper is connected.'}</small></div></div>
     {feed.feedLive&&feed.quote&&<><KeyVal name={feed.quote.asset+' bid / ask'} value={money(feed.quote.bid,3)+' / '+money(feed.quote.ask,3)}/><KeyVal name="Quote received" value={clock(feed.quote.received||feed.quote.ts)}/></>}
     <KeyVal name="Paper symbol" value={feed.quote?.asset||feed.symbol||'SPY'}/>
     <KeyVal name="Feed configured for this run" value={feed.feedConfigured?'Yes':'No'}/>
     {paper.configured?<>
      <KeyVal name="Alpaca Paper gateway" value={paper.connected?(paper.brokerLive?'online':'syncing'):'offline'}/>
      <KeyVal name="Paper account updated" value={paper.updatedAt?clock(paper.updatedAt):'—'}/>
      <KeyVal name="Market clock" value={paper.clock?(paper.clock.is_open?'Open':'Closed'):'—'}/>
      {paper.problem&&<KeyVal name="Paper gateway review" value={paper.problem}/>}
     </>:<KeyVal name="Alpaca Paper gateway" value="not configured"/>}
     {paper.configured?<p>Alpaca IEX real-time data and paper order simulation are active for the dedicated paper account. Keys stay in the local environment and never enter the browser.</p>:<p>To use real Alpaca market data and paper trading, run <b>CONNECT_ALPACA.bat</b> in the KITT folder, then restart KITT. Paper keys stay in the local .env and never enter the browser.</p>}
    </div>
   </div>
   {paper.configured&&<div className="columns">
    <div className="panel"><Title right={<Badge value={feedBadge}/>}>Alpaca Paper positions</Title>
     {positions.length?<div className="scroll"><table><thead><tr>{['Symbol','Side','Quantity','Avg entry','Current','Market value','Unrealized P/L'].map(x=><th key={x}>{x}</th>)}</tr></thead>
      <tbody>{positions.map((p,i)=><tr key={(p.symbol||'')+i}><td>{p.symbol||'—'}</td><td>{p.side||'long'}</td><td>{qtyText(p.qty)}</td><td>{money(p.avg_entry_price,3)}</td><td>{money(p.current_price,3)}</td><td>{money(p.market_value,2)}</td><td className={(p.unrealized_pl||0)>=0?'up':'down'}>{p.unrealized_pl==null?'—':delta(p.unrealized_pl)}</td></tr>)}</tbody></table></div>:<Empty>{paperReady?'No open positions in the Alpaca Paper account.':'Waiting for the Alpaca Paper account snapshot…'}</Empty>}
    </div>
    <div className="panel"><Title right={<Badge value={paper.connected?'live':'offline'}/>}>Alpaca Paper orders</Title>
     {paperOrders.length?<div className="scroll"><table><thead><tr>{['Time','Symbol','Side','Quantity','Type','Limit','Fill','Status'].map(x=><th key={x}>{x}</th>)}</tr></thead>
      <tbody>{paperOrders.slice(0,20).map((o,i)=><tr key={o.client_order_id||o.client||i}><td>{orderTime(o)}</td><td>{o.symbol||o.asset||'—'}</td><td className={o.side==='buy'?'up':'down'}>{String(o.side||'').toUpperCase()}</td><td>{qtyText(orderQty(o))}</td><td>{o.type||'—'}</td><td>{o.limit_price!=null?money(o.limit_price,3):'—'}</td><td>{orderFill(o)?money(orderFill(o),3):'—'}</td><td><Badge value={o.status||'unknown'}/></td></tr>)}</tbody></table></div>:<Empty>No Alpaca Paper orders yet.</Empty>}
    </div>
   </div>}
   {!paper.configured&&<div className="panel setupPanel">
    <Title>Connect Alpaca Paper (fake money)</Title>
    <div className="setupSteps">
     <div><span className="stepNum">1</span><p>Create a free Alpaca Paper Only account at alpaca.markets and generate paper API keys. Paper keys usually start with <code>PK</code>; never enter live keys.</p></div>
     <div><span className="stepNum">2</span><p>Double-click <b>CONNECT_ALPACA.bat</b> in this folder and paste the paper API key and secret. Input is hidden and saved only to the local git-ignored <code>.env</code>.</p></div>
     <div><span className="stepNum">3</span><p>Restart KITT. The fake-money account then uses Alpaca Paper on real-time IEX data and starts the dedicated paper gateway. Use your Alpaca dashboard to view or reset the paper balance.</p></div>
    </div>
    <p>Alpaca Paper simulates fills against real-time quotes using the paper endpoint only. It is not live trading, and KITT never connects to a live Alpaca account. KITT's cash-only risk allocation remains {money(fake.initial??s.initial,2)}.</p>
   </div>}
   <div className="split"><Orders s={s} pick={pick} limit={20}/><div className="stack">
    <div className="panel"><Title>How this fake account works</Title>
     <p>Fake money is for simulation and learning only. When Alpaca Paper is connected, KITT sends validated cash-only orders to Alpaca's paper endpoint, which simulates fills against real-time quotes. Paper-only accounts receive free IEX real-time market data.</p>
     <p>The deterministic KITT risk engine remains authoritative and sizes orders from the {money(fake.initial??s.initial,2)} risk allocation: cash only, no leverage, no shorts and no derivatives. The Alpaca Paper account keeps its own broker balance, positions and history, separate from the local KITT-SIM ledger.</p>
    </div>
    <Pulse s={s} pick={pick} limit={8}/>
   </div></div>
  </>}
  {view==='Real money'&&<div className="panel lockedAccount">
   <div className="lockedIcon"><LockKeyhole size={30}/></div>
   <h2>Real-money trading is locked</h2>
   <p>{real.reason||'Live-money trading is disabled. KITT never connects to a live Alpaca account or places real orders.'}</p>
   <div className="accountFacts">
    <KeyVal name="Live Alpaca account" value="Not connected"/>
    <KeyVal name="Live order placement" value="Disabled by safety policy"/>
    <KeyVal name="Broker endpoint" value="Paper endpoint only"/>
    <KeyVal name="Available alternative" value="Fake money simulation or Alpaca paper"/>
   </div>
   <button className="primary" onClick={()=>setView('Fake money')}><Wallet size={15}/>Open fake money account</button>
  </div>}
 </div>
}
function Risk({s,pick,command}){
 const a=s.account,e=s.curve.at(-1)?.equity||a.cash
 const [audit,setAudit]=useState([])
 const more=()=>request('audit?before='+(audit.at(-1)?.id||Number.MAX_SAFE_INTEGER)).then(r=>setAudit([...audit,...r]))
 useEffect(()=>{more()},[])
 return <div className="stack"><div className="columns"><div className="panel">
  <Title right={<Badge value={s.mode}/>}>Deterministic controls</Title>
  {[['Drawdown',Math.max(0,1-e/a.peak),.08],['Daily loss',Math.max(0,1-e/a.opening),.04],['Exposure',a.qty*s.bars.at(-1)?.c/e,.30]].map(([label,x,limit])=><div key={label} className="meter"><KeyVal name={label} value={pct(x)+' / '+pct(limit)}/><div><i style={{width:Math.min(100,x/limit*100)+'%'}}/></div></div>)}
  <KeyVal name="Max spread" value="0.30%"/><KeyVal name="Quote age limit" value="5 s"/><KeyVal name="Maximum order rate" value="6 per minute"/>
  <KeyVal name="Leverage · shorts · derivatives" value="Off"/>
  <p>Stop blocks new submissions and latches across restarts. It does not liquidate holdings. The optional broker service requests cancellation of its outstanding paper order.</p>
  {s.mode==='stopped'?<button onClick={()=>command('reset-stop')}>Reset to paused</button>:<button className="danger" onClick={()=>command('stop')}>Emergency stop</button>}
 </div><div className="stack"><div className="panel"><Title>Current proposal</Title>{s.pending?<Record rec={s.pending}/>:<Empty>No pending proposal. Completed decisions remain in the journal.</Empty>}<KeyVal name="Strategy" value="Dual mean · 6/24 v1"/><KeyVal name="Signal difference" value={pct(s.edge)}/><KeyVal name="Realized" value={delta(a.realized)}/><KeyVal name="Unrealized" value={delta(e-a.cash-a.qty*a.basis)}/></div><Watch s={s}/></div></div>
 <div className="panel"><Title right={<button onClick={()=>{request('audit').then(setAudit)}}>Refresh</button>}>Financial audit</Title>
 {audit.map(e=><button className="audit" key={e.id} onClick={()=>pick({event:{...e,data:JSON.parse(e.data)}})}><small>#{e.id} · {clock(e.ts)}</small><b>{e.service}</b><span>{e.kind}</span><small>{e.trace.slice(0,12)}</small></button>)}
 <button onClick={more}>Earlier events</button></div></div>
}
function Services({s,pick}){
 const h=s.health,ms=s.ts-s.heartbeat
 return <div className="columns">
 <div className="stack"><div className="panel"><Title>Service status</Title>
 <KeyVal name="Engine · last update" value={ms>5?'stale':ms.toFixed(2)+' s ago'}/>
 <KeyVal name="Research worker" value={s.ts-s.researchHeartbeat<90?'online':'offline'}/>
 <KeyVal name="Gemini" value={s.provider}/><KeyVal name="Alpaca" value={s.paper?(s.ts-s.paper.heartbeat<12?'online':'stale'):(s.market?.feedLive?'market data only':s.market?.feedConfigured?'feed starting':'not configured')}/>
 <KeyVal name="VPS synchronization" value="Check local manifests"/>
 <KeyVal name="Release" value={s.version}/></div>
 <div className="panel"><Title>Host resources</Title><KeyVal name="CPU" value={h.cpu+'%'} />
 <KeyVal name="Memory" value={(h.memory/2**30).toFixed(2)+' / '+(h.total/2**30).toFixed(1)+' GiB'}/>
 <KeyVal name="Disk used" value={h.disk+'%'}/><KeyVal name="Network received / sent" value={(h.received/1e9).toFixed(2)+' / '+(h.sent/1e9).toFixed(2)+' GB'}/><KeyVal name="Host uptime" value={(h.uptime/3600).toFixed(2)+' h'}/></div>
 <div className="panel"><Title>Model usage</Title>{s.charges.map(c=><Record key={c.model} rec={c}/>)}{!s.charges.length&&<Empty>No paid requests recorded.</Empty>}</div></div>
 <div className="stack"><Pulse s={s} pick={pick} limit={15}/><div className="panel"><Title>Alerts</Title>{[...s.research,...s.events].filter(e=>['error','rejected','expired'].includes(e.kind)).map(e=><Record key={e.trace} rec={e.data}/>)}<p>Recent window only. See Risk for the full financial log.</p></div></div></div>
}
function Lab({s,lab,academy,dir,notify}){
 const [tab,setTab]=useState('Experiments')
 const l=lab.local
 return <div className="stack">
 <div className="row wrap"><div className="tabs">{['Experiments','Academy','Forecasts','News'].map(n=><button key={n} className={n===tab?'active':''} onClick={()=>setTab(n)}>{n}</button>)}</div>
 <button onClick={()=>request('research',{}).then(()=>notify('Local experiment queued for review.')).catch(()=>notify('Request unavailable.'))}>Queue study</button></div>
 {tab==='Experiments'&&l&&<>
 <div className="columns"><div className="panel"><Title right={<Badge value="Shadow"/>}>Historical laboratory</Title>
 <p>European Central Bank · USD per EUR · {lab.first} to {lab.last}. {lab.sample} reference observations, transformed locally. These are research scenarios with assumed costs.</p>
 <KeyVal name="Validation begins" value={lab.validation_start}/><KeyVal name="Evaluation begins" value={lab.evaluation_start}/><KeyVal name="History" value={lab.reuse}/></div>
 <div className="panel"><Title>Next observation · logistic model</Title>
 <KeyVal name="Brier score · lower is better" value={l.evaluation.brier.toFixed(6)}/><KeyVal name="Training prevalence baseline" value={l.naive.brier.toFixed(6)}/>
 <KeyVal name="Directional accuracy" value={pct(l.evaluation.accuracy)}/><KeyVal name="Evaluation count" value={l.evaluation.n}/><p>Local fit only. No strategy has been promoted.</p></div></div>
 {s.shadow&&<div className="panel"><Title right={<Badge value="Shadow"/>}>Continuous learning · synthetic observations</Title>
 <p>Each next-bar prediction is scored before its outcome updates the model. The simulation strategy stays fixed.</p>
 <KeyVal name="Scored forecasts" value={s.shadow.scored}/><KeyVal name="Brier score" value={s.shadow.brier?.toFixed(6)}/><KeyVal name="Running prevalence baseline" value={s.shadow.baseline?.toFixed(6)}/><KeyVal name="Accuracy" value={pct(s.shadow.accuracy)}/><KeyVal name="Skipped observations" value={s.shadow.missed}/><KeyVal name={'P(up) at simulated bar '+(s.shadow.next?.target??'—')} value={pct(s.shadow.next?.p)}/></div>}
 <div className="panel"><Title>Rule comparison · $10 reference study</Title><div className="scroll"><table><thead><tr>{['Rule','Net','Drawdown','Sharpe','Fees & friction','Fills','Stress net'].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{Object.entries(lab.strategies).map(([key,{evaluation:e,stress}])=><tr key={key}><td>{key}</td><td>{delta(e.net)}</td><td>{pct(e.drawdown)}</td><td>{e.sharpe.toFixed(2)}</td><td>{money(e.costs,3)}</td><td>{e.fills}</td><td>{delta(stress.net)}</td></tr>)}</tbody></table></div></div></>}
 {tab==='Academy'&&<div className="panel"><Title right={<Badge value={(academy.passed??0)+' / 100 passed'}/>}>Capability controls</Title><p>Each task uses an authorized synthetic fixture, a denied request and a malformed payload. Historical rule evaluation is recorded separately.</p>
 {Object.entries(dir.capabilities).map(([n,name])=><KeyVal key={n} name={n.padStart(3,'0')+'   '+name} value={academy.profiles?.[n-1]?.passed?'Passed':'Unverified'}/>)}</div>}
 {tab==='News'&&<News s={s}/>}
 {tab==='Forecasts'&&<div className="panel"><Title right={<Badge value={s.provider}/>}>Advisory forecasts</Title>
 {s.forecasts.length?s.forecasts.map(f=><Record key={f.id} rec={{model:f.model,created:clock(f.ts),...JSON.parse(f.forecast),outcome:f.outcome}}/>):<Empty>No provider forecasts recorded. The local research scores are separate.</Empty>}
 {Object.entries(s.evaluations).map(([key,v])=><Record key={key} rec={{model:key,...v}}/>)}</div>}
 {!l&&tab==='Experiments'&&<Empty>Run the local historical study to populate this view.</Empty>}</div>
}
function Record({rec}){
 return <div className="record">{Object.entries(rec||{}).map(([k,v])=><KeyVal key={k} name={k.replaceAll('_',' ')} value={typeof v==='object'&&v!==null?JSON.stringify(v):typeof v==='number'&&!Number.isInteger(v)?(k==='ts'?clock(v):Number(v.toFixed(6))):String(v??'—')}/>)}</div>
}
function Roster({dir,inspect,go}){
 const [q,setQ]=useState(''),[filter,setFilter]=useState('Everyone'),[limit,setLimit]=useState(60)
 const list=dir.people.filter(([id,n,f,j,m,r])=>(filter==='Everyone'||(filter==='Executives'?r===1:r<=4))&&(id+' '+n+' '+f+' '+j+' '+m).toLowerCase().includes(q.toLowerCase()))
 return <div className="stack"><div className="row wrap"><input placeholder="Employee, ID, role, floor or manager" value={q} onChange={e=>setQ(e.target.value)}/>
 <div className="tabs">{['Everyone','Managers','Executives'].map(n=><button key={n} onClick={()=>setFilter(n)} className={filter===n?'active':''}>{n}</button>)}</div></div><p>{list.length.toLocaleString()} matching profiles · unique fictional staff</p>
 <div className="staffGrid">{list.slice(0,limit).map(([id,name,floor,role,mgr,rank])=><div key={id} className="person panel">
 <button className="who" onClick={()=>inspect(id)}><span className={rank<=4?'avatar gem':'avatar'}>{rank<=4?<BrainCircuit/>:name.split(' ').map(s=>s[0]).join('')}</span><span><b>{name}</b><small>{role}</small></span></button>
 <div className="row"><small>{id}</small><button onClick={()=>go(floor,id)}><MapPin size={14}/>{floor}</button></div></div>)}</div>
 {limit<list.length&&<button onClick={()=>setLimit(limit+60)}>Show more</button>}</div>
}
function Replay({order}){
 const [events,setEvents]=useState([]),[i,setI]=useState(0),[speed,setSpeed]=useState(1)
 useEffect(()=>{request('trace/'+order.client).then(setEvents)},[order.client])
 useEffect(()=>{if(i>=events.length-1||!speed)return;const id=setTimeout(()=>setI(i+1),1050/speed);return ()=>clearTimeout(id)},[i,speed,events])
 return <><Title right={<Badge value={order.status}/>}>Recorded trace</Title><p>Replay only · {order.client}</p>
 <div className="tabs"><button onClick={()=>setI(0)}><RotateCcw size={14}/></button>{[0,1,3].map(n=><button key={n} className={speed===n?'active':''} onClick={()=>setSpeed(n)}>{n?n+'×':'Step'}</button>)}<button onClick={()=>setI(Math.min(events.length-1,i+1))}>Next</button></div>
 {events.map((e,j)=><div key={e.id} className={'step '+(i===j?'current':'')}><div className="row"><b>{e.service} · {e.kind}</b><small>{clock(e.ts)}</small></div>{j===i&&<Record rec={e.data}/>}</div>)}<Record rec={order}/></>
}
function Profile({p,dir,s,go,inspect,lab,pick}){
 const [drill,setDrill]=useState(null)
 useEffect(()=>{let mounted=true;setDrill(null);request('team/'+p.id).then(r=>{if(mounted)setDrill(r)}).catch(()=>{});return ()=>{mounted=false}},[p.id])
 const supervisor=dir.people.find(d=>d[0]===p.manager),reports=dir.people.filter(d=>d[4]===p.id)
 const serviceEvents=[...s.events,...s.research].filter(e=>e.service===p.service)
 return <><div className="eyebrow">{p.id} · {p.category}</div><h2>{p.name}</h2>{p.id==='K-0200'&&<button onClick={()=>pick({assistant:true})}>Ask Solace</button>}<p>{p.role}<br/>{p.department} · Floor {p.floor}</p>
 <button className="primary" onClick={()=>go(p.floor,p.id)}><MapPin size={16}/> Find workstation</button>
 <KeyVal name="Station" value={p.station}/><KeyVal name="Shift · Dubai" value={['00–08','08–16','16–24'][p.shift]}/>
 <KeyVal name="Routine" value={p.currentMotion||p.breakChoice+' break preference'}/><KeyVal name="Style" value={p.voice}/><KeyVal name="Manager" value={supervisor?<button onClick={()=>inspect(p.manager)}>{supervisor[1]}</button>:'Executive lead'}/>
 {reports.length>0&&<details><summary>{reports.length} reports</summary>{reports.map(d=><button key={d[0]} onClick={()=>inspect(d[0])}>{d[1]}</button>)}</details>}
 {drill?.capability&&<><h3>Academy · synthetic role drill</h3>
 <KeyVal name={dir.capabilities[drill.capability]} value={drill.passed?'Passed':'Failed'}/>
 {drill.reports&&<KeyVal name="Team checks passed" value={drill.reports.passed+' / '+drill.reports.tested}/>}
 <small>Test trace · {drill.trace}</small></>}
 <h3>Assigned capabilities</h3>{p.capabilities.map(n=><p key={n}>{n} · {dir.capabilities[n]}</p>)}
 <h3>{p.service} service events</h3><p>Shared service observations. No individual contribution is claimed.</p>
 {serviceEvents.slice(0,3).map(e=><KeyVal key={e.id} name={clock(e.ts)} value={e.kind}/>)}
 {!serviceEvents.length&&<Empty>No recent events for this service.</Empty>}
 {p.name==='Gemini Solace'&&<Record rec={{equity:money(s.curve.at(-1)?.equity),mode:s.mode,cost:money(s.cost),latest:s.orders[0]?.status,study:lab.last,provider:s.provider}}/>}</>
}

function App(){
 const [sync,setSync]=useState({})
 const [s,setS]=useState(null),state=useRef(),[dir,setDir]=useState(null),[lab,setLab]=useState({}),[academy,setAcademy]=useState({})
 const [active,page]=useState('Overview'),[modal,pick]=useState(null),[online,setOnline]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('')
 const [place,setPlace]=useState({id:null,focus:null}),timer=useRef(),[q,setQ]=useState(''),[results,setResults]=useState([])
 const notify=t=>{setNote(t);clearTimeout(timer.current);timer.current=setTimeout(()=>setNote(''),4500)}
 const update=v=>{state.current=v;setS(v)}
 const refresh=async()=>{setLab(await request('report/lab'));setAcademy(await request('report/academy'))}
 useEffect(()=>{
  let socket,retry,done=false,stamp=0
  function watch(){
   if(done)return
   socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/live')
   socket.onmessage=e=>{stamp=performance.now();setOnline(true);update(JSON.parse(e.data))}
   socket.onclose=()=>{setOnline(false);if(!done)retry=setTimeout(async()=>{try{update(await request('state'));watch()}catch(e){if(e.message==='401')setError('Session ended');else watch()}},3400)}
  }
  async function boot(){
   if(urlToken)await request('session',{key:urlToken})
   update(await request('state'))
   setDir(await (await fetch('/directory/index.json')).json())
   watch();setSync(await request('sync-status'));await refresh()
  }
  boot().catch(e=>setError(e.message==='401'||e.message==='403'?'Private workspace':'Unable to open local data'))
  const check=setInterval(()=>{if(performance.now()-stamp>8500)setOnline(false)},2000)
  const key=e=>{if(e.key==='Escape')pick(null);if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();pick({search:true})}}
  window.addEventListener('keydown',key)
  return ()=>{done=true;clearInterval(check);clearTimeout(retry);socket?.close();window.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{
  if(!q.trim()){setResults([]);return}
  let cancelled=false
  const t=setTimeout(()=>request('search?q='+encodeURIComponent(q)).then(r=>{if(!cancelled)setResults(r)}).catch(()=>setResults([])),250)
  return ()=>{clearTimeout(t);cancelled=true}
 },[q])
 const go=(id,focus=null)=>{setPlace({id:id?String(id):null,focus});pick(null);page('Tower')}
 async function inspect(id){
  try{const row=dir.people.find(x=>x[0]===id),data=await (await fetch('/directory/'+row[2]+'.json')).json()
   pick({person:data.people.find(p=>p.id===id)})}catch{notify('Profile could not be opened.')}
 }
 async function command(c){
  try{const a=await request('control/'+c,{});notify(a.mode==='running'?'Trading started':a.mode==='stopped'?'Trading stopped':a.mode==='paused'?'Trading paused':'Engine '+a.mode);update({...state.current,mode:a.mode})}
  catch{notify('Control failed. Check service status.')}
 }
 if(error||!s||!dir)return <div className="locked"><div className="brand"><i/>KITT</div><h2>{error||'Connecting…'}</h2>{error&&<p>Open START_KITT.bat on the host for a new one-time link.</p>}</div>
 const a=s.mode==='running',stopped=s.mode==='stopped',live=online&&s.ts-s.heartbeat<6
 const common={s,pick},events=[...s.events,...s.research],matches=row=>q&&row.join(' ').toLowerCase().includes(q.toLowerCase())
 return <>
 <header><div className="bar row"><div className="brand"><i/>KITT</div>
 <nav>{pages.map(([n,I])=><button key={n} className={n===active?'active':''} onClick={()=>{page(n);if(n==='Research')refresh()}}><I size={16}/>{n}</button>)}</nav>
 <div className="row tools"><button className="solace" aria-label="Ask Solace" onClick={()=>pick({assistant:true})}><BrainCircuit size={17}/><span>Solace</span></button><button aria-label="Search" title="Search (Ctrl K)" onClick={()=>pick({search:true})}><Search size={17}/></button><button title="Sign out" aria-label="Sign out" onClick={()=>request('logout',{}).then(()=>location.reload())}><LogOut size={16}/></button></div></div></header>
 <main className={active==='Tower'?'towerPage':''}>
 <div className="row status"><div className="row"><h1>{active==='Overview'?'Trading overview':active==='Accounts'?'CEO accounts':active}</h1>
 <Badge value={live?s.mode:'stale'}/><span className="sim">Fake money{s.paper?' + Alpaca paper':''}</span><span className="roleTag"><Crown size={12}/>{s.operator?.name||s.accounts?.operator?.name||'CEO'}</span></div>
 <div className="row buttons"><time><Clock3 size={14}/>{clock(s.ts)} local</time>
 {stopped?<button onClick={()=>page('Risk')}>View stop</button>:<button disabled={!live&&!a} onClick={()=>command(a?'pause':'resume')}>{a?<Pause size={14}/>:<Play size={14}/>}{a?'Pause':'Resume'}</button>}
 <button className="danger" disabled={stopped} onClick={()=>command('stop')}><OctagonX size={15}/>Stop</button></div></div>
 {active==='Overview'&&<div className="stack"><Numbers s={s}/>
 <div className="split"><div className="panel"><Candles s={s}/></div><MiniTower state={state} enter={go}/></div>
 <div className="split"><Orders {...common} limit={5}/><Pulse {...common}/></div></div>}
 {active==='Accounts'&&<Accounts {...common} command={command}/>}
 {active==='Market'&&<div className="stack"><div className="split"><div className="panel"><Candles s={s} large/></div><div className="stack"><Watch s={s}/><News s={s}/></div></div><Orders {...common} limit={50}/></div>}
 {active==='Tower'&&<Explore state={state} dir={dir} location={place} setLocation={setPlace} pick={pick} page={page}/>}
 {active==='People'&&<Roster dir={dir} inspect={inspect} go={go}/>}
 {active==='Research'&&<Lab s={s} lab={lab} academy={academy} dir={dir} notify={notify}/>}
 {active==='Risk'&&<Risk {...common} command={command}/>}
 {active==='Services'&&<Services {...common}/>}
 </main>
 {modal&&<div className="overlay" onPointerDown={e=>{if(e.target===e.currentTarget)pick(null)}}><section className="dialog panel" role="dialog" aria-modal="true">
 <div className="row"><div className="eyebrow">KITT &nbsp; / &nbsp; {Object.keys(modal)[0]}</div><button aria-label="Close" onClick={()=>pick(null)}><X size={18}/></button></div>
 {modal.assistant&&<Solace {...{s,lab,go,sync}} page={n=>{pick(null);page(n)}}/>}
 {modal.person&&<Profile p={modal.person} {...{dir,s,go,inspect,lab,pick}}/>}
 {modal.order&&<Replay order={modal.order}/>}
 {modal.event&&<><h2>{modal.event.service} · {modal.event.kind}</h2><p>{clock(modal.event.ts)} · {modal.event.trace}</p><Record rec={modal.event.data}/></>}
 {(modal.monitor||modal.network)&&<><h2>{modal.monitor?.name||String(modal.network||'Workstation')}</h2><Candles s={s}/><KeyVal name="Engine" value={s.mode}/><KeyVal name="Provider" value={s.provider}/>{events.filter(e=>e.service===modal.network||e.service===modal.monitor?.service).slice(0,4).map(e=><Record key={e.trace+e.id} rec={e.data}/>)}<button onClick={()=>{pick(null);page('Services')}}>Inspect services</button></>}
 {modal.search&&<><input autoFocus placeholder="Staff, department, order or knowledge" value={q} onChange={e=>setQ(e.target.value)}/>
 <div className="rail">{dir.rooms.filter(r=>matches([r.id,r.name])).slice(0,6).map(r=><button key={r.id} onClick={()=>go(r.id)}>{r.id} · {r.name}</button>)}
 {dir.people.filter(matches).slice(0,8).map(([id,n])=><button key={id} onClick={()=>inspect(id)}>{id} · {n}</button>)}
 {results.map((r,i)=>r.client?<button key={i} onClick={()=>pick({order:r})}>{r.client}</button>:<Record key={i} rec={r}/>)}</div></>}
 </section></div>}
 {note&&<div role="status" className="toast">{note}</div>}</>
}
createRoot(document.getElementById('root')).render(<App/>)
