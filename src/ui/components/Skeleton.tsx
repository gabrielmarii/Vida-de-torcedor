/** Esqueleto de carregamento: aparece enquanto uma tela pesada abre (formato parecido com o conteúdo). */
export function Skeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="stack skel" aria-busy="true" aria-label="Carregando">
      <div className="skel-hero"><i className="skel-b skel-circle" /><div className="grow"><i className="skel-b" style={{ width: '60%', height: 22 }} /><i className="skel-b" style={{ width: '38%', marginTop: 10 }} /></div></div>
      <div className="skel-tabs"><i className="skel-b" /><i className="skel-b" /><i className="skel-b" /></div>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="skel-card">
          <i className="skel-b" style={{ width: '42%', height: 16 }} />
          <i className="skel-b" style={{ width: '92%' }} />
          <i className="skel-b" style={{ width: `${70 - i * 8}%` }} />
        </div>
      ))}
    </div>
  );
}
