# Fotos da tela inicial nova

Cenas próprias feitas em Blender (Cycles), coloridas. O cachecol é preto e branco; em clube colorido o CSS pinta as listras pretas usando `cachecol.webp` como máscara.

1. `pip install bpy numpy pillow` (bpy 5.3.1, Python 3.13) e `mkdir -p out` nesta pasta.
2. `python3 est.py tunel 720 960 48 out/tun.png`, `python3 mic.py 1280 720 56 out/mic.png`, `python3 mesa.py 720 900 56 out/mesa.png`, `python3 cachecol.py 720 900 8 out/scarf.png`.
3. `python3 towebp.py` grava em `src/assets/console` (cerca de 110 KB no total).
