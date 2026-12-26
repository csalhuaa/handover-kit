import { useState } from 'preact/hooks';
import type { ManualView } from '../../src/ui/contract';
import { useDatos } from './datos';

export const VISTAS: Array<{ valor: ManualView; texto: string; detalle: string }> = [
  { valor: 'computer', texto: 'Computadora', detalle: 'Capturas de pantalla grande.' },
  { valor: 'phone', texto: 'Celular', detalle: 'Capturas en un teléfono.' },
  { valor: 'computer-phone', texto: 'Computadora, y celular solo donde cambia', detalle: 'Además, las pantallas del celular que se ven distintas.' },
];

/** La vista de un manual de usuario, editable desde el documento; al cambiarla dice qué capturas hay que repetir. */
export function VistaManual({ tipo }: { tipo: string }) {
  const { documentos, cambiarVista } = useDatos();
  const [resultado, setResultado] = useState<{ error?: string; aviso?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const actual = documentos?.documents.find((d) => d.type === tipo)?.view;
  if (!actual) return null;
  const cambiar = async (vista: ManualView): Promise<void> => {
    setOcupado(true);
    setResultado(await cambiarVista(tipo, vista));
    setOcupado(false);
  };
  return (
    <div class="vista-manual">
      <label>
        <span>Vista</span>
        <select value={actual} disabled={ocupado} onChange={(e) => void cambiar(e.currentTarget.value as ManualView)}>
          {VISTAS.map((v) => <option key={v.valor} value={v.valor}>{v.texto}</option>)}
        </select>
      </label>
      {resultado && (
        <p class={resultado.error ? 'mal' : 'vista-aviso'} role="status">
          {resultado.error ?? resultado.aviso}{' '}
          <button class="enlace" type="button" onClick={() => setResultado(null)}>Entendido</button>
        </p>
      )}
    </div>
  );
}
