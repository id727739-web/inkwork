"""End-to-end localhost browser QA. Requires a separate test environment with Playwright and Chromium."""
import json,sys,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from backend.launch import issue,ready,ROOT,home
from backend.store import get,connect,atomic
def main():
 assert ready() and not os.getenv('KITT_ORIGIN')
 output=ROOT/'evidence/browser'
 output.mkdir(exist_ok=True,parents=True)
 problems=[];metrics={}
 with sync_playwright() as w:
  b=w.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
  p=b.new_page(viewport=dict(width=1480,height=960))
  p.set_default_timeout(12000)
  def report(msg):
   if msg.type=='error':problems.append(msg.text[:240]);print('error',msg.text[:240],flush=True)
  def failure(e):problems.append(e.message);print(e.stack[:1200],flush=True)
  p.on('console',report);p.on('pageerror',failure)
  p.goto(issue())
  metrics['gpu'] = p.evaluate("()=>{let g=document.createElement('canvas').getContext('webgl2');return g?.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}")
  def btn(label):p.get_by_role('button',name=label,exact=True).first.click()
  def snap(label,scene=None):
   if scene:
    p.locator('.viewport.ready[data-room="'+scene+'"]').wait_for(timeout=20000)
    p.wait_for_timeout(2250)
   else:p.wait_for_timeout(330)
   p.screenshot(path=output/(label+'.png'))
   perf=p.locator('.perf')
   metrics[label]=dict(stats=perf.inner_text() if perf.count() else '',overflow=p.evaluate('document.documentElement.scrollWidth>window.innerWidth'))
   print(label,metrics[label],flush=True)
  try:
   snap('dashboard','exterior')
   btn('Ask Solace')
   p.get_by_role('textbox',name='Ask Solace').fill('How much is my Gemini budget?')
   btn('Send')
   assert 'buffer' in p.locator('.answer').last.inner_text()
   snap('assistant');btn('Close')
   if p.locator('.orders tbody tr').count():
    p.locator('.orders tbody tr').first.click();snap('replay');btn('Close')
   btn('Tower');snap('exterior','exterior')
   for name,f in [('Trading','112'),('Reactor','B1-D'),('AI cores','B1-F'),('Executive','152'),('Reception','1'),('City grid','B1-E')]:
    btn(name);snap(name.replace(' ','-'),f)
   btn('Directory');btn('Ride lift');p.locator('.drawer input').fill('163');p.locator('.rail button').first.click()
   snap('lift','cabin');p.locator('.viewport.ready[data-room="163"]').wait_for()
   btn('Map');snap('map');btn('Close panel')
   btn('People');btn('Executives');p.locator('.who').first.click();snap('executive-profile')
   btn('Find workstation');p.locator('.viewport.ready').wait_for();snap('focus')
   btn('Market');snap('market');btn('Research');snap('research');btn('Academy');snap('academy')
   btn('Services');snap('services');btn('Risk');snap('risk')
   if '--control' in sys.argv:
    assert not (home()/'paper.sqlite').exists() and get(connect(readonly=True),'mode')=='running'
    for label,mode in [('Pause','paused'),('Resume','running'),('Stop','stopped'),('Reset to paused','paused'),('Resume','running')]:
     btn(label);p.locator('.status .badge.'+mode).wait_for()
     assert get(connect(readonly=True),'mode')==mode
     p.wait_for_timeout(1400)
    metrics['controls']='verified against SQLite'
   p.set_viewport_size(dict(width=390,height=844))
   btn('Overview');snap('mobile','exterior');btn('Tower');btn('Reactor');snap('mobile-core','B1-D')
   p.set_viewport_size(dict(width=1366,height=768))
   btn('Settings');snap('settings')
   assert all(not x['overflow'] for x in metrics.values() if isinstance(x,dict))
   assert not problems,problems
   metrics['result']='passed'
  except Exception:
   p.screenshot(path=output/'failure.png');print(p.locator('body').inner_text()[:400],flush=True);raise
  finally:
   atomic(ROOT/('reports/visual.json' if '--control' in sys.argv else 'reports/visual-city.json'),dict(browser=b.version,errors=problems,measurements=metrics))
   b.close()
 c=connect(readonly=True);start=get(c,'seq');time.sleep(2.4);assert get(c,'seq')>start
 print('Engine still advancing after viewer closed')
if __name__=='__main__':main()
