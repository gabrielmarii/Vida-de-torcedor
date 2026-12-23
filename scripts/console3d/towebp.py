# out/*.png -> src/assets/console/*.webp
from PIL import Image,ImageEnhance
import os
H=os.path.dirname(os.path.abspath(__file__));D=os.path.join(os.environ.get('CONSOLE_OUT') or os.path.join(H,'../../src/assets/console'),'')
def go(n,size,out,sat=1.1,con=1.05,q=80):
    i=Image.open(os.path.join(H,'out',n+'.png')).convert('RGBA').resize(size,Image.LANCZOS);a=i.getchannel('A')
    c=ImageEnhance.Contrast(ImageEnhance.Color(i.convert('RGB')).enhance(sat)).enhance(con)
    if a.getextrema()[0]<255: c.putalpha(a)
    c.save(D+out,quality=q,method=6)
go('tun',(600,800),'tunel.webp',1.35,1.12);go('mesa',(640,800),'mesa.webp');go('mic',(1080,608),'microfones.webp')
# cachecol: branco com alfa, vira máscara no CSS
a=Image.open(os.path.join(H,'out/scarf.png')).convert('RGBA').getchannel('A').resize((640,800),Image.LANCZOS);w=Image.new('RGBA',(640,800),(255,255,255,0));w.putalpha(a);w.save(D+'cachecol.webp',quality=60,method=6)
print({f:os.path.getsize(D+f)//1024 for f in os.listdir(D)})
