import sys,os
from PIL import Image
D='../../src/assets/cidade';os.makedirs(D,exist_ok=True)
fb={'gol-p':'gol_t','festa-p':'festa_t','chegada-l':'chegada_l','hino-l':'hino_l','gol-l':'gol_l','festa-l':'festa_l','cidade-dia-p':'c','cidade-jogo-p':'cj','cidade-tarde-p':'ct','cidade-noite-p':'cj','cidade-dia-l':'cl','cidade-jogo-l':'cl','cidade-tarde-l':'cl','cidade-noite-l':'cl','chegada-p':'chegada_t','hino-p':'hino_t'}
t=0
for n,f in fb.items():
    p=f'out/{n}.png';ok=os.path.exists(p);im=Image.open(p if ok else f'out/{f}.png').convert('RGB');o=f'{D}/{n}.webp';im.save(o,quality=74,method=6);t+=os.path.getsize(o)
    if not ok: print('provisória',n)
print('total KB',t//1024)
