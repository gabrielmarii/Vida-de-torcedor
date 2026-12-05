// Identidade visual do jogo: símbolo "Bola-batimento" (a bola de futebol
// atravessada por um batimento cardíaco = vida + futebol) e a marca escrita.
// Desenho original; não usa marca de terceiros.

export function Logo({ size = 40, title = 'Minha Vida, Meu Futebol' }: { size?: number; title?: string }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title}>
      <defs>
        <linearGradient id="lg-ball" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff7a5c" />
          <stop offset=".55" stopColor="#e2334a" />
          <stop offset="1" stopColor="#7d1534" />
        </linearGradient>
        <clipPath id="lg-clip"><circle cx="32" cy="32" r="27" /></clipPath>
      </defs>
      <circle cx="32" cy="32" r="27" fill="url(#lg-ball)" />
      {/* gomos da bola, discretos */}
      <g clipPath="url(#lg-clip)" fill="none" stroke="#fff" strokeOpacity=".2" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M32 12 l9.5 6.9 -3.6 11.2 h-11.8 l-3.6 -11.2 z" />
        <path d="M32 12 V4 M41.5 18.9 l8 -4.5 M37.9 30.1 l6 7.5 M26.1 30.1 l-6 7.5 M22.5 18.9 l-8 -4.5" />
      </g>
      <circle cx="32" cy="32" r="27" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.2" />
      {/* batimento */}
      <path d="M3 37 H17 L21.5 30 L27 47 L34 17 L40 41 L43.5 35 H61" fill="none" stroke="#fff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`wordmark wm-${size}`}>
      <span className="wm-top">Minha Vida,</span>
      <span className="wm-bottom">Meu Futebol</span>
    </span>
  );
}

export function Brand({ size = 'md', logo = 40 }: { size?: 'sm' | 'md' | 'lg'; logo?: number }) {
  return (
    <span className="brand-lockup">
      <Logo size={logo} />
      <Wordmark size={size} />
    </span>
  );
}
