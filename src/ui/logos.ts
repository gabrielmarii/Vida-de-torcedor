// Registro central de logos reais (escudos, emissoras, companhias aéreas,
// viações e locadoras). Os arquivos ficam empacotados em src/assets/logos
// (funciona offline no APK) e cada um só é baixado quando aparece na tela.
//
// Competições: src/assets/logos/comp/<Fixture.comp>.webp.
//
// Logos são marcas registradas dos seus donos; aqui servem apenas para
// identificar clubes e empresas reais no jogo. Quando faltar um arquivo,
// os componentes caem no visual estilizado (sigla + cores).
// Fontes e lista do que ficou de fora: docs/logos.md.

export type BrandKind = 'tv' | 'air' | 'bus' | 'car' | 'comp';

type UrlMap = Record<string, string>;

/** "../assets/logos/clubs/corinthians.svg" -> "corinthians" */
const byName = (files: Record<string, unknown>): UrlMap =>
  Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.(svg|webp|png)$/, ''), url as string]));

const glob = {
  clubs: byName(import.meta.glob('../assets/logos/clubs/*.{svg,webp}', { eager: true, query: '?url', import: 'default' })),
  tv: byName(import.meta.glob('../assets/logos/tv/*.{svg,webp}', { eager: true, query: '?url', import: 'default' })),
  air: byName(import.meta.glob('../assets/logos/air/*.{svg,webp}', { eager: true, query: '?url', import: 'default' })),
  bus: byName(import.meta.glob('../assets/logos/bus/*.{svg,webp}', { eager: true, query: '?url', import: 'default' })),
  car: byName(import.meta.glob('../assets/logos/car/*.{svg,webp}', { eager: true, query: '?url', import: 'default' })),
  comp: byName(import.meta.glob('../assets/logos/comp/*.{svg,webp}', { eager: true, query: '?url', import: 'default' })),
};

/** Nome da transmissão (como aparece em Fixture.broadcast) -> arquivo da emissora. */
const TV_FILE: Record<string, string> = {
  Globo: 'globo',
  SporTV: 'sportv',
  Premiere: 'premiere',
  CazéTV: 'cazetv',
  Record: 'record',
  ESPN: 'espn',
  'Disney+': 'disney-plus',
  'Paramount+': 'paramount-plus',
  'Amazon Prime Video': 'prime-video',
  'Prime Video': 'prime-video',
  DAZN: 'dazn',
};

/** Logo da competição (id = Fixture.comp: brasileirao, serie-b, copa, libertadores...). Estaduais: passe a UF em `group` (só o Paulistão tem logo). */
export const compLogo = (comp: string, group?: string): string | undefined =>
  comp === 'estadual' ? (group ? glob.comp[`estadual-${group.toLowerCase()}`] : undefined) : glob.comp[comp];

/** Escudo real do clube (URL) ou undefined para usar o estilizado. */
export const clubLogo = (clubId: string): string | undefined => glob.clubs[clubId] ?? glob.clubs[clubId.replace(/-(sub20|sub17|fem)$/, '')];

/**
 * Logo de uma empresa/emissora. `key` é o id da empresa (companies.ts/rentals.ts)
 * ou, para TV, o nome da transmissão.
 */
export function brandLogo(kind: BrandKind, key: string): string | undefined {
  if (kind === 'tv') return glob.tv[TV_FILE[key] ?? key];
  return glob[kind][key];
}

/** Quantos logos reais existem por categoria (usado em testes e na tela Sobre). */
export const logoCount = () => ({
  clubs: Object.keys(glob.clubs).length,
  tv: Object.keys(glob.tv).length,
  air: Object.keys(glob.air).length,
  bus: Object.keys(glob.bus).length,
  car: Object.keys(glob.car).length,
  comp: Object.keys(glob.comp).length,
});
