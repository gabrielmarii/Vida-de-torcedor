// Títulos históricos (até 2026) dos clubes da Série A. Dados reais, conferidos em
// listas oficiais/enciclopédias; o jogo soma os títulos conquistados na partida (2027 em diante).

export type TitleKey = 'mundial' | 'intercontinental' | 'libertadores' | 'brasileirao' | 'copa' | 'sulamericana' | 'recopa' | 'supercopa' | 'serieb' | 'seriec' | 'seried' | 'nordeste' | 'verde' | 'copinha' | 'estadual' | 'copa-mundo' | 'copa-feminina' | 'copa-america' | 'olimpiadas' | 'outro';

export interface TitleInfo {
  label: string;
  /** altura relativa do troféu na prateleira */
  rank: number;
}

export const TITLE_INFO: Record<TitleKey, TitleInfo> = {
  'copa-mundo': { label: 'Copa do Mundo', rank: -4 },
  'copa-feminina': { label: 'Copa do Mundo Feminina', rank: -3 },
  olimpiadas: { label: 'Olimpíadas', rank: -2 },
  'copa-america': { label: 'Copa América', rank: -1 },
  mundial: { label: 'Mundial de Clubes', rank: 0 },
  intercontinental: { label: 'Intercontinental', rank: 1 },
  libertadores: { label: 'Libertadores', rank: 2 },
  brasileirao: { label: 'Brasileirão', rank: 3 },
  copa: { label: 'Copa do Brasil', rank: 4 },
  sulamericana: { label: 'Sul-Americana', rank: 5 },
  recopa: { label: 'Recopa', rank: 6 },
  supercopa: { label: 'Supercopa do Brasil', rank: 7 },
  serieb: { label: 'Série B', rank: 8 },
  nordeste: { label: 'Copa do Nordeste', rank: 9 },
  verde: { label: 'Copa Verde', rank: 10 },
  seriec: { label: 'Série C', rank: 11 },
  seried: { label: 'Série D', rank: 12 },
  copinha: { label: 'Copinha', rank: 13 },
  estadual: { label: 'Estadual', rank: 14 },
  /** qualquer outro campeonato (ligas da Europa, base, feminino...): o rótulo é o nome do próprio título */
  outro: { label: 'Outros campeonatos', rank: 7.5 },
};

export interface HistTitles {
  years: number[];
  /** quando a lista de anos é parcial (ex.: só o mais recente) */
  total?: number;
}
type ClubHist = Partial<Record<TitleKey, HistTitles>>;
const y = (...years: number[]): HistTitles => ({ years });

export const HIST_TITLES: Record<string, ClubHist> = {
  flamengo: {
    intercontinental: y(1981), libertadores: y(1981, 2019, 2022, 2025),
    brasileirao: y(1980, 1982, 1983, 1992, 2009, 2019, 2020, 2025, 2026),
    copa: y(1990, 2006, 2013, 2022, 2024), recopa: y(2020), supercopa: y(2020, 2021, 2025),
    estadual: y(1914, 1915, 1920, 1921, 1925, 1927, 1939, 1942, 1943, 1944, 1953, 1954, 1955, 1963, 1965, 1972, 1974, 1978, 1979, 1981, 1986, 1991, 1996, 1999, 2000, 2001, 2004, 2007, 2008, 2009, 2011, 2014, 2017, 2019, 2020, 2021, 2024, 2025, 2026),
  },
  palmeiras: {
    mundial: y(1951), libertadores: y(1999, 2020, 2021, 2026),
    brasileirao: y(1960, 1967, 1967, 1969, 1972, 1973, 1993, 1994, 2016, 2018, 2022, 2023),
    copa: y(1998, 2012, 2015, 2020), recopa: y(2022), supercopa: y(2023),
    estadual: y(1920, 1926, 1927, 1932, 1933, 1934, 1936, 1940, 1942, 1944, 1947, 1950, 1959, 1963, 1966, 1972, 1974, 1976, 1993, 1994, 1996, 2008, 2020, 2022, 2023, 2024, 2026),
  },
  corinthians: {
    mundial: y(2000, 2012), libertadores: y(2012), brasileirao: y(1990, 1998, 1999, 2005, 2011, 2015, 2017),
    copa: y(1995, 2002, 2009, 2025), recopa: y(2013), supercopa: y(1991, 2026),
    estadual: y(1914, 1916, 1922, 1923, 1924, 1928, 1929, 1930, 1937, 1938, 1939, 1941, 1951, 1952, 1954, 1977, 1979, 1982, 1983, 1988, 1995, 1997, 1999, 2001, 2003, 2009, 2013, 2017, 2018, 2019, 2025),
  },
  'sao-paulo': {
    mundial: y(2005), intercontinental: y(1992, 1993), libertadores: y(1992, 1993, 2005),
    brasileirao: y(1977, 1986, 1991, 2006, 2007, 2008), copa: y(2023), sulamericana: y(2012), recopa: y(1993, 1994), supercopa: y(2024),
    estadual: y(1931, 1943, 1945, 1946, 1948, 1949, 1953, 1957, 1970, 1971, 1975, 1980, 1981, 1985, 1987, 1989, 1991, 1992, 1998, 2000, 2005, 2021),
  },
  santos: {
    intercontinental: y(1962, 1963), libertadores: y(1962, 1963, 2011),
    brasileirao: y(1961, 1962, 1963, 1964, 1965, 1968, 2002, 2004), copa: y(2010), recopa: y(2012),
    estadual: y(1935, 1955, 1956, 1958, 1960, 1961, 1962, 1964, 1965, 1967, 1968, 1969, 1973, 1978, 1984, 2006, 2007, 2010, 2011, 2012, 2015, 2016),
  },
  gremio: {
    intercontinental: y(1983), libertadores: y(1983, 1995, 2017), brasileirao: y(1981, 1996),
    copa: y(1989, 1994, 1997, 2001, 2016), recopa: y(1996, 2018), supercopa: y(1990),
    estadual: y(1921, 1922, 1926, 1931, 1932, 1946, 1949, 1956, 1957, 1958, 1959, 1960, 1962, 1963, 1964, 1965, 1966, 1967, 1968, 1977, 1979, 1980, 1985, 1986, 1987, 1988, 1989, 1990, 1993, 1995, 1996, 1999, 2001, 2006, 2007, 2010, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2026),
  },
  internacional: {
    mundial: y(2006), libertadores: y(2006, 2010), brasileirao: y(1975, 1976, 1979), copa: y(1992), sulamericana: y(2008), recopa: y(2007, 2011),
    estadual: y(1927, 1934, 1940, 1941, 1942, 1943, 1944, 1945, 1947, 1948, 1950, 1951, 1952, 1953, 1955, 1961, 1969, 1970, 1971, 1972, 1973, 1974, 1975, 1976, 1978, 1981, 1982, 1983, 1984, 1991, 1992, 1994, 1997, 2002, 2003, 2004, 2005, 2008, 2009, 2011, 2012, 2013, 2014, 2015, 2016, 2025),
  },
  cruzeiro: {
    libertadores: y(1976, 1997), brasileirao: y(1966, 2003, 2013, 2014), copa: y(1993, 1996, 2000, 2003, 2017, 2018), recopa: y(1998),
    estadual: y(1928, 1929, 1930, 1940, 1943, 1944, 1945, 1956, 1959, 1960, 1961, 1965, 1966, 1967, 1968, 1969, 1972, 1973, 1974, 1975, 1977, 1984, 1987, 1990, 1992, 1994, 1996, 1997, 1998, 2003, 2004, 2006, 2008, 2009, 2011, 2014, 2018, 2019, 2026),
  },
  'atletico-mg': {
    libertadores: y(2013), brasileirao: y(1937, 1971, 2021), copa: y(2014, 2021), recopa: y(2014), supercopa: y(2022),
    estadual: y(1915, 1926, 1927, 1931, 1932, 1936, 1938, 1939, 1941, 1942, 1946, 1947, 1949, 1950, 1952, 1953, 1954, 1955, 1956, 1958, 1962, 1963, 1970, 1976, 1978, 1979, 1980, 1981, 1982, 1983, 1985, 1986, 1988, 1989, 1991, 1995, 1999, 2000, 2007, 2010, 2012, 2013, 2015, 2017, 2020, 2021, 2022, 2023, 2024, 2025),
  },
  fluminense: {
    libertadores: y(2023), brasileirao: y(1970, 1984, 2010, 2012), copa: y(2007), recopa: y(2024),
    estadual: y(1906, 1907, 1908, 1909, 1911, 1917, 1918, 1919, 1924, 1936, 1937, 1938, 1940, 1941, 1946, 1951, 1959, 1964, 1969, 1971, 1973, 1975, 1976, 1980, 1983, 1984, 1985, 1995, 2002, 2005, 2012, 2022, 2023),
  },
  vasco: {
    libertadores: y(1998), brasileirao: y(1974, 1989, 1997, 2000), copa: y(2011),
    estadual: y(1923, 1924, 1929, 1934, 1936, 1945, 1947, 1949, 1950, 1952, 1956, 1958, 1970, 1977, 1982, 1987, 1988, 1992, 1993, 1994, 1998, 2003, 2015, 2016),
  },
  botafogo: {
    libertadores: y(2024), brasileirao: y(1968, 1995, 2024),
    estadual: y(1907, 1910, 1912, 1930, 1932, 1933, 1934, 1935, 1948, 1957, 1961, 1962, 1967, 1968, 1989, 1990, 1997, 2006, 2010, 2013, 2018),
  },
  bahia: {
    brasileirao: y(1959, 1988),
    estadual: y(1931, 1933, 1934, 1936, 1938, 1940, 1944, 1945, 1947, 1948, 1949, 1950, 1952, 1954, 1956, 1958, 1959, 1960, 1961, 1962, 1967, 1970, 1971, 1973, 1974, 1975, 1976, 1977, 1978, 1979, 1981, 1982, 1983, 1984, 1986, 1987, 1988, 1991, 1993, 1994, 1998, 1999, 2001, 2012, 2014, 2015, 2018, 2019, 2020, 2023, 2025, 2026),
  },
  vitoria: {
    estadual: y(1908, 1909, 1953, 1955, 1957, 1964, 1965, 1972, 1980, 1985, 1989, 1990, 1992, 1995, 1996, 1997, 1999, 2000, 2002, 2003, 2004, 2005, 2007, 2008, 2009, 2010, 2013, 2016, 2017, 2024),
  },
  'athletico-pr': {
    brasileirao: y(2001), copa: y(2019), sulamericana: y(2018, 2021),
    estadual: y(1925, 1929, 1930, 1934, 1936, 1940, 1943, 1945, 1949, 1958, 1970, 1982, 1983, 1985, 1988, 1990, 1998, 2000, 2001, 2005, 2009, 2016, 2018, 2019, 2020, 2023, 2024),
  },
  coritiba: {
    brasileirao: y(1985),
    estadual: y(1916, 1927, 1931, 1933, 1935, 1939, 1941, 1942, 1946, 1947, 1951, 1952, 1954, 1956, 1957, 1959, 1960, 1968, 1969, 1971, 1972, 1973, 1974, 1975, 1976, 1978, 1979, 1986, 1989, 1999, 2003, 2004, 2008, 2010, 2011, 2012, 2013, 2017, 2022),
  },
  chapecoense: { sulamericana: y(2016), estadual: { years: [2020], total: 7 } },
  bragantino: { estadual: y(1990) },
  remo: {
    estadual: y(1913, 1914, 1915, 1916, 1917, 1918, 1919, 1924, 1925, 1926, 1930, 1933, 1936, 1940, 1949, 1950, 1952, 1953, 1954, 1960, 1964, 1968, 1973, 1974, 1975, 1977, 1978, 1979, 1986, 1989, 1990, 1991, 1993, 1994, 1995, 1996, 1997, 1999, 2003, 2004, 2007, 2008, 2014, 2015, 2018, 2019, 2022, 2025),
  },
  mirassol: {},
};
