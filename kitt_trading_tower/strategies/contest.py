"""Independent, advisory, cash-only adaptations. Original files remain under research/external."""
from dataclasses import dataclass
import datetime as dt,statistics as st,math
from zoneinfo import ZoneInfo
@dataclass(frozen=True)
class Bar:
 ts:dt.datetime
 o:float
 h:float
 l:float
 c:float
 def __post_init__(self):
  if self.ts.tzinfo is None or not all(math.isfinite(x) and self.l<=x<=self.h for x in (self.o,self.h,self.l,self.c)) or self.l<=0:raise ValueError('bad bar')
@dataclass(frozen=True)
class Intent:
 target:float|None
 reason:str
 stop:float|None=None
def grok(closes):
 if len(closes)<200:return Intent(None,'warmup')
 return Intent(sum(closes[-1]>st.fmean(closes[-n:]) for n in (50,150,200))/3,'three daily slices')
def gemini(bars,held=None,gold=False):
 if len(bars)<21:return Intent(None,'warmup')
 b=bars[-1]
 if b.h==b.l:return Intent(None,'zero range')
 ibs=(b.c-b.l)/(b.h-b.l)
 if held is not None:
  if held>=2 or (ibs<.5 if gold else ibs>.5):return Intent(0,'midpoint or time')
  return Intent(None,'hold')
 if not (ibs>.8 if gold else ibs<.2):return Intent(None,'outside entry band')
 atr=st.fmean(max(cur.h,prev.c)-min(cur.l,prev.c) for prev,cur in zip(bars[-21:-1],bars[-20:]))
 stop=b.c-2.5*atr
 if not 0<stop<b.c:return Intent(None,'invalid stop')
 return Intent(min(.25,.01*b.c/(b.c-stop)),'range location',stop)
def claude(now,minutes,history,held_until=None):
 """Tokyo settlement window only. Original short windows become explicit abstentions."""
 if now.tzinfo is None:raise ValueError('aware timestamp required')
 if held_until is not None:return Intent(0 if now>=held_until else None,'time exit')
 t=now.astimezone(ZoneInfo('Asia/Tokyo'))
 if t.weekday()>4 or (t.hour,t.minute)!=(9,30):return Intent(None,'outside permitted long window')
 if not any((t+dt.timedelta(days=i)).day in (5,10,15,20,25,30) for i in range(3 if t.weekday()==4 else 1)):return Intent(None,'calendar')
 if len(minutes)<600 or any(minutes[-i].ts!=now-dt.timedelta(minutes=5*i) for i in range(1,13)):return Intent(None,'incomplete history')
 if len(history)>=140 and sum(history[-140:])<=0:return Intent(None,'shadow return filter')
 return Intent(.25,'Tokyo window, exit 09:55 local',minutes[-1].c*.995)
def chatgpt(now,bars,prior_widths,held=False,german=False):
 if now.tzinfo is None:raise ValueError('aware timestamp required')
 t=now.astimezone(ZoneInfo('Europe/Berlin' if german else 'America/New_York'))
 start=t.replace(hour=9,minute=0 if german else 30,second=0,microsecond=0)
 minutes=(t-start).total_seconds()/60;sp=.00003 if german else .00006
 if held:return Intent(0 if minutes>=150 or minutes<0 or t.weekday()>4 else None,'session exit')
 if t.weekday()>4 or not 30<minutes<=90 or len(prior_widths)<20:return Intent(None,'time or history')
 if len(bars)*5!=minutes or any(b.ts!=start+dt.timedelta(minutes=5*i) for i,b in enumerate(bars)):return Intent(None,'missing or future bar')
 high=max(b.h for b in bars[:6]);low=min(b.l for b in bars[:6]);width=high-low
 close=bars[5].c
 if width<20*close*sp or close-bars[0].o<.5*width or width/close<st.median(prior_widths[-20:]):return Intent(None,'weak or short opening')
 if any(not low<=b.c<=high for b in bars[6:-1]) or bars[-1].c<=high:return Intent(None,'no first upside break')
 price=bars[-1].c*(1+sp)
 return Intent(min(.25,.01*price/(price-low)),'first break',low)

