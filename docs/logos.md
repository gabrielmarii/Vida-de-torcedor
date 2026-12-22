# Logos reais

Escudos dos clubes e logos de emissoras, companhias aéreas, viações e locadoras
ficam em `src/assets/logos/` e são registrados em `src/ui/logos.ts`.

- `clubs/<id do clube>.svg|webp` — id igual ao de `src/data/clubs.ts` e `src/data/world.ts`.
- `tv/<arquivo>.svg|webp` — nome da transmissão → arquivo em `TV_FILE` (logos.ts).
- `comp/<Fixture.comp>.webp` — brasileirao, serie-b, copa, supercopa, libertadores, sulamericana, intercontinental, mundial e `estadual-<uf>` (hoje só `estadual-sp`, Paulistão); componente `CompMark`.
- `air/`, `bus/`, `car/` — id da empresa em `companies.ts` / `rentals.ts`.

Logos de competição são WebP com fundo transparente e aparecem sem plaquinha (`.comp-plate` em identity.css); o Paulistão teve a caixa branca do patrocinador removida. Ao adicionar uma nova, recorte o fundo.

Componentes: `Crest` (escudo) e `BrandMark` (logo em plaquinha clara; `CompMark` = sem plaquinha), em
`src/ui/components/ui.tsx`. Sem arquivo, ou se a imagem falhar, voltam ao visual
estilizado (sigla + cores), que continua existindo como `StylizedCrest`.

## Marcas registradas

Todos os logos são marcas registradas dos respectivos clubes e empresas. Estão
no jogo só para identificá-los; o projeto não tem vínculo com nenhum deles.
Preços, horários e rotas continuam simulados.

## Otimização

SVG passado no SVGO (precisão 2, sem scripts). Arquivos que ficavam acima de
~20 KB foram rasterizados no Chromium e salvos em WebP (escudos com 224 px de
altura, emissoras com 120 px). Total ≈ 850 KB, empacotado no APK (funciona
offline); cada imagem só carrega quando aparece na tela.

## Fontes

O sandbox não acessa Wikimedia Commons nem os sites oficiais, então os arquivos
vieram de repositórios públicos do GitHub, conferidos um a um visualmente:

- Escudos: github.com/JoseArroyave/football-logos (`logos/<país>/`).
- Emissoras: github.com/limaalef/limaalef.github.io (`channel_logos/`);
  Disney+ de github.com/homarr-labs/dashboard-icons; DAZN do pacote
  `simple-icons` (npm).
- Companhias aéreas e locadoras: github.com/gabrielofavero/Trip-Viewer-Firebase
  (`public/assets/img/transportation/`); Aerolíneas Argentinas de
  github.com/murandido/m80.
- Viações: github.com/gustavohbz/CRUD_MVC_Viacoes (`src/public/media/Viacoes/`);
  Greyhound de github.com/detain/svg-logos.

- Competições: Brasileirão, Copa do Brasil, Libertadores, Mundial de Clubes e Paulistão enviados pelo usuário (PNG, convertidos para WebP); Série B, Sul-Americana e Intercontinental de github.com/JoseArroyave/football-logos.

## Ficaram de fora (usam o estilizado)

- Fluminense de Feira — nenhum arquivo confiável encontrado nos repositórios públicos.
- SKY Airline, Transpen, Crucero del Norte, Pluma, EGA — sem arquivo de boa
  qualidade.
- Europa: premier, laliga, calcio, bundesliga, ligue1, liga-pt, europa, conference e super-* (logos de header do Transfermarkt).
- Estaduais além do Paulistão (Carioca, Mineiro...) — sem logo ainda.
- Band — o jogo ainda não tem jogos na Band; não foi incluída.

Para adicionar um logo: coloque o arquivo com o id certo na pasta da categoria
e atualize as listas de exceção em `src/ui/__tests__/logos.test.ts`.

- Supercopa do Brasil (`comp/supercopa.webp`): montada pelo projeto a partir da foto da taça (`assets/trophies/supercopa.png`) com o nome em texto, fundo transparente; troque pelo logo oficial quando houver arquivo.

- Champions League (PR escudos): os 24 clubes europeus de `CHAMPIONS_CLUBS` agora têm escudo real, vindos de github.com/JoseArroyave/football-logos (`logos/<país>/`). Os maiores (Ajax, Roma, Porto, Benfica, Newcastle etc.) foram rasterizados em WebP 224 px.

Escudos dos clubes da Argentina e do Uruguai (liga) vêm do Transfermarkt (`images/wappen/head/<id>.png`), convertidos em WebP.
