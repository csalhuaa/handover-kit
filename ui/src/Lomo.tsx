import { useState } from 'preact/hooks';
import { useDatos } from './datos';

import { situacion, TITULO_MARCA } from './folios';
import { irA, useRuta, type Vista } from './router';
import { useMedia } from './pendientes';
import { Sello } from './Sello';

export const SECCIONES: Array<{ vista: Vista; nombre: string }> = [
  { vista: 'mesa', nombre: 'Mesa de entrega' },
  { vista: 'bandeja', nombre: 'Bandeja' },
  { vista: 'hallazgos', nombre: 'Hallazgos y pruebas' },
  { vista: 'datos', nombre: 'Datos y licencias' },
  { vista: 'evidencia', nombre: 'Evidencia visual' },
  { vista: 'acta', nombre: 'Aceptación y acta' },
];

export function Lomo({ vista }: { vista: Vista }) {
  const { state } = useDatos();
  const { params } = useRuta();
  const docActual = vista === 'expediente' ? (params.get('doc') ?? state?.folios[0]?.type) : null;
  const movil = useMedia('(max-width: 720px)');
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const desplegado = abierto ?? !movil;
  const c = state?.counts;
  const cuentas: Partial<Record<Vista, number | undefined>> = { bandeja: c?.inbox, hallazgos: c?.findingsOpen, datos: c?.dependencies, evidencia: c?.evidence };

  const pie = !state ? 'Leyendo el expediente' : state.seal.sameCodeTree === false ? 'El código cambió desde el sello' : state.seal.deliveredCommit === null ? 'Aún no hay commit entregado' : 'Sellada sobre el commit actual';

  return (
    <aside class="lomo" aria-label="Expediente">
      {state ? <Sello seal={state.seal} producto={state.product.name} version={state.product.version} /> : <div class="sello sello-vacio" aria-hidden="true" />}
      <p class="sello-pie">{pie}</p>
      <details class="indice" open={desplegado} onToggle={(e) => setAbierto((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Folios y secciones</summary>
        {state && (
          <>
            <h2>Folios del acta</h2>
            <ol class="folios">
              {state.folios.map((f) => {
                const s = situacion(f);
                return (
                  <li key={f.type}>
                    <a href={`#/expediente?doc=${encodeURIComponent(f.type)}`} aria-current={f.type === docActual ? 'page' : undefined} onClick={(e) => { e.preventDefault(); irA('expediente', { doc: f.type }); }}>
                      <span class="n">{f.order}</span>
                      <span class="t">
                        {f.title}
                        <small>{f.code && <span>{f.code}</span>}{s.corto && <em class={s.marca}>{s.corto}</em>}</small>
                      </span>
                      <span class={`marca ${s.marca}`} role="img" aria-label={TITULO_MARCA[s.marca]} title={TITULO_MARCA[s.marca]} />
                    </a>
                  </li>
                );
              })}
            </ol>
          </>
        )}
        <nav class="nav-otros" aria-label="Secciones">
          {SECCIONES.map((s) => (
            <a key={s.vista} href={`#/${s.vista}`} aria-current={s.vista === vista ? 'page' : undefined} onClick={(e) => { e.preventDefault(); irA(s.vista); }}>
              <span>{s.nombre}</span>
              {cuentas[s.vista] !== undefined && <span class={s.vista === 'bandeja' ? 'cuenta' : ''}>{cuentas[s.vista]}</span>}
            </a>
          ))}
        </nav>
      </details>
    </aside>
  );
}
