import numpy as np
from PIL import Image
r=np.random.default_rng(2)
for k in range(3):
    n=np.zeros((512,512))
    for o in range(1,7):
        s=2**(o+1);a=Image.fromarray((r.random((s,s))*255).astype('uint8')).resize((512,512),3);n+=np.asarray(a)/255/2**(o*.8)
    n=(n-n.min())/(n.max()-n.min());y,x=np.mgrid[-1:1:512j,-1:1:512j];d=np.sqrt(x*x+y*y)
    al=np.clip((1-d)*1.7,0,1)*np.clip((n-.28)*1.9,0,1);im=np.dstack([np.full_like(n,1)*255]*3+[al*235]);im[...,:3]*=(.62+.38*n)[...,None]
    Image.fromarray(im.astype('uint8'),'RGBA').save(f'tex/smoke{k}.png')
for nme,(rr) in dict(glow=1).items():
    a=np.clip(1-d,0,1)**5;Image.fromarray(np.dstack([np.full_like(a,255)]*3+[a*255]).astype('uint8'),'RGBA').save('tex/glow.png')
g=np.linspace(0,1,256)[:,None]*np.ones((1,8));Image.fromarray(np.dstack([np.full_like(g,255)]*3+[g**1.6*255]).astype('uint8'),'RGBA').save('tex/haze.png')
