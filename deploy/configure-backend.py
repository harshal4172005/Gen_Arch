"""Run interactively on the Oracle host. Secret input is never echoed or logged."""
from pathlib import Path
import getpass,json,secrets,os
root=Path('/home/ubuntu/genarch')
if (root/'.genarch-owned').read_text().strip()!='GenArch':raise SystemExit('Wrong project directory.')
folder=root/'secrets';folder.mkdir(mode=0o700,exist_ok=True)
dest=folder/'backend.json'
settings=json.loads(dest.read_text()) if dest.exists() else {}
key=getpass.getpass('GenArch Gemini API key (hidden; blank keeps existing): ').strip()
if key:settings['geminiKey']=key
settings.setdefault('sessionSecret',secrets.token_hex(32))
settings.setdefault('siteUrl','https://genarch.140.245.195.222.sslip.io')
settings['model']=input('Image model [gemini-2.5-flash-image]: ').strip() or 'gemini-2.5-flash-image'
settings['enabled']=bool(settings.get('geminiKey')) and input('Enable paid generation? Type yes: ').strip()=='yes'
settings.setdefault('dailyLimit',10)
temporary=dest.with_suffix('.tmp');temporary.write_text(json.dumps(settings,indent=2));temporary.chmod(0o600);os.replace(temporary,dest)
print('Saved private configuration. Generation '+('enabled' if settings['enabled'] else 'disabled')+'. No application restart required.')
