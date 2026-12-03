// Camada de provedores: hoje tudo é SIMULADO localmente, mas a interface
// permite trocar por APIs reais (futebol, transporte, mapas) no futuro
// sem alterar as telas. Nenhuma integração real é feita aqui.

import { haversineKm, cityById, roadKm } from '../data/cities';
import { searchBuses, searchFlights } from '../engine/travel';
import { searchStays } from '../engine/lodging';
import type { TransportOption, Stay } from '../engine/types';

export interface TransportProvider {
  name: string;
  flights(from: string, to: string, date: number, now: number): Promise<TransportOption[]>;
  buses(from: string, to: string, date: number, now: number): Promise<TransportOption[]>;
}

export interface LodgingProvider {
  search(cityId: string, checkIn: number, checkOut: number, guests: number): Promise<Omit<Stay, 'id' | 'status'>[]>;
}

export interface MapsProvider {
  distanceKm(from: string, to: string): Promise<{ straight: number; road: number }>;
}

export interface FootballProvider {
  /** Futuro: buscar elencos/tabela reais. Hoje: o motor gera tudo. */
  name: string;
  live: boolean;
}

export const simulatedTransport: TransportProvider = {
  name: 'Simulador interno',
  flights: async (a, b, d, n) => searchFlights(a, b, d, n),
  buses: async (a, b, d, n) => searchBuses(a, b, d, n),
};

export const simulatedLodging: LodgingProvider = {
  search: async (c, i, o, g) => searchStays(c, i, o, g),
};

export const simulatedMaps: MapsProvider = {
  distanceKm: async (a, b) => ({ straight: Math.round(haversineKm(cityById(a), cityById(b))), road: roadKm(a, b) }),
};

export const simulatedFootball: FootballProvider = { name: 'Simulador interno', live: false };

export const providers = {
  transport: simulatedTransport,
  lodging: simulatedLodging,
  maps: simulatedMaps,
  football: simulatedFootball,
};
