"""Exercise every shipped destination in the actual WebGL viewer. Run on a desktop."""
import json,sys,time,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
from backend.launch import ready,issue,ROOT
from backend.store import atomic
def tour():
 assert ready()
 directory=json.loads((ROOT/'frontend/dist/directory/index.json').read_bytes())
 target=ROOT/'reports/visual_performance/rooms.json'
 report=dict(result='started',rooms={},errors=[])
 with sync_playwright() as pw:
  b=pw.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
  p=b.new_page(viewport=dict(width=1060,height=736))
  p.set_default_timeout(12000)
  p.on('pageerror',lambda e:report['errors'].append(str(e)[:250]))
  p.on('console',lambda m:report['errors'].append(m.text[:200]) if m.type=='error' else None)
  p.goto(issue())
  p.locator('nav button').nth(2).click()
  p.locator('.viewport.ready').wait_for()
  p.locator('button[aria-label="Settings"]').click()
  p.locator('.options select').first.select_option('0')
  p.locator('button[aria-label="Close panel"]').click()
  for i,item in enumerate(directory['rooms']):
   key=item['id']
   p.locator('button[aria-label="Directory"]').click()
   p.locator('.rail button').nth(i).click()
   start=time.perf_counter()
   p.locator('.viewport.ready[data-room="'+key+'"] canvas').wait_for()
   count=p.locator('.viewport canvas').count()
   assert count==1 and not report['errors'],report['errors']
   report['rooms'][key]=dict(ms=round(1000*(time.perf_counter()-start)),canvases=count,assigned=item['count'])
   if i%10==0:print(i,key,report['rooms'][key],flush=True);atomic(target,report)
  b.close()
 report['result']='passed'
 report['median_ms']=statistics.median(v['ms'] for v in report['rooms'].values())
 atomic(target,report)
 print('Passed',len(report['rooms']),report['median_ms'])
if __name__=='__main__':tour()
