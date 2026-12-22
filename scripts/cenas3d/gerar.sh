for k in chegada hino gol festa; do python3 cine.py $k 810 1440 20 out/${k}-p.png; done
python3 city.py dia 1000 1250 20 out/cidade-dia-p.png | tee out/pins-p; python3 city.py jogo 1000 1250 20 out/cidade-jogo-p.png
for k in chegada hino gol festa; do python3 cine.py $k 1280 640 20 out/${k}-l.png; done
python3 city.py dia 1400 700 20 out/cidade-dia-l.png | tee out/pins-l; python3 city.py jogo 1400 700 20 out/cidade-jogo-l.png
python3 city.py tarde 1000 1250 20 out/cidade-tarde-p.png; python3 city.py noite 1000 1250 20 out/cidade-noite-p.png
python3 city.py tarde 1400 700 20 out/cidade-tarde-l.png; python3 city.py noite 1400 700 20 out/cidade-noite-l.png; echo FIM
