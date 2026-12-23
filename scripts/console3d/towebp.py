from PIL import Image,ImageEnhance
import os,numpy as np
H=os.path.dirname(os.path.abspath(__file__))
D=os.path.join(H,'../../src/assets/console/')
def src(n): return os.path.join(H,'out',n+'.png')
def bw(i,g=1.0,c=1.0):
    a=np.asarray(i.convert('L')).astype('f4')/255;a=np.clip((a**g-.5)*c+.5,0,1);return a
i=Image.open(src('tun')).resize((600,800),Image.LANCZOS);Image.fromarray((bw(i,1.05,1.18)*255).astype('u1')).convert('RGB').save(D+'tunel.webp',quality=80,method=6)
i=Image.open(src('mesa')).resize((640,800),Image.LANCZOS);Image.fromarray((bw(i,.9,1.1)*255).astype('u1')).convert('RGB').save(D+'mesa.webp',quality=80,method=6)
i=Image.open(src('mic')).convert('RGBA').resize((1080,608),Image.LANCZOS);l=Image.fromarray((bw(i.convert('RGB'),.9,1.05)*255).astype('u1'));Image.merge('RGBA',(l,l,l,i.getchannel('A'))).save(D+'microfones.webp',quality=80,method=6)
print({f:os.path.getsize(D+f)//1024 for f in os.listdir(D)})
