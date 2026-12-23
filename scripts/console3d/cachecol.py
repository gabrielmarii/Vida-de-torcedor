s=open('mesa.py').read()
a=s.index("scarf([(.52");b=s.index("\n",a)
import re
# só o cachecol, fundo transparente: o alfa vira máscara para pintar com a cor do clube
head=s[:s.index("for k in range(16): box((3.6")]+"\n"
defs=s[s.index("def lathe("):s.index("# caneca")]+s[s.index("def scarf("):b+1]
cam=s[s.index("cam((-.03"):]
exec(compile(head+defs+"S.render.film_transparent=True;S.render.image_settings.color_mode='RGBA';world((1,1,1,1),1)\n"+cam,'m','exec'))
