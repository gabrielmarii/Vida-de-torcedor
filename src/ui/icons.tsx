// Ícones próprios do menu, no estilo do logo (traço arredondado + batimento).
// Desenho original; mesma interface dos ícones do lucide (size).
import { House, Phone, Plane, Shirt } from 'lucide-react';
import type { ReactNode } from 'react';

export type IconProps = { size?: number };

const mk = (name: string, body: ReactNode) => {
  const Icon = ({ size = 22 }: IconProps) => (
    <svg className={`mv-ico mv-${name}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {body}
    </svg>
  );
  Icon.displayName = `Icon_${name}`;
  return Icon;
};

const beat = (d: string) => <path className="mv-beat" d={d} strokeWidth="1.7" />;

export const IcInicio = ({ size = 22 }: IconProps) => <House className="mv-ico" size={size} strokeWidth={1.8} aria-hidden />;
export const IcCalendario = mk('calendario', <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><circle className="mv-ball" cx="12" cy="15" r="2.2" /></>);
export const IcTime = ({ size = 22 }: IconProps) => <Shirt className="mv-ico" size={size} strokeWidth={1.8} aria-hidden />;
export const IcTrabalho = mk('trabalho', <><rect x="3.5" y="8" width="17" height="11.5" rx="2.6" /><path d="M9 8V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V8" />{beat('M3.8 13.5h4l1.4-2.2 2 4.4 1.6-2.2h7.4')}</>);
export const IcSocial = mk('social', <><circle cx="9" cy="8.5" r="3.2" /><path d="M2.8 19.5c0-3.3 2.8-5.4 6.2-5.4s6.2 2.1 6.2 5.4" /><circle cx="17.2" cy="9.4" r="2.4" /><path d="M16.6 14.2c2.7-.2 4.6 1.4 4.6 4" /></>);
export const IcTelefone = ({ size = 22 }: IconProps) => <Phone className="mv-ico" size={size} strokeWidth={1.8} aria-hidden />;
export const IcViagens = ({ size = 22 }: IconProps) => <Plane className="mv-ico" size={size} strokeWidth={1.8} aria-hidden />;
export const IcFinancas = mk('financas', <><path d="M3.5 8.2A2.2 2.2 0 0 1 5.7 6H18l-1.3-2.4H6.4" /><rect x="3.5" y="6" width="17" height="14" rx="3" /><path d="M20.5 12.2h-4a1.8 1.8 0 0 0 0 3.6h4" /></>);
export const IcCompras = mk('compras', <><path d="M8.4 3.6 3.2 6.2l1.9 4 2.9-1.1V20h8V9.1l2.9 1.1 1.9-4-5.2-2.6c-.5 1.4-1.9 2.2-3.6 2.2S8.9 5 8.4 3.6z" />{beat('M9.6 14.2h1.4l.9-1.8 1.3 3.6.8-1.8h.6')}</>);
export const IcPerfil = mk('perfil', <><circle cx="12" cy="8" r="3.9" /><path d="M4.2 20.6c.4-3.9 3.7-6.4 7.8-6.4s7.4 2.5 7.8 6.4" /></>);
