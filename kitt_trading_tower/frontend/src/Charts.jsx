import React,{useEffect,useRef,useState} from 'react'
export function money(x,d=2){return x==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:d,maximumFractionDigits:d}).format(x)}
export const clock=t=>t?new Date(t*1000).toLocaleTimeString('en-GB',{hour12:false}):'—'
export const pct=x=>x==null?'—':(100*x).toFixed(2)+'%'
export function Spark({values,positive=true}){
 if(values.length<2)return null
 const hi=Math.max(...values),lo=Math.min(...values)
 const points=values.map((p,i)=>[100*i/(values.length-1),26-(p-lo)*23/(hi-lo||1)]).join(' ')
 return <svg viewBox="0 0 100 30" className="spark"><polyline points={points} fill="none" stroke={positive?'#66ddbf':'#fe8c77'} strokeWidth="1.7" /></svg>
}
export function Candles({s,large=false}){
 const ref=useRef(),[period,setPeriod]=useState(60),[hover,setHover]=useState(null)
 const bars=s.bars.slice(-period)
 const last=bars.at(-1),active=bars[hover]||last
 useEffect(()=>{
  if(!ref.current||!bars.length)return
  const canvas=ref.current
  const draw=()=>{
   const r=window.devicePixelRatio||1,W=canvas.clientWidth,H=canvas.clientHeight
   canvas.width=W*r;canvas.height=H*r
   const c=canvas.getContext('2d');c.scale(r,r)
   const pad=7,h=H-62,w=W-68
   const low=Math.min(...bars.map(v=>v.l)),high=Math.max(...bars.map(v=>v.h)),maxvol=Math.max(...bars.map(v=>v.volume))
   const y=p=>pad+h*(high-p)/(high-low||1),width=w/bars.length
   c.font='10px "IBM Plex Mono",monospace'
   for(let i=0;i<6;i++){
    const p=low+(high-low)*i/5
    c.fillStyle='#21313e';c.fillRect(0,y(p),w,1);c.fillStyle='#8499a9';c.fillText(p.toFixed(2),w+11,y(p)+4)
   }
   for(let i=0;i<bars.length;i++){
    const b=bars[i],x=width*(i+.5),color=b.c>=b.o?'#59d6b1':'#f28276'
    c.fillStyle=color;c.fillRect(x-.54,y(b.h),1.08,y(b.l)-y(b.h))
    c.fillRect(x-width*.303,y(Math.max(b.c,b.o)),width*.606,Math.max(1.23,Math.abs(y(b.c)-y(b.o))))
    c.fillStyle=color+'60';const bh=23*b.volume/maxvol;c.fillRect(x-width*.303,H-21-bh,width*.606,bh)
    if(i%Math.ceil(60/width)===0&&x<w-46){c.fillStyle='#8299a9';c.fillText(clock(b.ts),Math.max(0,x-23),H-4)}
   }
   c.strokeStyle='#e2b875';c.lineWidth=1.35;c.beginPath()
   bars.forEach((b,i)=>{const a=bars.slice(Math.max(0,i-5),i+1),v=a.reduce((s,b)=>s+b.c,0)/a.length
    if(i>=5)c.lineTo(width*(i+.5),y(v))
   });c.stroke()
   const marker=y(last.c)
   c.strokeStyle='#61dcb67a';c.setLineDash([4,4]);c.beginPath();c.moveTo(0,marker);c.lineTo(w,marker);c.stroke()
   c.fillStyle='#7edfc2';c.fillRect(w+3,marker-10,63,20)
   c.fillStyle='#08241f';c.fillText(last.c.toFixed(3),w+10,marker+3)
   if(bars[hover]){c.fillStyle='#a3bfce';c.fillRect((hover+.5)*width,0,1,H-21)}
  }
  draw();const ro=new ResizeObserver(draw);ro.observe(canvas);return ()=>ro.disconnect()
 },[s.seq,hover,period])
 return <div className={'chart '+(large?'large':'')}>
  <div className="row"><div><div className="eyebrow">Synthetic instrument</div><h2>KITT-SIM <span className="muted">/ USD</span></h2></div>
  <div className="tabs">{[30,60,90].map(n=><button key={n} className={period===n?'active':''} onClick={()=>setPeriod(n)}>{n} bars</button>)}</div></div>
  {active&&<div className="barinfo mono"><b>{clock(active.ts)}</b>{['o','h','l','c'].map(k=><span key={k}>{k.toUpperCase()} {active[k].toFixed(2)}</span>)}<span>Vol {active.volume}</span></div>}
  <canvas ref={ref} aria-label="Synthetic candlesticks with volume and six bar moving average" onMouseMove={e=>setHover(Math.floor((e.clientX-e.currentTarget.getBoundingClientRect().left)*bars.length/(e.currentTarget.clientWidth-68)))} onMouseLeave={()=>setHover(null)}/>
  <div className="legend"><span>Price</span><span>6-bar mean</span><span>Volume</span></div>
 </div>
}

