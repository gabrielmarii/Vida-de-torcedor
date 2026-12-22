# Fotos da tela inicial nova

Cenas próprias feitas em Blender (Cycles), em preto e branco: o app tinge com a cor do clube, então servem para qualquer time.

1. `pip install bpy numpy pillow` (bpy 5.3.1, Python 3.13) e `mkdir -p out` nesta pasta.
2. `python3 est.py wide 1920 1080 48 out/wide.png` (estádio), `python3 est.py tunel 720 960 64 out/tun.png`, `python3 mic.py 1280 720 72 out/mic.png`, `python3 mesa.py 720 900 72 out/mesa.png`.
3. `python3 towebp.py` grava em `src/assets/console` (cerca de 260 KB no total).
