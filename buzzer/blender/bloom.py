import numpy as np,sys
from PIL import Image,ImageFilter
base='..'
for n in ('idle','down'):
    im=Image.open(f'{base}/btn-{n}-raw.png').convert('RGB'); a=np.asarray(im).astype(np.float32)/255
    bright=np.clip(a-0.7,0,1)
    b=Image.fromarray((bright*255/0.3).clip(0,255).astype('uint8'))
    glow=np.zeros_like(a)
    for r,wt in ((10,.55),(34,.6),(90,.55)):
        glow+=np.asarray(b.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255*wt*(1.35 if n=='down' else 1)
    o=1-(1-a)*(1-np.clip(glow,0,1)*0.9)
    Image.fromarray((o*255).astype('uint8')).save(f'{base}/btn-{n}.png',optimize=True)
