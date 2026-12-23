"""Stage a standalone local arena without changing the shipped roster or saves."""
import pathlib, shutil, subprocess, re, json
here = pathlib.Path(__file__).resolve().parent
game = here.parents[1]
root = pathlib.Path('/tmp/gem-pair')
out = root/'gem-arena'
vendor = root/'vendor'
vendor.mkdir(parents=True, exist_ok=True)
if not (vendor/'package/build/three.module.js').exists():
    subprocess.run(['curl','-fsSL','https://registry.npmjs.org/three/-/three-0.170.0.tgz','-o',str(vendor/'three.tgz')],check=True)
    subprocess.run(['tar','xzf','three.tgz','package/build/three.module.js','package/examples/jsm','package/LICENSE'],cwd=vendor,check=True)
out.mkdir(exist_ok=True)
for folder in ['js','assets','music','meta','voice','sfx','icons','story']:
    shutil.copytree(game/folder,out/folder,dirs_exist_ok=True)
shutil.copytree(vendor/'package',out/'vendor',dirs_exist_ok=True)
for file in [game/'gem-chibi.js', game.parent/'devo/assets/EditorsNote-Italic.ttf', here/'trial.js',here/'trial.css',game.parent/'.claude/skills/design-audit/audit.js']:
    shutil.copy(file,out)
html = (game/'index.html').read_text().replace('../devo/assets/','./').replace('https://cdn.jsdelivr.net/npm/three@0.170.0/','./vendor/')
html = html.replace('if("serviceWorker" in navigator)', 'if(false)').replace('</body>','<link rel="stylesheet" href="./trial.css"><script defer src="./trial.js"></script></body>')
html = re.sub('<title>.*?</title>','<title>Gem Arena · Veya &amp; Rook</title>',html)
for attrs,body in re.findall(r'<script([^>]*)>(.*?)</script>',html,re.S):
    if 'importmap' in attrs: json.loads(body)
    elif body.strip(): subprocess.run(['node','--check','--input-type='+('module' if 'module' in attrs else 'commonjs')],input=body,text=True,check=True)
subprocess.run(['node','--check',out/'trial.js'],check=True)
(out/'index.html').write_text(html)
