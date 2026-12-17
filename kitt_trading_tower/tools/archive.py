import json,re,collections,pathlib
d=json.load(open('spec/conversation.json',encoding='utf8'))
ms=[n.get('message') or {} for n in d['linear_conversation']]
def body(m):return '\n'.join(p if isinstance(p,str) else '[%s]'%p.get('content_type') for p in m.get('content',{}).get('parts',[]))

from pathlib import Path
import hashlib
def save(f,s):
 Path(f).write_bytes(s.encode('utf8'))
assert len(ms)==106 and set(d['mapping'])=={n['id'] for n in d['linear_conversation']}
files=['MASTER_PROMPT','ADDON_001','ADDON_002','ADDON_003','ADDON_004','spec/HANDOFF']
index={}
images=[]
for i,file in zip([41,64,78,85,90,104],files):
 m=ms[i]
 s=body(m)
 if i==85:
  raw=re.search(r'^:::writing.*?\n(.*?)\n:::',s,re.S|re.M).group(1)
 else:
  raw=re.search(r'<WritingBlock[^>]*>(.*?)</WritingBlock>',s,re.S).group(1)
  data=m['metadata']['content_references'][0]['data']['content']
  assert raw.strip()==data.strip(),(i,len(raw),len(data))
 save(file+'.md',raw)
 index[file]=dict(node=i,id=m['id'],length=len(raw),sha256=hashlib.sha256(raw.encode()).hexdigest())
 for g in m['metadata'].get('genui_components',[]):
  if g['type']=='async_image':
   text=s[g['start_index']:g['end_index']]
   urls=[x['url'] for x in g['safe_urls']]
   images.append(dict(node=i,query=re.search('query="(.*?)"',text).group(1),source=urls[0],variants=urls[1:]))
for i,j,k in [(31,41,42),(61,64,65),(75,78,79),(97,104,105)]:
 assert body(ms[i]) in body(ms[j]) and body(ms[k]) in body(ms[j])
other=set(u for u in d['safe_urls'] if 'images.openai.com' in u)-{u for obj in images for u in obj['variants']}
for u in sorted(other):images.append(dict(node=None,query='Additional URL in safe_urls',source=None,variants=[u]))
save('spec/index.json',json.dumps(index,indent=2))
save('reference_images/links.json',json.dumps(images,indent=2))
save('spec/ALL_MESSAGES.md','\n\n'.join('## %03d %s\n\n%s'%(i,m.get('author',{}).get('role','root'),body(m)) for i,m in enumerate(ms)))
save('spec/READING_COPY.md','\n\n'.join('## %03d %s\n\n%s'%(i,ms[i]['author']['role'],body(ms[i])) for i in [2,14,41,43,46,64,66,68,78,80,85,86,90,91,104]))
print(index,len(images),collections.Counter(m.get('author',{}).get('role','root') for m in ms))

