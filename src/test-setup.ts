// Semente fixa: createGame usa Date.now() e deixava testes dependentes de sorte.
import { vi } from 'vitest';
vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
