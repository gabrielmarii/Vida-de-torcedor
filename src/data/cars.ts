// Carros e motos reais do mercado brasileiro. As marcas e modelos são reais,
// mas TODOS os preços, consumos e valores de tabela são simulados pelo jogo
// (inspirados no mercado de 2026, sem integração com FIPE, Detran ou seguradoras).

export type CarSegment = 'compacto' | 'hatch' | 'sedan' | 'suv' | 'picape' | 'moto' | 'classico' | 'van' | 'esportivo';
export type CarFuel = 'flex' | 'diesel' | 'eletrico';

export interface CarModel {
  id: string;
  brand: string;
  name: string;
  /** versão de referência */
  version: string;
  segment: CarSegment;
  fuel: CarFuel;
  /** preço 0 km simulado (tabela do jogo, ano corrente) */
  price: number;
  /** km/L na gasolina (flex), no diesel, ou km/kWh (elétrico) — uso misto */
  kmPerL: number;
  /** tanque em litros (ou bateria em kWh) */
  tank: number;
  seats: number;
  /** desvalorização anual depois do 1º ano (0.92 = perde 8% ao ano) */
  keep: number;
  /** risco de roubo (1 = média) — encarece o seguro */
  theft: number;
  /** preço de um jogo de pneus */
  tires: number;
  /** revisão na concessionária (média) */
  service: number;
  /** ainda vendido 0 km? (false = só usado) */
  onSale: boolean;
  /** primeiro e último ano-modelo no mercado de usados */
  years: [number, number];
  emoji: string;
}

const m = (x: Omit<CarModel, 'onSale' | 'emoji'> & { onSale?: boolean; emoji?: string }): CarModel => ({
  onSale: true,
  emoji: x.segment === 'moto' ? '🏍️' : x.segment === 'picape' ? '🛻' : x.segment === 'van' ? '🚐' : x.segment === 'esportivo' ? '🏎️' : x.segment === 'classico' ? '🚙' : x.segment === 'suv' ? '🚙' : '🚗',
  ...x,
});

export const CAR_MODELS: CarModel[] = [
  // ---------- Motos ----------
  m({ id: 'honda-biz', brand: 'Honda', name: 'Biz 125', version: 'ES', segment: 'moto', fuel: 'flex', price: 15990, kmPerL: 42, tank: 5.1, seats: 2, keep: 0.93, theft: 1.6, tires: 420, service: 290, years: [2012, 2026] }),
  m({ id: 'honda-cg160', brand: 'Honda', name: 'CG 160', version: 'Fan', segment: 'moto', fuel: 'flex', price: 18490, kmPerL: 38, tank: 14, seats: 2, keep: 0.94, theft: 2.0, tires: 480, service: 320, years: [2016, 2026] }),
  m({ id: 'yamaha-fazer250', brand: 'Yamaha', name: 'Fazer FZ25', version: 'ABS', segment: 'moto', fuel: 'flex', price: 25990, kmPerL: 31, tank: 14, seats: 2, keep: 0.92, theft: 1.7, tires: 720, service: 420, years: [2018, 2026] }),
  m({ id: 'honda-xre300', brand: 'Honda', name: 'XRE 300 Sahara', version: 'Adventure', segment: 'moto', fuel: 'flex', price: 33490, kmPerL: 28, tank: 13.8, seats: 2, keep: 0.93, theft: 1.5, tires: 950, service: 480, years: [2017, 2026] }),
  // ---------- Compactos ----------
  m({ id: 'fiat-uno', brand: 'Fiat', name: 'Uno', version: 'Attractive 1.0', segment: 'compacto', fuel: 'flex', price: 74000, kmPerL: 12.6, tank: 48, seats: 5, keep: 0.93, theft: 1.3, tires: 1500, service: 620, onSale: false, years: [2011, 2021] }),
  m({ id: 'fiat-mobi', brand: 'Fiat', name: 'Mobi', version: 'Like 1.0', segment: 'compacto', fuel: 'flex', price: 76990, kmPerL: 13.5, tank: 47, seats: 5, keep: 0.92, theft: 1.1, tires: 1500, service: 640, years: [2017, 2026] }),
  m({ id: 'renault-kwid', brand: 'Renault', name: 'Kwid', version: 'Zen 1.0', segment: 'compacto', fuel: 'flex', price: 74990, kmPerL: 14.0, tank: 38, seats: 5, keep: 0.9, theft: 0.9, tires: 1400, service: 600, years: [2018, 2026] }),
  m({ id: 'vw-gol', brand: 'Volkswagen', name: 'Gol', version: '1.0 MPI', segment: 'compacto', fuel: 'flex', price: 79000, kmPerL: 12.9, tank: 55, seats: 5, keep: 0.93, theft: 1.6, tires: 1600, service: 680, onSale: false, years: [2010, 2023] }),
  // ---------- Hatches ----------
  m({ id: 'fiat-argo', brand: 'Fiat', name: 'Argo', version: 'Drive 1.0', segment: 'hatch', fuel: 'flex', price: 89990, kmPerL: 13.3, tank: 48, seats: 5, keep: 0.91, theft: 1.0, tires: 1700, service: 690, years: [2018, 2026] }),
  m({ id: 'vw-polo', brand: 'Volkswagen', name: 'Polo', version: 'Track 1.0', segment: 'hatch', fuel: 'flex', price: 89990, kmPerL: 13.4, tank: 52, seats: 5, keep: 0.92, theft: 1.4, tires: 1800, service: 740, years: [2018, 2026] }),
  m({ id: 'chevrolet-onix', brand: 'Chevrolet', name: 'Onix', version: 'LT 1.0', segment: 'hatch', fuel: 'flex', price: 97990, kmPerL: 13.6, tank: 44, seats: 5, keep: 0.92, theft: 1.7, tires: 1800, service: 720, years: [2013, 2026] }),
  m({ id: 'hyundai-hb20', brand: 'Hyundai', name: 'HB20', version: 'Comfort 1.0', segment: 'hatch', fuel: 'flex', price: 95490, kmPerL: 13.2, tank: 50, seats: 5, keep: 0.92, theft: 1.6, tires: 1800, service: 700, years: [2013, 2026] }),
  m({ id: 'byd-dolphin-mini', brand: 'BYD', name: 'Dolphin Mini', version: 'GS (elétrico)', segment: 'hatch', fuel: 'eletrico', price: 119990, kmPerL: 7.4, tank: 38, seats: 4, keep: 0.88, theft: 0.8, tires: 2100, service: 450, years: [2024, 2026] }),
  // ---------- Sedãs ----------
  m({ id: 'fiat-cronos', brand: 'Fiat', name: 'Cronos', version: 'Drive 1.3', segment: 'sedan', fuel: 'flex', price: 104990, kmPerL: 12.5, tank: 48, seats: 5, keep: 0.9, theft: 0.9, tires: 1900, service: 760, years: [2019, 2026] }),
  m({ id: 'chevrolet-onix-plus', brand: 'Chevrolet', name: 'Onix Plus', version: 'LT 1.0 Turbo', segment: 'sedan', fuel: 'flex', price: 116490, kmPerL: 13.4, tank: 44, seats: 5, keep: 0.91, theft: 1.5, tires: 1900, service: 780, years: [2020, 2026] }),
  m({ id: 'vw-virtus', brand: 'Volkswagen', name: 'Virtus', version: 'TSI', segment: 'sedan', fuel: 'flex', price: 129990, kmPerL: 12.9, tank: 52, seats: 5, keep: 0.91, theft: 1.0, tires: 2100, service: 850, years: [2018, 2026] }),
  m({ id: 'honda-city', brand: 'Honda', name: 'City', version: 'EXL 1.5', segment: 'sedan', fuel: 'flex', price: 139900, kmPerL: 12.8, tank: 44, seats: 5, keep: 0.93, theft: 1.0, tires: 2200, service: 900, years: [2015, 2026] }),
  m({ id: 'toyota-corolla', brand: 'Toyota', name: 'Corolla', version: 'XEi 2.0', segment: 'sedan', fuel: 'flex', price: 179990, kmPerL: 11.6, tank: 50, seats: 5, keep: 0.94, theft: 1.3, tires: 2600, service: 980, years: [2012, 2026] }),
  // ---------- SUVs ----------
  m({ id: 'fiat-pulse', brand: 'Fiat', name: 'Pulse', version: 'Drive 1.3', segment: 'suv', fuel: 'flex', price: 109990, kmPerL: 12.3, tank: 47, seats: 5, keep: 0.9, theft: 0.9, tires: 2200, service: 790, years: [2022, 2026] }),
  m({ id: 'vw-tcross', brand: 'Volkswagen', name: 'T-Cross', version: '200 TSI', segment: 'suv', fuel: 'flex', price: 139990, kmPerL: 12.0, tank: 52, seats: 5, keep: 0.92, theft: 1.1, tires: 2500, service: 900, years: [2020, 2026] }),
  m({ id: 'hyundai-creta', brand: 'Hyundai', name: 'Creta', version: 'Comfort 1.0 Turbo', segment: 'suv', fuel: 'flex', price: 144990, kmPerL: 11.8, tank: 50, seats: 5, keep: 0.92, theft: 1.3, tires: 2500, service: 880, years: [2017, 2026] }),
  m({ id: 'jeep-renegade', brand: 'Jeep', name: 'Renegade', version: 'Longitude 1.3 T270', segment: 'suv', fuel: 'flex', price: 149990, kmPerL: 11.0, tank: 55, seats: 5, keep: 0.89, theft: 1.2, tires: 2700, service: 980, years: [2016, 2026] }),
  m({ id: 'jeep-compass', brand: 'Jeep', name: 'Compass', version: 'Longitude T270', segment: 'suv', fuel: 'flex', price: 199990, kmPerL: 10.5, tank: 60, seats: 5, keep: 0.9, theft: 1.3, tires: 3200, service: 1150, years: [2017, 2026] }),
  m({ id: 'toyota-corolla-cross', brand: 'Toyota', name: 'Corolla Cross', version: 'XRE 2.0', segment: 'suv', fuel: 'flex', price: 199990, kmPerL: 11.2, tank: 47, seats: 5, keep: 0.94, theft: 1.2, tires: 3000, service: 1050, years: [2022, 2026] }),
  // ---------- Picapes ----------
  m({ id: 'fiat-strada', brand: 'Fiat', name: 'Strada', version: 'Freedom 1.3 CD', segment: 'picape', fuel: 'flex', price: 114990, kmPerL: 12.2, tank: 55, seats: 5, keep: 0.95, theft: 1.4, tires: 2100, service: 820, years: [2014, 2026] }),
  m({ id: 'toyota-hilux', brand: 'Toyota', name: 'Hilux', version: 'SRV 2.8 Diesel 4x4', segment: 'picape', fuel: 'diesel', price: 289990, kmPerL: 10.2, tank: 80, seats: 5, keep: 0.95, theft: 1.8, tires: 4200, service: 1400, years: [2012, 2026] }),
  // ---------- Mais motos ----------
  m({ id: 'honda-pop110', brand: 'Honda', name: 'Pop 110i', version: 'ES', segment: 'moto', fuel: 'flex', price: 12990, kmPerL: 47, tank: 4.2, seats: 2, keep: 0.93, theft: 1.5, tires: 380, service: 250, years: [2016, 2026] }),
  m({ id: 'honda-bros160', brand: 'Honda', name: 'NXR 160 Bros', version: 'ESDD', segment: 'moto', fuel: 'flex', price: 21990, kmPerL: 35, tank: 12.5, seats: 2, keep: 0.93, theft: 1.8, tires: 560, service: 350, years: [2015, 2026] }),
  m({ id: 'yamaha-factor150', brand: 'Yamaha', name: 'Factor 150', version: 'UBS', segment: 'moto', fuel: 'flex', price: 16990, kmPerL: 41, tank: 12, seats: 2, keep: 0.93, theft: 1.5, tires: 440, service: 290, years: [2016, 2026] }),
  m({ id: 'yamaha-nmax160', brand: 'Yamaha', name: 'NMAX 160', version: 'ABS (scooter)', segment: 'moto', fuel: 'flex', price: 22990, kmPerL: 40, tank: 7.1, seats: 2, keep: 0.92, theft: 1.2, tires: 600, service: 360, years: [2017, 2026] }),
  m({ id: 'honda-cb300f', brand: 'Honda', name: 'CB 300F Twister', version: 'ABS', segment: 'moto', fuel: 'flex', price: 28990, kmPerL: 29, tank: 15.6, seats: 2, keep: 0.93, theft: 1.4, tires: 880, service: 450, years: [2022, 2026] }),
  m({ id: 'honda-cb500x', brand: 'Honda', name: 'CB 500X', version: 'Adventure', segment: 'moto', fuel: 'flex', price: 49900, kmPerL: 24, tank: 17.5, seats: 2, keep: 0.93, theft: 1.2, tires: 1300, service: 720, years: [2014, 2026] }),
  m({ id: 'bmw-g310gs', brand: 'BMW', name: 'G 310 GS', version: 'Adventure', segment: 'moto', fuel: 'flex', price: 38900, kmPerL: 27, tank: 11, seats: 2, keep: 0.91, theft: 1.0, tires: 1100, service: 780, years: [2018, 2026] }),
  m({ id: 'royal-meteor350', brand: 'Royal Enfield', name: 'Meteor 350', version: 'Fireball (custom)', segment: 'moto', fuel: 'flex', price: 26990, kmPerL: 30, tank: 15, seats: 2, keep: 0.92, theft: 0.9, tires: 780, service: 480, years: [2021, 2026] }),
  m({ id: 'harley-street750', brand: 'Harley-Davidson', name: 'Street 750', version: 'Custom', segment: 'moto', fuel: 'flex', price: 59900, kmPerL: 20, tank: 13.1, seats: 2, keep: 0.9, theft: 1.1, tires: 1500, service: 1100, onSale: false, years: [2015, 2021] }),
  m({ id: 'bmw-r1250gs', brand: 'BMW', name: 'R 1250 GS', version: 'Premium', segment: 'moto', fuel: 'flex', price: 119900, kmPerL: 17, tank: 20, seats: 2, keep: 0.93, theft: 1.3, tires: 2600, service: 1800, years: [2019, 2026] }),
  m({ id: 'yamaha-xtz150', brand: 'Yamaha', name: 'XTZ 150 Crosser', version: 'Z', segment: 'moto', fuel: 'flex', price: 20490, kmPerL: 36, tank: 11.5, seats: 2, keep: 0.93, theft: 1.7, tires: 540, service: 340, years: [2014, 2026] }),
  m({ id: 'eletrica-shineray', brand: 'Voltz', name: 'EV1', version: 'Sport (moto elétrica)', segment: 'moto', fuel: 'eletrico', price: 19990, kmPerL: 60, tank: 3, seats: 2, keep: 0.88, theft: 0.8, tires: 520, service: 180, years: [2022, 2026] }),
  // ---------- Mais compactos e hatches ----------
  m({ id: 'citroen-c3', brand: 'Citroën', name: 'C3', version: 'Live 1.0', segment: 'compacto', fuel: 'flex', price: 79990, kmPerL: 13.4, tank: 47, seats: 5, keep: 0.89, theft: 0.8, tires: 1500, service: 640, years: [2022, 2026] }),
  m({ id: 'peugeot-208', brand: 'Peugeot', name: '208', version: 'Like 1.0', segment: 'hatch', fuel: 'flex', price: 94990, kmPerL: 13.0, tank: 47, seats: 5, keep: 0.89, theft: 0.8, tires: 1800, service: 760, years: [2021, 2026] }),
  m({ id: 'renault-sandero', brand: 'Renault', name: 'Sandero', version: 'Zen 1.0', segment: 'hatch', fuel: 'flex', price: 78990, kmPerL: 13.5, tank: 50, seats: 5, keep: 0.9, theft: 1.0, tires: 1500, service: 640, onSale: false, years: [2010, 2024] }),
  m({ id: 'ford-ka', brand: 'Ford', name: 'Ka', version: 'SE 1.0', segment: 'hatch', fuel: 'flex', price: 69990, kmPerL: 13.9, tank: 51, seats: 5, keep: 0.89, theft: 1.2, tires: 1400, service: 620, onSale: false, years: [2015, 2021] }),
  m({ id: 'toyota-yaris', brand: 'Toyota', name: 'Yaris', version: 'XL 1.3', segment: 'hatch', fuel: 'flex', price: 99990, kmPerL: 13.1, tank: 44, seats: 5, keep: 0.94, theft: 0.9, tires: 1900, service: 800, years: [2018, 2026] }),
  m({ id: 'honda-fit', brand: 'Honda', name: 'Fit', version: 'EX 1.5', segment: 'hatch', fuel: 'flex', price: 105000, kmPerL: 12.6, tank: 45, seats: 5, keep: 0.93, theft: 1.0, tires: 1900, service: 850, onSale: false, years: [2010, 2021] }),
  m({ id: 'gwm-ora03', brand: 'GWM', name: 'Ora 03', version: 'Skin (elétrico)', segment: 'hatch', fuel: 'eletrico', price: 169990, kmPerL: 6.6, tank: 48, seats: 5, keep: 0.86, theft: 0.7, tires: 2400, service: 520, years: [2023, 2026] }),
  m({ id: 'renault-kwid-etech', brand: 'Renault', name: 'Kwid E-Tech', version: 'Zen (elétrico)', segment: 'compacto', fuel: 'eletrico', price: 99990, kmPerL: 8.3, tank: 26.8, seats: 4, keep: 0.87, theft: 0.7, tires: 1400, service: 380, years: [2023, 2026] }),
  // ---------- Mais sedãs, SUVs e picapes ----------
  m({ id: 'byd-seal', brand: 'BYD', name: 'Seal', version: 'Dynamic (elétrico)', segment: 'sedan', fuel: 'eletrico', price: 289990, kmPerL: 6.2, tank: 82, seats: 5, keep: 0.86, theft: 0.9, tires: 3000, service: 620, years: [2024, 2026] }),
  m({ id: 'byd-dolphin', brand: 'BYD', name: 'Dolphin', version: 'GS (elétrico)', segment: 'hatch', fuel: 'eletrico', price: 149990, kmPerL: 7.0, tank: 60, seats: 5, keep: 0.87, theft: 0.8, tires: 2200, service: 480, years: [2023, 2026] }),
  m({ id: 'byd-song-plus', brand: 'BYD', name: 'Song Plus', version: 'Premium (híbrido)', segment: 'suv', fuel: 'flex', price: 249990, kmPerL: 16, tank: 60, seats: 5, keep: 0.88, theft: 0.9, tires: 3000, service: 900, years: [2022, 2026] }),
  m({ id: 'nissan-kicks', brand: 'Nissan', name: 'Kicks', version: 'Advance 1.6', segment: 'suv', fuel: 'flex', price: 139990, kmPerL: 12.4, tank: 41, seats: 5, keep: 0.9, theft: 1.0, tires: 2300, service: 880, years: [2017, 2026] }),
  m({ id: 'honda-hrv', brand: 'Honda', name: 'HR-V', version: 'EXL 1.5', segment: 'suv', fuel: 'flex', price: 189990, kmPerL: 11.8, tank: 50, seats: 5, keep: 0.93, theft: 1.1, tires: 2800, service: 1000, years: [2015, 2026] }),
  m({ id: 'chevrolet-s10', brand: 'Chevrolet', name: 'S10', version: 'LTZ 2.8 Diesel 4x4', segment: 'picape', fuel: 'diesel', price: 289990, kmPerL: 9.8, tank: 76, seats: 5, keep: 0.93, theft: 1.7, tires: 4000, service: 1300, years: [2012, 2026] }),
  m({ id: 'fiat-toro', brand: 'Fiat', name: 'Toro', version: 'Freedom 1.3 T270', segment: 'picape', fuel: 'flex', price: 169990, kmPerL: 11.2, tank: 60, seats: 5, keep: 0.92, theft: 1.3, tires: 2900, service: 1000, years: [2016, 2026] }),
  m({ id: 'ford-ranger', brand: 'Ford', name: 'Ranger', version: 'XLS 2.2 Diesel', segment: 'picape', fuel: 'diesel', price: 259990, kmPerL: 10.0, tank: 80, seats: 5, keep: 0.93, theft: 1.5, tires: 3900, service: 1250, years: [2012, 2026] }),
  m({ id: 'vw-saveiro', brand: 'Volkswagen', name: 'Saveiro', version: 'Robust 1.6', segment: 'picape', fuel: 'flex', price: 98990, kmPerL: 12.6, tank: 55, seats: 2, keep: 0.94, theft: 1.8, tires: 1800, service: 760, years: [2012, 2026] }),
  // ---------- Utilitários e vans ----------
  m({ id: 'fiat-fiorino', brand: 'Fiat', name: 'Fiorino', version: 'Endurance (furgão)', segment: 'van', fuel: 'flex', price: 118990, kmPerL: 11.4, tank: 50, seats: 2, keep: 0.95, theft: 1.4, tires: 2000, service: 800, years: [2014, 2026] }),
  m({ id: 'fiat-ducato', brand: 'Fiat', name: 'Ducato', version: 'Minibus 16 lugares', segment: 'van', fuel: 'diesel', price: 389990, kmPerL: 8.2, tank: 90, seats: 16, keep: 0.94, theft: 1.2, tires: 5200, service: 1700, years: [2012, 2026] }),
  m({ id: 'renault-master', brand: 'Renault', name: 'Master', version: 'Minibus 16 lugares', segment: 'van', fuel: 'diesel', price: 359990, kmPerL: 8.6, tank: 80, seats: 16, keep: 0.93, theft: 1.1, tires: 4800, service: 1600, years: [2013, 2026] }),
  m({ id: 'vw-kombi', brand: 'Volkswagen', name: 'Kombi', version: 'Last Edition', segment: 'van', fuel: 'flex', price: 138000, kmPerL: 9.5, tank: 50, seats: 9, keep: 0.985, theft: 1.9, tires: 1800, service: 760, onSale: false, years: [2005, 2014] }),
  // ---------- Esportivos e premium ----------
  m({ id: 'bmw-320i', brand: 'BMW', name: '320i', version: 'M Sport', segment: 'esportivo', fuel: 'flex', price: 329990, kmPerL: 11.0, tank: 59, seats: 5, keep: 0.89, theft: 1.2, tires: 4200, service: 2200, years: [2016, 2026] }),
  m({ id: 'ford-mustang', brand: 'Ford', name: 'Mustang', version: 'GT 5.0 V8', segment: 'esportivo', fuel: 'flex', price: 559990, kmPerL: 6.8, tank: 61, seats: 4, keep: 0.93, theft: 1.8, tires: 5500, service: 2800, years: [2015, 2026] }),
  m({ id: 'chevrolet-camaro', brand: 'Chevrolet', name: 'Camaro', version: 'SS 6.2 V8', segment: 'esportivo', fuel: 'flex', price: 459990, kmPerL: 6.5, tank: 72, seats: 4, keep: 0.92, theft: 1.9, tires: 5200, service: 2600, onSale: false, years: [2012, 2023] }),
  m({ id: 'porsche-911', brand: 'Porsche', name: '911', version: 'Carrera S', segment: 'esportivo', fuel: 'flex', price: 1190000, kmPerL: 8.0, tank: 64, seats: 4, keep: 0.95, theft: 1.6, tires: 9500, service: 5500, years: [2012, 2026] }),
  // ---------- Clássicos ----------
  m({ id: 'vw-fusca', brand: 'Volkswagen', name: 'Fusca', version: '1300 (clássico)', segment: 'classico', fuel: 'flex', price: 58000, kmPerL: 9.0, tank: 40, seats: 4, keep: 0.99, theft: 1.7, tires: 1200, service: 480, onSale: false, years: [1965, 1986] }),
  m({ id: 'chevrolet-opala', brand: 'Chevrolet', name: 'Opala', version: 'Comodoro (clássico)', segment: 'classico', fuel: 'flex', price: 82000, kmPerL: 6.5, tank: 70, seats: 5, keep: 0.99, theft: 1.5, tires: 1500, service: 620, onSale: false, years: [1969, 1992] }),
  m({ id: 'chevrolet-chevette', brand: 'Chevrolet', name: 'Chevette', version: 'SL (clássico)', segment: 'classico', fuel: 'flex', price: 36000, kmPerL: 10.0, tank: 50, seats: 5, keep: 0.99, theft: 1.3, tires: 1000, service: 420, onSale: false, years: [1973, 1993] }),
  m({ id: 'ford-maverick', brand: 'Ford', name: 'Maverick', version: 'GT V8 (clássico)', segment: 'classico', fuel: 'flex', price: 165000, kmPerL: 5.2, tank: 62, seats: 5, keep: 0.99, theft: 1.9, tires: 1800, service: 900, onSale: false, years: [1974, 1979] }),
  m({ id: 'vw-passat', brand: 'Volkswagen', name: 'Passat', version: 'Pointer GTS (clássico)', segment: 'classico', fuel: 'flex', price: 48000, kmPerL: 9.5, tank: 55, seats: 5, keep: 0.99, theft: 1.4, tires: 1100, service: 520, onSale: false, years: [1974, 1988] }),
  m({ id: 'puma-gte', brand: 'Puma', name: 'GTE', version: 'Esportivo nacional (clássico)', segment: 'classico', fuel: 'flex', price: 95000, kmPerL: 9.0, tank: 48, seats: 2, keep: 0.99, theft: 1.2, tires: 1300, service: 700, onSale: false, years: [1970, 1985] }),
];

export const carModel = (id: string) => CAR_MODELS.find((x) => x.id === id);

export const SEGMENT_LABEL: Record<CarSegment, string> = {
  compacto: 'Compacto', hatch: 'Hatch', sedan: 'Sedã', suv: 'SUV', picape: 'Picape', moto: 'Moto', classico: 'Clássico', van: 'Van/Utilitário', esportivo: 'Esportivo',
};

/** Modelos antigos do jogo (antes da garagem) → modelos reais. */
export const LEGACY_CAR: Record<string, { id: string; year: number }> = {
  'popular-usado': { id: 'fiat-uno', year: 2014 },
  popular: { id: 'hyundai-hb20', year: 2021 },
  sedan: { id: 'vw-virtus', year: 2023 },
  suv: { id: 'vw-tcross', year: 0 }, // 0 = ano do jogo
};

export const CAR_COLORS = ['Branco', 'Prata', 'Preto', 'Cinza', 'Vermelho', 'Azul', 'Bege'];

// ---------- Combustível (preços simulados) ----------

export type FuelKind = 'gasolina' | 'etanol' | 'diesel' | 'eletrico';

/** Preço base do litro (ou kWh em eletroposto) — antes do fator do estado e da semana. */
export const FUEL_BASE: Record<FuelKind, number> = { gasolina: 6.29, etanol: 4.19, diesel: 6.09, eletrico: 2.2 };
/** kWh da tomada de casa (recarga noturna). */
export const HOME_KWH = 0.95;
/** Etanol rende ~70% da gasolina. */
export const ETANOL_YIELD = 0.7;

/** Etanol é mais barato perto das usinas (SP, GO, MG, MT, MS, PR) e caro no Norte/Nordeste. */
export const ETANOL_STATE: Record<string, number> = { SP: 0.93, GO: 0.95, MT: 0.95, MS: 0.97, MG: 0.98, PR: 0.99 };
export const FUEL_STATE: Record<string, number> = { SP: 0.98, RJ: 1.03, AC: 1.12, AM: 1.06, RO: 1.06, RR: 1.05, PA: 1.03, TO: 1.03, DF: 1.01, BA: 1.0 };

// ---------- Impostos e taxas (alíquotas reais por estado; valores simulados) ----------

/** Alíquota do IPVA para carros por estado (motos pagam metade, mínimo 1%). */
export const IPVA_RATE: Record<string, number> = {
  SP: 0.04, RJ: 0.04, MG: 0.04, PR: 0.019, RS: 0.03, SC: 0.02, BA: 0.025, DF: 0.035, GO: 0.0375, PE: 0.024, CE: 0.03, ES: 0.02,
  AM: 0.03, PA: 0.025, MT: 0.03, MS: 0.03, PB: 0.025, RN: 0.03, AL: 0.03, SE: 0.025, PI: 0.025, MA: 0.025, TO: 0.02, RO: 0.03, AC: 0.02, RR: 0.03, AP: 0.03,
};
export const ipvaRate = (state: string, segment: CarSegment) => {
  const base = IPVA_RATE[state] ?? 0.03;
  if (segment === 'classico') return Math.max(0.005, base * 0.15); // veículo antigo: quase isento
  return segment === 'moto' ? Math.max(0.01, base / 2) : base;
};

/** Taxa de licenciamento anual (CRLV-e) — simulada. */
export const LICENSING_FEE = 160;

/** Mês do licenciamento pelo final da placa (calendário no estilo de SP). */
export const LICENSING_MONTH: Record<string, number> = { '1': 7, '2': 7, '3': 8, '4': 8, '5': 9, '6': 9, '7': 10, '8': 10, '9': 11, '0': 12 };

/** Rodízio municipal de São Paulo (dia da semana pelo final da placa; 1 = segunda). */
export const RODIZIO_DAY: Record<string, number> = { '1': 1, '2': 1, '3': 2, '4': 2, '5': 3, '6': 3, '7': 4, '8': 4, '9': 5, '0': 5 };

// ---------- Multas (valores e pontos do CTB; frequência simulada) ----------

export type FineLevel = 'leve' | 'media' | 'grave' | 'gravissima';
export interface Infraction {
  id: string;
  desc: string;
  level: FineLevel;
  value: number;
  points: number;
  /** suspende a CNH direto (sem somar pontos) */
  suspends?: boolean;
  /** onde acontece */
  where: ('cidade' | 'estrada')[];
  /** peso do sorteio */
  weight: number;
}

export const INFRACTIONS: Infraction[] = [
  { id: 'vel20', desc: 'Velocidade até 20% acima do limite (radar)', level: 'media', value: 130.16, points: 4, where: ['cidade', 'estrada'], weight: 10 },
  { id: 'vel50', desc: 'Velocidade de 20% a 50% acima do limite (radar)', level: 'grave', value: 195.23, points: 5, where: ['estrada', 'cidade'], weight: 4 },
  { id: 'vel50mais', desc: 'Velocidade mais de 50% acima do limite', level: 'gravissima', value: 880.41, points: 7, suspends: true, where: ['estrada'], weight: 0.7 },
  { id: 'celular', desc: 'Dirigir segurando o celular', level: 'gravissima', value: 293.47, points: 7, where: ['cidade', 'estrada'], weight: 2 },
  { id: 'sinal', desc: 'Avançar o sinal vermelho', level: 'gravissima', value: 293.47, points: 7, where: ['cidade'], weight: 2.5 },
  { id: 'estacionar', desc: 'Estacionar em local proibido', level: 'media', value: 130.16, points: 4, where: ['cidade'], weight: 5 },
  { id: 'zona-azul', desc: 'Estacionar sem cartão de Zona Azul', level: 'grave', value: 195.23, points: 5, where: ['cidade'], weight: 3 },
  { id: 'cinto', desc: 'Sem cinto de segurança', level: 'grave', value: 195.23, points: 5, where: ['cidade', 'estrada'], weight: 1.5 },
  { id: 'faixa-onibus', desc: 'Andar na faixa exclusiva de ônibus', level: 'gravissima', value: 293.47, points: 7, where: ['cidade'], weight: 1.2 },
  { id: 'farol', desc: 'Farol apagado na rodovia durante o dia', level: 'media', value: 130.16, points: 4, where: ['estrada'], weight: 2 },
  { id: 'ultrapassagem', desc: 'Ultrapassagem em faixa contínua', level: 'gravissima', value: 1467.35, points: 7, where: ['estrada'], weight: 0.6 },
  { id: 'free-flow', desc: 'Passar no pedágio free flow sem pagar em 30 dias', level: 'grave', value: 195.23, points: 5, where: ['estrada'], weight: 0 },
  { id: 'rodizio', desc: 'Desrespeitar o rodízio municipal', level: 'media', value: 130.16, points: 4, where: ['cidade'], weight: 0 },
  { id: 'licenciamento', desc: 'Conduzir veículo sem licenciamento', level: 'gravissima', value: 293.47, points: 7, where: ['cidade', 'estrada'], weight: 0 },
];
export const infraction = (id: string) => INFRACTIONS.find((x) => x.id === id)!;

// ---------- Seguro (seguradoras reais; preços simulados) ----------

export interface Insurer { id: string; name: string; factor: number; color: string; perk: string }
export const INSURERS: Insurer[] = [
  { id: 'porto', name: 'Porto Seguro', factor: 1.08, color: '#0a3d91', perk: 'Guincho ilimitado e carro reserva de 15 dias' },
  { id: 'azul', name: 'Azul Seguros', factor: 0.9, color: '#1aa0e0', perk: 'Mais barata, guincho até 400 km' },
  { id: 'allianz', name: 'Allianz', factor: 1.0, color: '#003781', perk: 'Franquia reduzida em vidros e faróis' },
  { id: 'tokio', name: 'Tokio Marine', factor: 0.97, color: '#d4001a', perk: 'Desconto para quem roda pouco' },
];

export type Coverage = 'completo' | 'roubo' | 'terceiros';
export const COVERAGE: Record<Coverage, { label: string; desc: string; mult: number }> = {
  completo: { label: 'Completo', desc: 'Colisão, roubo/furto, terceiros, guincho e carro reserva', mult: 1 },
  roubo: { label: 'Roubo e furto', desc: 'Só roubo/furto (paga a tabela) + guincho', mult: 0.42 },
  terceiros: { label: 'Só terceiros', desc: 'Danos que você causar a outros carros (até R$ 100 mil)', mult: 0.22 },
};

// ---------- Oficina ----------

export interface ServiceDef { id: string; label: string; emoji: string; desc: string; minutes: number }
export const SERVICES: ServiceDef[] = [
  { id: 'revisao', label: 'Revisão completa', emoji: '🔧', desc: 'Óleo, filtros, freios e checagem geral (a cada 10.000 km ou 12 meses)', minutes: 180 },
  { id: 'oleo', label: 'Troca de óleo e filtro', emoji: '🛢️', desc: 'Rápida e barata; segura o desgaste do motor', minutes: 45 },
  { id: 'pneus', label: 'Jogo de pneus novos', emoji: '🛞', desc: 'Pneu careca derrapa, fura e reprova na blitz', minutes: 90 },
  { id: 'alinhamento', label: 'Alinhamento e balanceamento', emoji: '📐', desc: 'Pneu dura mais e o carro para de puxar', minutes: 45 },
  { id: 'funilaria', label: 'Funilaria e pintura', emoji: '🎨', desc: 'Some com os amassados (valoriza na venda)', minutes: 480 },
  { id: 'lavagem', label: 'Lavagem completa', emoji: '🧽', desc: 'Carro limpo, motorista feliz', minutes: 60 },
];

// ---------- Tag de pedágio (empresas reais; mensalidade simulada) ----------

export interface TollTag { id: string; name: string; monthly: number; off: number }
export const TOLL_TAGS: TollTag[] = [
  { id: 'semparar', name: 'Sem Parar', monthly: 29.9, off: 0.05 },
  { id: 'conectcar', name: 'ConectCar', monthly: 16.9, off: 0.05 },
  { id: 'veloe', name: 'Veloe', monthly: 12.9, off: 0.05 },
];
