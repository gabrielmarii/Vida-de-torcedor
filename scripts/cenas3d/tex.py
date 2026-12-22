import glob
from fontTools.ttLib import TTFont
from PIL import Image,ImageDraw,ImageFont
f=TTFont(glob.glob('../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2')[0]);f.flavor=None;f.save('tex/bc.ttf')
def sign(n,t,w,h,bg,fg,sz,sub=None):
    im=Image.new('RGBA',(w,h),bg);d=ImageDraw.Draw(im);F=ImageFont.truetype('tex/bc.ttf',sz);n!='num' and d.rounded_rectangle((8,8,w-9,h-9),18,outline=fg,width=5)
    d.text((w/2,h/2-(18 if sub else 0)),t,fill=fg,font=F,anchor='mm')
    if sub:d.text((w/2,h-42),sub,fill=fg,font=ImageFont.truetype('tex/bc.ttf',44),anchor='mm')
    im.save(f'tex/{n}.png')
sign('bar','BOTECO DO VALDIR',900,180,'#c8261c','#ffe9a8',120)
sign('merc','MERCADO',700,170,'#1d7a46','#ffffff',130)
sign('trab','ESCRITÓRIO',800,150,'#17324f','#ffffff',110)
sign('faixa','VAI CORINTHIANS',1400,200,'#f4f4f4','#0c0c0d',165)
sign('faixa2','AQUI É TIMÃO',1100,200,'#0c0c0d','#f4f4f4',165)
sign('num','12',500,500,(0,0,0,0),'#0c0c0d',470)
