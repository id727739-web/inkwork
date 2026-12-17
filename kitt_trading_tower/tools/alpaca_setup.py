"""Local helper for connecting a dedicated Alpaca PAPER account.

Keys are read without echo, written only to the git-ignored local .env file and
never printed, logged or sent to the browser. Only the paper endpoint is configured.
"""
import argparse,getpass,os,re,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PAPER='https://paper-api.alpaca.markets'
FIXED={
 'KITT_ALLOW_PAPER':'YES',
 'KITT_MARKET_DATA':'alpaca',
 'APCA_API_BASE_URL':PAPER,
 'KITT_BROKER_URL':PAPER,
}
def validate_key(value):
 value=(value or '').strip()
 if not value or len(value)<8 or len(value)>256 or any(ch.isspace() for ch in value):raise ValueError('Invalid API key ID format.')
 if value.startswith('AK'):raise ValueError('That looks like a live Alpaca key (AK...). Use a paper-only key.')
 return value
def validate_secret(value):
 value=(value or '').strip()
 if not value or len(value)<8 or len(value)>256 or any(ch.isspace() for ch in value):raise ValueError('Invalid API secret format.')
 return value
def validate_symbol(value):
 value=(value or 'SPY').strip().upper()
 if not re.fullmatch(r'[A-Z]{1,6}(/USD)?',value):raise ValueError('Unsupported symbol. Use a US ticker such as SPY or BTC/USD.')
 return value
def update_env(text,values):
 found=set();out=[]
 for line in text.splitlines():
  stripped=line.strip()
  key=stripped.split('=',1)[0].strip() if '=' in stripped and not stripped.startswith('#') else None
  if key in values:
   if key in found:continue
   out.append(key+'='+values[key]);found.add(key)
  else:out.append(line)
 for key,value in values.items():
  if key not in found:out.append(key+'='+value)
 return '\n'.join(out).rstrip('\n')+'\n'
def read_env(path):
 existing={}
 if not path.exists():return existing
 for raw in path.read_text(encoding='utf-8-sig').splitlines():
  line=raw.strip()
  if not line or line.startswith('#') or '=' not in line:continue
  if line.startswith('export '):line=line[7:].strip()
  key,value=line.split('=',1)
  value=value.strip()
  if len(value)>=2 and value[0]==value[-1] and value[0] in ('"',"'"):value=value[1:-1]
  existing[key.strip()]=value
 return existing
def write_env(path,values):
 existing=path.read_text(encoding='utf-8-sig') if path.exists() else '# Local KITT configuration. Never commit or share. Do not paste keys into chat or screenshots.\n'
 path.write_text(update_env(existing,values),encoding='utf-8')
 try:os.chmod(path,0o600)
 except OSError:pass
def main(argv=None):
 parser=argparse.ArgumentParser(description='Connect a dedicated Alpaca PAPER account to KITT fake money.')
 parser.add_argument('--env',default=str(ROOT/'.env'),help='Local configuration file (default: project .env)')
 args=parser.parse_args(argv)
 path=Path(args.env).resolve()
 existing=read_env(path)
 print('Connect a dedicated Alpaca PAPER account. Live keys are never accepted or stored.')
 print('Create paper-only API keys in the Alpaca dashboard. Input is hidden.')
 try:
  key=validate_key(getpass.getpass('Alpaca Paper API key ID: '))
  secret=validate_secret(getpass.getpass('Alpaca Paper API secret: '))
  default_symbol=existing.get('KITT_PAPER_SYMBOL') or 'SPY'
  symbol=validate_symbol(input('Paper symbol ['+default_symbol+']: ').strip() or default_symbol)
 except (EOFError,KeyboardInterrupt,ValueError) as e:
  print('Not saved: '+str(e));return 1
 values=dict(FIXED)
 values.update({'KITT_APCA_PAPER_KEY':key,'KITT_APCA_PAPER_SECRET':secret,'KITT_PAPER_SYMBOL':symbol})
 write_env(path,values)
 print('Paper configuration saved locally to '+str(path)+'. Keys are never printed or sent to the browser.')
 print('Paper endpoint: '+PAPER+'. Symbol: '+symbol+'.')
 print('Restart KITT to activate: run KITT.exe --stop (or START_KITT.ps1 -Stop), then start KITT again.')
 return 0
if __name__=='__main__':raise SystemExit(main())
