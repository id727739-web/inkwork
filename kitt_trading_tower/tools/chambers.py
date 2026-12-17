"""Check real post-compression loading and identity in the browser."""
from backend.launch import ROOT,ready,issue
from backend.store import atomic
from playwright.sync_api import sync_playwright
from virtual_office.registry import CORE
def main():
 assert ready()
 tested=[];errors=[]
 with sync_playwright() as pw:
  b=pw.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
  p=b.new_page(viewport=dict(width=1480,height=960))
  p.set_default_timeout(12000)
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
  p.goto(issue())
  p.locator('nav button').nth(2).click()
  p.get_by_role('button',name='AI cores').click()
  for i,name in enumerate(CORE):
   floor='B1-'+chr(70+i)
   if i:p.get_by_label('Core chamber').select_option(floor)
   p.locator('.viewport.ready[data-room="'+floor+'"]').wait_for()
   p.locator('.perf [data-identity="'+name+'"]').wait_for()
   assert not errors,errors
   p.screenshot(path=ROOT/'evidence/browser'/('core-'+name+'.png'))
   tested.append(dict(room=floor,identity=name,stats=p.locator('.perf').inner_text()))
   print(tested[-1],flush=True)
  b.close()
 atomic(ROOT/'reports/visual_performance/chambers.json',dict(tested=tested,errors=errors))
if __name__=='__main__':main()
