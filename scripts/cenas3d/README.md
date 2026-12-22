# Cenas 3D (cidade viva e dia de jogo)

As imagens de `src/assets/cidade` são geradas por estes scripts com Blender (Cycles) e vão prontas para o app: o celular não processa 3D.

1. `pip install bpy numpy pillow fonttools brotli` (testado com bpy 5.3.1, Python 3.13).
2. Baixe o pacote CC0 *Human Base Meshes 1.4.1* em https://download.blender.org/demo/asset-bundles/human-base-meshes/ e extraia em `hbm/`.
3. Nesta pasta: `mkdir -p tex out; python3 tex.py; python3 smoke.py; for i in 0 1 2 3; do python3 people.py $i; done`
4. `bash gerar.sh` (cerca de 25 min em 4 núcleos) e `python3 towebp.py`.

- `people.py`: torcedores (12 poses). `city.py <dia|tarde|noite|jogo>`: mapa. `cine.py <chegada|hino|gol|festa>`: cenas.
- `city.py` imprime a posição de cada lugar (`PIN`), base de `PINS` em `CityMap.tsx`.
- As cores da torcida fazem parte da imagem: hoje só o Corinthians tem cenas (`CLUBS_WITH_ART` em `Cine.tsx`).
