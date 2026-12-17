import React,{lazy,Suspense,useState,useRef,useEffect} from 'react'
import {ArrowUpDown,Search,ChevronsUp,MoveUpRight,LocateFixed,SlidersHorizontal,Map,Users,Building2,ChevronLeft,ChevronRight,Volume2,VolumeX,ArrowUp,ArrowDown,ArrowLeft,ArrowRight,Maximize2,X,Scan,Layers} from 'lucide-react'
import {views} from './city/views'
import {localSolar,hourString} from './city/sun'
import './city/city.css'
const sun=localSolar()
const lightOptions=[[sun.noon,'Noon'],[sun.rise+.06,'Sunrise'],[sun.set-.59,'Golden hour'],[sun.set-.055,'Sunset'],[sun.set+.44,'Blue hour'],[0,'Midnight'],['Dubai','Dubai clock'],['Cycle','Day cycle']]
function Credit(){return <a className="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>}
const World=lazy(()=>import('./World'))
let audio;
function bell(enabled,freq=650){
 if(!enabled)return
 audio??=new AudioContext();audio.resume()
 const o=audio.createOscillator(),gain=audio.createGain()
 o.type='sine';o.frequency.value=freq;gain.gain.setValueAtTime(.047,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.8)
 o.connect(gain);gain.connect(audio.destination);o.start();o.stop(audio.currentTime+.9)
}
export function MiniTower({state,enter}){
 const options={hour:sun.set-.59,rotate:false,weather:'Clear',quality:2}
 return <div className="mini panel">
 <Suspense fallback={null}><World state={state} options={options} compact onPick={d=>enter(d.floor)}/></Suspense>
 <Credit/><div className="miniTop"><span><Building2 size={16}/>Headquarters</span><button aria-label="Explore tower" onClick={()=>enter(null)}><Maximize2 size={16}/></button></div>
 <div className="miniBottom"><div><div className="eyebrow">Dubai · 828 m</div><h2>KITT Tower</h2></div><button className="primary" onClick={()=>enter(null)}>Explore <MoveUpRight size={15}/></button></div></div>
}
const qualities=['Low power','Mobile','Balanced','High','Ultra']
function Dpad({actions}){
 const button=(key,icon)=><button aria-label={key} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);actions.current?.keys.add(key)}} onLostPointerCapture={()=>actions.current?.keys.delete(key)}>{icon}</button>
 return <div className="pad">{button('KeyW',<ArrowUp/>)}<div>{button('KeyA',<ArrowLeft/>)}{button('KeyS',<ArrowDown/>)}{button('KeyD',<ArrowRight/>)}</div></div>
}
const shortcuts=[['Exterior',null],['Reception','1'],['Trading','112'],['Executive','152'],['Reactor','B1-D'],['AI cores','B1-F'],['City grid','B1-E']]
export default function Explore({state,dir,location,setLocation,pick,page}){
 const [room,setRoom]=useState(null),[ride,setRide]=useState(null),[query,setQuery]=useState(''),[drawer,setDrawer]=useState(''),[stats,setStats]=useState({}),[instant,setInstant]=useState(true),[error,setError]=useState(''),[options,setOptions]=useState({view:'Burj Khalifa',hour:sun.set-.59,rotate:false,life:true,weather:'Clear',quality:innerWidth<700?1:2,audio:false,only:false})
 const walk=(views[options.view]||options.view)?.[3]==='walk'
 const viewName=typeof options.view==='string'?options.view:'Custom location'
 function jump(name){setOptions(o=>({...o,view:name,rotate:false}));setDrawer('')}
 const {id,focus}=location
 const [cityQuery,setCityQuery]=useState(''),[places,setPlaces]=useState([]),[cinema,setCinema]=useState(false),[tour,setTour]=useState(false)
 useEffect(()=>{
  if(!id&&drawer==='Map'&&!places.length)fetch('/dubai/places.json').then(r=>r.json()).then(setPlaces).catch(()=>setCityQuery(''))
 },[id,drawer])
 useEffect(()=>{
  const exit=e=>{if(e.key==='Escape'){setCinema(false);setTour(false);change('rotate',false)}}
  document.addEventListener('keydown',exit)
  return ()=>document.removeEventListener('keydown',exit)
 },[])
 useEffect(()=>{
  if(!tour)return
  const trail=['Burj Khalifa','Downtown','Fountain walk','Boulevard','Museum of the Future','Dubai Frame','Dubai Creek','Burj Al Arab','Palm Jumeirah','Atlantis','Dubai Marina','Cayan Tower','Ain Dubai','From the spire']
  let i=0
  function go(){const view=trail[i++%trail.length];setOptions(o=>({...o,view,rotate:views[view][3]!=='walk'}))}
  go()
  const t=setInterval(go,10300)
  return ()=>clearInterval(t)
 },[tour])
 const actions=useRef(),cache=useRef(new globalThis.Map()),generation=useRef(0)
 const info=dir.rooms.find(r=>r.id===id)
 function change(k,v){setOptions(o=>({...o,[k]:v}))}
 async function load(key){
  if(cache.current.has(key))return cache.current.get(key)
  const promise=fetch('/directory/'+key+'.json').then(r=>{if(!r.ok)throw Error('Floor package unavailable');return r.json()})
  cache.current.set(key,promise)
  try{return await promise}catch(e){cache.current.delete(key);throw e}
 }
 useEffect(()=>{
  const g=++generation.current;setError('')
  if(!id){setRoom(null);setStats({});cache.current.clear();return}
  load(id).then(r=>{
   if(g!==generation.current)return
   setRoom(r);setStats({})
   const next=options.only||options.quality<2?null:r.edges[0]
   for(const k of cache.current.keys())if(k!==id&&k!==next)cache.current.delete(k)
   if(next)load(next).catch(()=>{})
  }).catch(e=>setError(e.message))
 },[id,options.only,options.quality])
 useEffect(()=>{
  if(!ride)return
  const handle=setTimeout(()=>{bell(options.audio);setLocation({id:ride.to,focus:null});setRide(null)},3900)
  return ()=>clearTimeout(handle)
 },[ride])
 function travel(to,fast=instant){
  if(ride)return
  setCinema(false);setTour(false)
  setDrawer('');setQuery('')
  if(!fast&&to&&to!==id){
   for(const key of cache.current.keys())if(key!==id)cache.current.delete(key)
   load(to).catch(()=>setError('Floor package unavailable'))
   setRide({from:id||'1',to,started:performance.now()});bell(options.audio,370);return
  }
  setLocation({id:to,focus:null})
 }
 function onPick(d){
  bell(options.audio,490)
  if(d.lift){setInstant(false);setDrawer('Directory')}
  else if(d.floor)travel(d.floor)
  else if(d.screen)pick({monitor:d.screen})
  else pick(d)
 }
 const filtered=dir.rooms.filter(r=>(r.id+' '+r.name+' '+r.division).toLowerCase().includes(query.toLowerCase()))
 const matching=room?.people?.find(p=>p.id===focus)
 const mapShape=room?.outline?.map(x=>x.join(',')).join(' ')
 const sceneReady=ride||!id||room?.id===id
 return <section className={'explore'+(cinema?' cinema':'')}>
  {cinema&&<button className="restore" onClick={()=>{setTour(false);setCinema(false);change('rotate',false)}}><X size={15}/> Exit {tour?'tour':'cinema'}</button>}
  <Suspense fallback={<div className="load">Loading renderer…</div>}>
   {sceneReady?<World room={id?room:null} ride={ride} options={options} state={state} focus={focus} actions={actions} onPick={onPick} report={setStats}/>:<div className="load">{error||'Loading room…'}</div>}
  </Suspense>
  {(!id||room?.level>0)&&<Credit/>}
  <div className="topHud">
   <div className="sceneTitle"><div className="eyebrow">{id?info?.division+'  /  '+id:'Dubai  /  '+(stats.hour!=null?hourString(stats.hour)+' GST':'UAE')}</div><h2>{ride?'Executive lift':info?.name||(viewName==='Burj Khalifa'?'KITT Trading Tower':viewName)}</h2>
   {id&&<div className="sub">{info?.provider?info.provider+' · '+(info.provider==='Gemini'?state.current.provider:'not configured'):info?.count+' assigned · cosmetic routines'}</div>}</div>
   <div className="row hudTools">{!id&&!ride&&<button aria-label="Cinema" title="Cinema · Esc to leave" onClick={()=>setCinema(true)}><Maximize2 size={17}/></button>}{[['Directory',ArrowUpDown],['Staff',Users],['Map',Map],['Settings',SlidersHorizontal]].map(([label,Icon])=><button key={label} aria-label={label} title={label} onClick={()=>setDrawer(drawer===label?'':label)}><Icon size={18}/><span>{label}</span></button>)}</div>
  </div>
  {ride&&<div className="journey"><b>Lift to {ride.to}</b><div><i/></div><button onClick={()=>{setLocation({id:ride.to,focus:null});setRide(null)}}>Skip ride</button></div>}
  {!ride&&<div className="bottomHud">
   <div className="row bottomControls">
    <div>{matching&&<button className="primary" onClick={()=>pick({person:matching})}>Inspect {matching.name}</button>}
    {info?.provider&&<select aria-label="Core chamber" value={id} onChange={e=>travel(e.target.value,true)} style={{pointerEvents:'auto',maxWidth:'135px'}}>{dir.rooms.filter(r=>r.provider).map(r=><option key={r.id} value={r.id}>{r.provider}</option>)}</select>}
    {id&&<button title="Reset position" onClick={()=>actions.current?.home()}><LocateFixed size={16}/> Reset</button>}
    {id&&<button onClick={()=>actions.current?.sit()}>Sit / stand</button>}
    {!id&&<select aria-label="Dubai destination" value={viewName} onChange={e=>jump(e.target.value)}>
      {viewName==='Custom location'&&<option>Custom location</option>}{Object.keys(views).map(n=><option key={n}>{n}</option>)}</select>}
    {!id&&<button aria-label="Return to viewpoint" onClick={()=>actions.current?.home()}><LocateFixed size={15}/></button>}
    {!id&&<button className="foot" disabled={!walk&&!stats.paths} onClick={()=>{const loc=walk?actions.current?.fly():actions.current?.foot();if(loc)jump(loc)}}>{walk?'Fly up':'Walk nearby'}</button>}
    {!id&&!walk&&<button onClick={()=>change('rotate',!options.rotate)}>{options.rotate?'Pause orbit':'Orbit'}</button>}</div>
    {!id&&stats.errors>0&&<div role="alert">A map tile failed to load. Reopen Tower to retry.</div>}
    <div className="perf" data-x={stats.x} data-z={stats.z} data-fps={stats.fps} data-triangles={stats.triangles} data-draws={stats.draws} data-scale={stats.pixel} data-cars={stats.cars} data-people={stats.walkers} data-tiles={stats.tiles||0} data-errors={stats.errors||0}>{stats.chamber&&<span data-identity={stats.chamber}>{stats.chamber} · </span>}{stats.fps??'—'} FPS · {id?(stats.draws??'—')+' draws · '+(stats.people??0)+' people':(stats.cars||0)+' vehicles · '+(stats.walkers||0)+' walkers'}</div>
   </div>
   <div className="row quick">{shortcuts.map(([n,v])=><button key={n} className={id===v?'active':''} onClick={()=>{if(!v)jump('Burj Khalifa');travel(v,true)}}>{n}</button>)}</div>
   <div className="guide">{id?'WASD move  ·  Drag to look  ·  Shift sprint  ·  Ctrl crouch  ·  E inspect  ·  C sit  ·  R reset':walk?'WASD walk  ·  Drag to look  ·  Shift sprint  ·  R reset':'Click a floor to enter  ·  Drag to orbit  ·  Scroll to zoom  ·  WASD fly  ·  Q/E altitude'}</div>
  </div>}
  {(id||walk)&&!drawer&&!ride&&<Dpad actions={actions}/>}
  {drawer&&<aside className="drawer panel">
   <div className="row"><h2>{drawer}</h2><button aria-label="Close panel" onClick={()=>setDrawer('')}><X size={17}/></button></div>
   {drawer==='Directory'&&<>
    <div className="tabs wide"><button className={instant?'active':''} onClick={()=>setInstant(true)}>Fast travel</button><button className={!instant?'active':''} onClick={()=>setInstant(false)}>Ride lift</button></div>
    <input placeholder="Floor or department" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="sub">{filtered.length} destinations · {dir.lifts.length} lift records</div>
    <div className="rail">{filtered.map(r=><button key={r.id} onClick={()=>travel(r.id)} className={id===r.id?'active':''}><b>{r.id}</b><span>{r.name}</span><small>{r.count}</small></button>)}</div>
   </>}
   {drawer==='Staff'&&<><p>{room?.name||'Enter a floor to see its team.'}</p><button onClick={()=>page('People')}>All 2,500 employees</button><div className="rail">{room?.people.map(p=><button key={p.id} onClick={()=>{setLocation({id,focus:p.id});setDrawer('')}}><span>{p.name}<small>{p.role}</small></span><LocateFixed size={14}/></button>)}</div></>}
   {drawer==='Map'&&room&&<><p>Assigned stations · select a point to find a worker</p><svg className="map" viewBox="-65 -65 130 130">
    {mapShape?<polygon points={mapShape} stroke="#588397" fill="#192d3a" strokeWidth=".45"/>:<circle r="28" fill="#172f40" stroke="#688ca3"/>}
    {actions.current?.stations?.map((s,i)=><circle key={i} cx={s.x} cy={s.z} r="1.1" fill={room.people[i].category==='Gemini'?'#ffcd89':'#65dbbe'} onClick={()=>{setLocation({id,focus:room.people[i].id});setDrawer('')}}><title>{room.people[i].name}</title></circle>)}
    <circle cx={stats.x||0} cy={stats.z||0} r="1.35" fill="white"/></svg>
    <p>White · you<br/>Gold · Gemini<br/>Mint · specialists</p><p>Elevators · {room.lifts.join(' / ')}</p></>}
   {drawer==='Map'&&!room&&<><p>Select a point to fly there. North is up.</p><div className="dubaiMap" onClick={e=>{
    const b=e.currentTarget.getBoundingClientRect(),x=-47104+81920*(e.clientX-b.left)/b.width,z=-18432+65536*(e.clientY-b.top)/b.height
    jump([[x+280,570,z+528],[x,0,z],54])
   }}><img src="/dubai/atlas.png" alt="Dubai land and water atlas"/>{Object.entries(views).filter(([,v])=>v[3]!=='walk'&&v[3]!=='wide').map(([name,[,p]])=><button key={name} title={name} aria-label={name} style={{left:(p[0]+47104)/819.2+'%',top:(p[2]+18432)/655.36+'%'}} onClick={e=>{e.stopPropagation();jump(name)}}/>)}</div>
    <p>Map geometry © OpenStreetMap contributors · ODbL 1.0. Most heights are estimated. Traffic and people are simulated.</p>
    <input aria-label="Find a Dubai landmark" placeholder={'Find a Dubai landmark · '+places.length} value={cityQuery} onChange={e=>setCityQuery(e.target.value)}/>
    <div className="rail places">{Object.keys(views).filter(n=>n.toLowerCase().includes(cityQuery.toLowerCase())).map(n=><button key={n} onClick={()=>jump(n)}>{n}</button>)}
    {places.filter(([n])=>n.toLowerCase().includes(cityQuery.toLowerCase())).map(([name,x,z,h,area,osm])=><button key={osm} onClick={()=>{const dist=Math.max(160,h*1.35,Math.sqrt(area)*1.6);jump([[x+dist,h*.94+65,z+dist],[x,h*.41,z],44])}}>{name}<MoveUpRight size={14}/></button>)}</div></>}
   {drawer==='Settings'&&<div className="options">
    <label>Detail<select aria-label="Detail" value={options.quality} onChange={e=>change('quality',Number(e.target.value))}>{qualities.map((q,i)=><option value={i} key={q}>{q}</option>)}</select></label>
    <button onClick={()=>change('adaptive',options.adaptive===false)}>{options.adaptive===false?'Fixed resolution':'Adaptive resolution'}</button>
    <label>Dubai light<select value={options.hour} onChange={e=>change('hour',e.target.value)}>{!lightOptions.some(([v])=>String(v)===String(options.hour))&&<option value={options.hour}>{hourString(options.hour)}</option>}{lightOptions.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    <label>{hourString(stats.hour??sun.hour)} GST · {Math.round(stats.altitude??0)}° <input aria-label="Dubai time" type="range" min="0" max="23.99" step=".01" value={Number.isFinite(+options.hour)?+options.hour:stats.hour??sun.hour} onChange={e=>change('hour',Number(e.target.value))}/></label>
    {!id&&<><button onClick={()=>change('life',!options.life)}>{options.life?'Hide':'Show'} traffic & pedestrians</button><small>{(stats.buildings||0).toLocaleString()} active buildings · {stats.tiles||0} tiles · {stats.rail||0} train cars<br/>Estimated heights · simulated street life</small></>}
    <label>Weather<select value={options.weather} onChange={e=>change('weather',e.target.value)}>{['Clear','Clouds','Dust','Fog','Rain'].map(n=><option key={n}>{n}</option>)}</select></label>
    {!id&&<button onClick={()=>{setDrawer('');setTour(true);setCinema(true)}}><Scan size={16}/> Start Dubai tour</button>}
    <button onClick={()=>change('only',!options.only)}>{options.only?'Current floor only':'Preload one destination'}</button>
    <button onClick={()=>{bell(!options.audio);change('audio',!options.audio)}}>{options.audio?<Volume2 size={16}/>:<VolumeX size={16}/>}Lift & interface audio</button>
    <p>{stats.fps||'—'} fps · {stats.ms||'—'} ms · {stats.triangles?.toLocaleString()} triangles · {stats.draws} draws<br/>{stats.geometries} geometries · {stats.textures} textures · {stats.pixel}× pixel scale<br/>First frame {stats.loadTime} ms<br/>Suggested preset · {stats.recommended}</p></div>}
  </aside>}
 </section>
}

