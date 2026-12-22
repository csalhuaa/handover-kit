import { useState } from 'preact/hooks';
import { useDatos } from './datos';
import { plural } from './format';

/** Lo que deja de funcionar en otra parte al sacar estos documentos. */
const DEPENDEN: Record<string, string> = {
  'pruebas-aceptacion': 'La pantalla Aceptación quedará sin casos y no podrás registrar resultados.',
  'acta-entrega': 'Sin el acta no habrá documento que firmar.',
};

/**
 * «Dejar fuera de la entrega»: una plantilla sin escribir sale al momento (se puede deshacer); un documento escrito,
 * o uno del que dependen otras cosas, pide confirmar.
 */
export function DejarFuera({ tipo, titulo, escrito, alSalir }: { tipo: string; titulo: string; escrito: boolean; alSalir?: () => void }) {
  const { documentos, incluir } = useDatos();
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const citan = documentos?.documents.find((d) => d.type === tipo)?.citedBy ?? [];
  const avisos = [DEPENDEN[tipo], citan.length ? `Lo ${citan.length === 1 ? 'cita' : 'citan'}: ${citan.join(', ')}. La revisión marcará esas citas hasta que se quiten o vuelvas a incluirlo.` : ''].filter(Boolean);

  const salir = async (): Promise<void> => {
    setOcupado(true);
    const fallo = await incluir(tipo, false);
    setOcupado(false);
    setError(fallo);
    if (!fallo) alSalir?.();
  };

  return (
    <div class="dejar-fuera">
      {confirmando ? (
        <div class="confirmar" role="group" aria-label={`Confirmar que ${titulo} queda fuera de la entrega`} onKeyDown={(e) => { if (e.key === 'Escape') setConfirmando(false); }}>
          <p><strong>¿Dejar «{titulo}» fuera de la entrega?</strong> {escrito ? 'Su texto se conserva y puedes volver a incluirlo.' : 'Puedes volver a incluirlo.'}</p>
          {avisos.map((a) => <p key={a} class="aviso-ocre">{a}</p>)}
          <div class="fila-botones">
            <button class="boton" type="button" disabled={ocupado} ref={(el) => el?.focus()} onClick={() => void salir()}>Dejar fuera</button>
            <button class="boton plano" type="button" onClick={() => setConfirmando(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <button class="boton plano" type="button" disabled={ocupado} aria-label={`Dejar ${titulo} fuera de la entrega`} onClick={() => (escrito || avisos.length ? setConfirmando(true) : void salir())}>
          Dejar fuera de la entrega
        </button>
      )}
      {error && <p class="mal" role="alert">{error}</p>}
    </div>
  );
}

/** El aviso con «Deshacer» y el grupo plegado de los documentos que quedaron fuera. */
export function FueraDeLaEntrega() {
  const { documentos, ultimoFuera, incluir } = useDatos();
  const [error, setError] = useState<string | null>(null);
  const fuera = documentos?.documents.filter((d) => !d.included) ?? [];
  const volver = async (tipo: string): Promise<void> => setError(await incluir(tipo, true));
  return (
    <>
      {ultimoFuera && fuera.some((d) => d.type === ultimoFuera.type) && (
        <p class="deshacer" role="status">«{ultimoFuera.title}» quedó fuera de la entrega. <button class="enlace" type="button" onClick={() => void volver(ultimoFuera.type)}>Deshacer</button></p>
      )}
      {error && <p class="mal" role="alert">{error}</p>}
      {fuera.length > 0 && (
        <details class="fuera">
          <summary>Fuera de la entrega ({fuera.length})</summary>
          <p class="ayuda">{plural(fuera.length, 'documento que no se escribe, revisa ni compila', 'documentos que no se escriben, revisan ni compilan')}. Su texto se conserva.</p>
          <ul>
            {fuera.map((d) => (
              <li key={d.type}>
                <span>{d.title}</span>
                <button class="boton sec" type="button" aria-label={`Volver a incluir ${d.title}`} onClick={() => void volver(d.type)}>Volver a incluir</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
