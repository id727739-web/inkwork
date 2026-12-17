"""Capture the actual local WebGL viewer at fixed 24 fps. Requires Playwright and ffmpeg on the workstation."""
import sys,os,base64,subprocess,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright
from backend.launch import ready,issue
FPS=24
# Delay only this browser's animation callbacks during export. The engine is independent.
clock="""
const old=window.requestAnimationFrame.bind(window),queue=[]
let hold=false,virtual=0
window.requestAnimationFrame=f=>old(t=>{if(hold)queue.push(f);else{virtual=t;f(t)}})
const ctx=HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext=function(t,o){return ctx.call(this,t,t==='webgl2'?{...o,preserveDrawingBuffer:true}:o)}
window.still=()=>{hold=true}
window.release=()=>{hold=false;for(const f of queue.splice(0))requestAnimationFrame(f)}
window.advance=()=>{virtual+=1000/24;for(const f of queue.splice(0))f(virtual)}
"""
compose="""
([name,num,i,n])=>{
 advance()
 const src=document.querySelector('.explore canvas')
 const target=window.target??=document.createElement('canvas')
 if(!i){target.width=1920;target.height=1080}
 const c=target.getContext('2d')
 c.drawImage(src,0,0,1920,1080)
 const g=c.createLinearGradient(0,840,0,1080)
 g.addColorStop(0,'rgba(2,10,20,0)');g.addColorStop(1,'rgba(2,10,20,.84)')
 c.fillStyle=g;c.fillRect(0,840,1920,240)
 c.fillStyle='#ffce94';c.fillRect(76,942,52,3)
 c.font='500 20px "IBM Plex Mono",monospace'
 c.fillText('KITT   /   DUBAI     '+String(num).padStart(2,'0'),144,951)
 c.fillStyle='white';c.font='bold 48px "Manrope Variable", Arial';c.fillText(name,74,1019)
 c.fillStyle='rgba(0,5,16,'+Math.max(0,1-Math.min(i+1,n-i)/7)+')';c.fillRect(0,0,1920,1080)
 c.font='20px Arial';c.fillStyle='#cfdae4';c.textAlign='right'
 c.fillText('Simulation   ·   Map data © OpenStreetMap contributors   ·   ODbL 1.0',1850,1013)
 c.textAlign='left'
 return target.toDataURL('image/jpeg',.965).split(',')[1]
}
"""
def record(out):
 assert ready() and not os.getenv('KITT_ORIGIN')
 sequence=[('Burj Khalifa','Golden hour',5),('Boulevard','Noon',4),('Fountain walk','Golden hour',4),('Museum of the Future','Noon',3),('Dubai Frame','Noon',3),('Burj Al Arab','Golden hour',4),('Palm Jumeirah','Noon',4),('Atlantis','Noon',3),('Ain Dubai','Noon',3),('Dubai Marina','Blue hour',4),('Burj Khalifa','Midnight',5)]
 errors=[]
 with sync_playwright() as w:
  b=w.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
  p=b.new_page(viewport=dict(width=1920,height=1080))
  p.on('pageerror',lambda e: errors.append(e.message))
  p.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
  p.add_init_script(clock)
  p.goto(issue())
  def btn(title):p.get_by_role('button',name=title,exact=True).first.click()
  btn('Tower');p.locator('.explore .viewport.ready').wait_for()
  p.add_style_tag(content='.explore{position:fixed!important;inset:0!important;z-index:5000;height:100vh!important;border:none!important}')
  btn('Settings')
  p.locator('.options select').first.select_option('3')
  btn('Adaptive resolution');btn('Close panel')
  p.locator('.explore .viewport.ready').wait_for()
  btn('Orbit')
  ff=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','mjpeg','-r',str(FPS),'-i','pipe:0','-an','-vcodec','libx264','-preset','medium','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],stdin=subprocess.PIPE)
  try:
   for j,(name,light,secs) in enumerate(sequence,1):
    p.get_by_label('Dubai destination').select_option(label=name)
    btn('Settings');p.get_by_label('Dubai light').select_option(label=light);btn('Close panel')
    if name not in ['Fountain walk','Boulevard'] and p.get_by_role('button',name='Orbit',exact=True).count():btn('Orbit')
    p.wait_for_timeout(1750)
    assert not errors,errors[:1]
    dims=p.locator('.explore canvas').evaluate('c=>[c.width,c.height]')
    print(name,light,dims,flush=True)
    assert dims==[1920,1080]
    p.evaluate('still()');p.wait_for_timeout(65)
    seen=set()
    for i in range(secs*FPS):
     data=base64.b64decode(p.evaluate(compose,[name,j,i,secs*FPS]))
     seen.add(hashlib.sha256(data).digest());ff.stdin.write(data)
    assert len(seen)>=secs*FPS*.95,(name,len(seen))
    p.evaluate('release()')
  finally:
   ff.stdin.close();code=ff.wait(timeout=90);b.close()
  assert not errors and code==0,(errors[:1],code)
 print('Frames',sum(s[-1] for s in sequence)*FPS,'bytes',out.stat().st_size)
if __name__=='__main__':record(Path(sys.argv[1]))
