import type { SealInfo } from '../../src/ui/contract';
import { fechaSello, corto, plural } from './format';

interface Props {
  seal: SealInfo;
  producto: string;
  version: string;
}

const VIOLETA = '#4A3AA8';
const LACRE = '#9E1B32';
const VISTO = '#23704F';

/** Texto del sello: borde, centro y descripción accesible. */
export function textosSello(seal: SealInfo, producto: string, version: string) {
  const commit = seal.deliveredCommit ? seal.deliveredCommit.slice(0, 12).toUpperCase() : null;
  const borde = `${commit ? `COMMIT ${commit}` : 'SIN COMMIT ENTREGADO'} · ${fechaSello(seal.checkedAt)} · ${`${producto} V${version}`.toUpperCase()} ·`;
  const observaciones = seal.errors + seal.warnings;
  let centro: { grande: string; rotulo: string; pie: string };
  if (seal.readyToSign) {
    centro = { grande: 'LISTA', rotulo: 'PARA FIRMAR', pie: 'aceptada' };
  } else if (seal.state === 'blocked') {
    centro = { grande: String(seal.blocking), rotulo: seal.blocking === 1 ? 'BLOQUEO' : 'BLOQUEOS', pie: 'no se puede entregar' };
  } else if (seal.state === 'observations') {
    centro = { grande: String(observaciones), rotulo: observaciones === 1 ? 'OBSERVACIÓN' : 'OBSERVACIONES', pie: 'ninguna bloquea' };
  } else {
    centro = { grande: 'LISTO', rotulo: 'PARA ENTREGAR', pie: 'sin observaciones' };
  }
  const estado = seal.readyToSign ? 'lista para firmar, con la aceptación completa' : { ready: 'listo para entregar', observations: `con ${plural(observaciones, 'observación', 'observaciones')}`, blocked: `bloqueado por ${plural(seal.blocking, 'error', 'errores')}` }[seal.state];
  const deriva = seal.sameCodeTree === false ? ', el código cambió después del commit entregado' : '';
  const etiqueta = `Sello de la entrega: ${estado}, ${commit ? `commit ${corto(seal.deliveredCommit)}` : 'sin commit entregado'}${deriva}`;
  return { borde, centro, etiqueta };
}

export function Sello({ seal, producto, version }: Props) {
  const color = seal.readyToSign ? VISTO : seal.state === 'blocked' ? LACRE : VIOLETA;
  const { borde, centro, etiqueta } = textosSello(seal, producto, version);
  const fuente = { fontFamily: 'Schibsted Grotesk, system-ui, sans-serif' };
  const grande = centro.grande.length > 3 ? 25 : 30;
  const impresion = (clase: string) => (
    <g class={clase} filter="url(#sello-tinta)" fill="none" stroke={color}>
      <circle cx="100" cy="100" r="94" stroke-width="3" />
      <circle cx="100" cy="100" r="66" stroke-width="1.6" />
      {seal.readyToSign && <circle cx="100" cy="100" r="59" stroke-width="0.9" />}
      <text fill={color} stroke="none" style={fuente} font-weight="700" font-size="12.6" letter-spacing="2.4">
        <textPath href="#sello-borde" textLength="484" lengthAdjust="spacing">{borde}</textPath>
      </text>
      <text x="100" y="88" text-anchor="middle" fill={color} stroke="none" style={fuente} font-weight="800" font-size={grande} letter-spacing="-0.5">{centro.grande}</text>
      <text x="100" y="106" text-anchor="middle" fill={color} stroke="none" style={fuente} font-weight="800" font-size="11.5" letter-spacing="1">{centro.rotulo}</text>
      <line x1="62" y1="116" x2="138" y2="116" stroke-width="1.2" />
      <text x="100" y="132" text-anchor="middle" fill={color} stroke="none" style={fuente} font-weight="600" font-size="11">{centro.pie}</text>
    </g>
  );
  return (
    <svg class="sello" viewBox="0 0 200 200" role="img" aria-label={etiqueta}>
      <defs>
        <path id="sello-borde" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        <filter id="sello-tinta" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="ruido" />
          <feColorMatrix in="ruido" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 1.45" result="huecos" />
          <feComposite in="SourceGraphic" in2="huecos" operator="in" />
        </filter>
      </defs>
      {seal.sameCodeTree === false && impresion('impresion fantasma')}
      {impresion('impresion')}
    </svg>
  );
}
