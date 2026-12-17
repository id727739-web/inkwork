"""Check the real packaged application, never submit orders or external requests."""
from pathlib import Path
import json,sys,os,re
from backend.launch import ROOT,ready,issue
from playwright.sync_api import sync_playwright
def main():
 assert ready() and not os.getenv('KITT_ORIGIN')
 output=ROOT/'evidence/browser'
 output.mkdir(exist_ok=True,parents=True)
 errors=[];samples={}
 def console(m):
  if m.type=='error' or 'GL_INVALID' in m.text or 'Shader Error' in m.text:
   errors.append(m.text[:1800]);print(m.text[:1800])
 with sync_playwright() as w:
  b=w.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
  p=b.new_page(viewport=dict(width=1560,height=960))
  p.on('console',console);p.on('pageerror',lambda e: (errors.append(e.message),print(e.stack[:1500])))
  p.on('response',lambda r:print('http',r.status,r.url.split('/')[-1][:80]) if r.status>=400 else None)
  p.goto(issue());p.set_default_timeout(20000)
  def button(n):p.get_by_role('button',name=n,exact=True).first.click()
  p.locator('.viewport.ready').wait_for()
  button('Tower')
  p.locator('.explore .viewport.ready').wait_for()
  def snap(n,pause=2280):
   p.wait_for_timeout(pause)
   name='Dubai-'+re.sub('[^A-Za-z0-9]+','-',n)
   el=p.locator('.perf')
   assert el.get_attribute('data-errors')=='0'
   s={'text':el.inner_text(),'tiles':el.get_attribute('data-tiles'),'overflow':p.evaluate('document.documentElement.scrollWidth>window.innerWidth')}
   for key in ['fps','draws','triangles','scale','cars','people','x','z']:
    attr=el.get_attribute('data-'+key)
    s[key]=float(attr) if attr else None
   samples[name]=s;print(name,s,flush=True)
   p.locator('.explore').screenshot(path=output/(name+'.png'))
  places=p.get_by_label('Dubai destination')
  full=len(sys.argv)==1
  args=sys.argv[1:] or [*places.locator('option').all_text_contents(),'Burj Khalifa','@Noon','@Sunrise','@Sunset','@Midnight','@Dubai clock','@Day cycle','@Blue hour','+Rain','+Dust','+Fog','+Clouds','+Clear','map']
  for n in args:
   if n.startswith('@'):
    button('Settings');p.get_by_label('Dubai light').select_option(label=n[1:]);button('Close panel')
   elif n.startswith('+'):
    button('Settings');p.get_by_label('Weather').select_option(label=n[1:]);button('Close panel')
    p.locator('.viewport.ready').wait_for()
   elif n=='mobile':p.set_viewport_size(dict(width=390,height=844))
   elif n=='map':button('Map')
   else:places.select_option(label=n)
   snap(n,3450 if n==args[0] else 2300)
   if n=='map':button('Close panel')
  if full:
   assert samples['Dubai-Boulevard']['people']>0 and samples['Dubai-Boulevard']['cars']>0
   button('Map')
   p.get_by_label('Find a Dubai landmark').fill('Almas Tower')
   p.locator('.places button').first.click()
   snap('Almas')
   places.select_option(label='Burj Khalifa')
   p.wait_for_timeout(1750)
   button('Walk nearby')
   p.wait_for_timeout(1750)
   x=float(p.locator('.perf').get_attribute('data-x'))
   z=float(p.locator('.perf').get_attribute('data-z'))
   p.keyboard.down('w');p.wait_for_timeout(1750);p.keyboard.up('w')
   snap('Walking')
   assert abs(samples['Dubai-Walking']['x']-x)+abs(samples['Dubai-Walking']['z']-z)>.1
   button('Fly up')
   p.wait_for_timeout(1600)
   button('Settings');button('Hide traffic & pedestrians');button('Close panel')
   snap('Paused streets')
   assert samples['Dubai-Paused-streets']['cars']==0
   button('Settings');button('Show traffic & pedestrians');button('Start Dubai tour')
   p.locator('.cinema').wait_for()
   p.wait_for_timeout(10900)
   assert places.input_value()=='Downtown'
   p.keyboard.press('Escape');p.locator('.cinema').wait_for(state='detached')
   p.set_viewport_size(dict(width=390,height=844))
   snap('mobile')
  assert not errors,errors[:1]
  assert not any(d['overflow'] for d in samples.values())
  (output/('city.json' if full else 'city-sample.json')).write_text(json.dumps(samples,indent=2))
  b.close()
if __name__=='__main__':main()
