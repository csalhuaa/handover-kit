import { useState } from 'preact/hooks';
import type { SetupResponse } from '../../../src/ui/contract';
import { ApiFailure, postSetup } from '../api';
import { corto, plural } from '../format';

const PARA: Record<string, string> = {
  'manual-usuario': 'Cómo usa el producto cada rol, con capturas',
  'manual-tecnico': 'Arquitectura, API y convenciones para quien lo mantiene',
  'manual-despliegue': 'Instalar, respaldar, actualizar y monitorear',
  'informe-verificacion': 'Qué se probó, cómo y con qué resultado',
  'acta-entrega': 'Entregables, garantía, conformidad y firmas',
  'pruebas-aceptacion': 'Casos que el cliente ejecuta y firma',
  'notas-version': 'Qué cambió desde la entrega anterior',
  'diccionario-datos': 'Tablas, columnas y relaciones de la base',
  'dependencias-licencias': 'Paquetes de terceros y sus licencias',
  'guias-rapidas': 'Una o dos páginas por rol, para imprimir',
  'guia-visual': 'El sistema en dibujos: quién hace qué y por qué pantallas pasa cada rol',
};

/** Primera vista cuando el repositorio todavía no tiene paquete de entrega. */
export function Inicio({ setup, alCrear }: { setup: SetupResponse; alCrear: () => void }) {
  const [nombre, setNombre] = useState(setup.suggested.name);
  const [version, setVersion] = useState(setup.suggested.version);
  const [cliente, setCliente] = useState('');
  const [prefijo, setPrefijo] = useState(setup.suggested.prefix);
  const habituales = setup.documents.filter((d) => d.recommended).map((d) => d.type);
  const [elegidos, setElegidos] = useState<string[]>(habituales);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alternar = (t: string): void => setElegidos((e) => (e.includes(t) ? e.filter((x) => x !== t) : [...e, t]));
  const prefijoMal = prefijo !== '' && !/^[A-Z0-9]{2,6}$/.test(prefijo);
  const listo = nombre.trim() && version.trim() && /^[A-Z0-9]{2,6}$/.test(prefijo) && elegidos.length > 0;

  const crear = async (e: Event): Promise<void> => {
    e.preventDefault();
    if (!listo || creando) return;
    setCreando(true);
    setError(null);
    try {
      await postSetup({ name: nombre.trim(), version: version.trim(), client: cliente.trim() || null, prefix: prefijo, documents: setup.documents.filter((d) => elegidos.includes(d.type)).map((d) => d.type) });
      window.location.hash = '#/mesa';
      alCrear();
    } catch (x) {
      setError(x instanceof ApiFailure ? x.message : 'No se pudo crear el paquete. Vuelve a intentarlo.');
      setCreando(false);
    }
  };

  return (
    <main class="inicio" id="contenido" tabIndex={-1}>
      <form onSubmit={crear}>
        <header>
          <h1>Prepara la entrega de {setup.suggested.name || setup.repo.name}</h1>
          <p>
            {setup.repo.isGit
              ? <>Se creará en <code>{setup.packageDir}</code>, dentro del repositorio {setup.repo.name}{setup.repo.branch ? <>, rama <code>{setup.repo.branch}</code></> : null}{setup.repo.commit ? <>, commit <code>{corto(setup.repo.commit)}</code></> : null}. No se toca nada más.</>
              : <>Se creará en <code>{setup.packageDir}</code>. Esta carpeta no es un repositorio git: podrás escribir y compilar, pero para firmar hace falta un commit entregado.</>}
          </p>
        </header>

        <div class="inicio-cuerpo">
          <section class="inicio-datos" aria-labelledby="in-prod">
            <h2 id="in-prod">El producto</h2>
            <label>Nombre<input value={nombre} required autocomplete="off" onInput={(e) => setNombre(e.currentTarget.value)} /></label>
            <div class="dos">
              <label>Versión<input value={version} required autocomplete="off" onInput={(e) => setVersion(e.currentTarget.value)} /></label>
              <label>Siglas<input value={prefijo} required maxLength={6} autocomplete="off" aria-describedby="in-siglas" aria-invalid={prefijoMal} onInput={(e) => setPrefijo(e.currentTarget.value.toUpperCase())} /></label>
            </div>
            <p id="in-siglas" class={prefijoMal ? 'mal' : 'ayuda'}>{prefijoMal ? 'Usa de 2 a 6 letras o números, sin tildes.' : `Encabezan el código de cada documento, como ${prefijo || 'APP'}-MU-001.`}</p>
            <label>Cliente (opcional)<input value={cliente} autocomplete="organization" onInput={(e) => setCliente(e.currentTarget.value)} /></label>
          </section>

          <fieldset class="inicio-docs">
            <legend>Los documentos</legend>
            <p class="ayuda">Marcados, los habituales en una entrega. Después puedes agregar los demás.</p>
            <div class="inicio-atajos">
              <button class="enlace" type="button" onClick={() => setElegidos(setup.documents.map((d) => d.type))}>Marcar todos</button>
              <button class="enlace" type="button" onClick={() => setElegidos(habituales)}>Solo los habituales</button>
            </div>
            <ul>
              {setup.documents.map((d) => (
                <li key={d.type}>
                  <label>
                    <input type="checkbox" checked={elegidos.includes(d.type)} onChange={() => alternar(d.type)} />
                    <span><strong>{d.title}</strong><small>{PARA[d.type] ?? ''}</small></span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>

        {error && <p class="mal" role="alert">{error}</p>}
        <footer>
          <button class="boton grande" type="submit" disabled={!listo || creando}>{creando ? 'Creando…' : `Crear el paquete con ${plural(elegidos.length, 'documento', 'documentos')}`}</button>
          <p class="ayuda">{setup.agent
            ? 'Después, toma las decisiones que sepas, vuelve al chat y escribe «listo»: tu agente escribe solo estos documentos.'
            : 'Después, tu agente escribe los documentos con el encargo que te dará la siguiente pantalla. Tú respondes, revisas, compilas y firmas desde aquí.'}</p>
        </footer>
      </form>
    </main>
  );
}
