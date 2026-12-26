import type { ManualView, SetupResponse } from '../../src/ui/contract';
import { VISTAS } from './vista-manual';

export type Aplicacion = 'web' | 'mobile';
export const APLICACIONES: Record<Aplicacion, { nombre: string; titulo: string }> = {
  web: { nombre: 'Aplicación web', titulo: 'Manual de usuario: aplicación web' },
  mobile: { nombre: 'Aplicación móvil', titulo: 'Manual de usuario: aplicación móvil' },
};

type Manuales = Record<Aplicacion, { si: boolean; titulo: string }>;

const donde = (lista: Array<{ dir: string; tech: string }>): string => lista.map((a) => `${a.tech} en ${a.dir === '.' ? 'la raíz' : a.dir}`).join(', ');

/** Lo que se decide del manual de usuario antes de crear el paquete: qué vista muestra y, si hay dos aplicaciones, cuántos manuales. */
export function VistaDelManual({ apps, mismas, alResponder, vista, alElegirVista, manuales, alCambiarManuales }: {
  apps: SetupResponse['apps'];
  mismas: boolean | null;
  alResponder: (v: boolean) => void;
  vista: ManualView;
  alElegirVista: (v: ManualView) => void;
  manuales: Manuales;
  alCambiarManuales: (m: Manuales) => void;
}) {
  const separados = apps !== undefined && mismas === false;
  const cambiar = (a: Aplicacion, cambio: Partial<Manuales[Aplicacion]>): void => alCambiarManuales({ ...manuales, [a]: { ...manuales[a], ...cambio } });
  const ninguno = !manuales.web.si && !manuales.mobile.si;
  return (
    <div class="inicio-vista">
      {apps && (
        <fieldset>
          <legend>¿Las usan las mismas personas para las mismas tareas?</legend>
          <p class="ayuda">Hay una aplicación web ({donde(apps.web)}) y una móvil ({donde(apps.mobile)}).</p>
          <label><input type="radio" name="mismas" checked={mismas === true} onChange={() => alResponder(true)} /><span>Sí: un solo manual</span></label>
          <label><input type="radio" name="mismas" checked={mismas === false} onChange={() => alResponder(false)} /><span>No: un manual por aplicación</span></label>
        </fieldset>
      )}
      {separados && (
        <fieldset>
          <legend>Manuales que se crean</legend>
          {(['web', 'mobile'] as const).map((a) => (
            <div class="inicio-manual" key={a}>
              <label><input type="checkbox" checked={manuales[a].si} onChange={(e) => cambiar(a, { si: e.currentTarget.checked })} /><span>{APLICACIONES[a].nombre}</span></label>
              {manuales[a].si && <input type="text" aria-label={`Título del manual de la ${APLICACIONES[a].nombre.toLowerCase()}`} value={manuales[a].titulo} maxLength={120} autocomplete="off" onInput={(e) => cambiar(a, { titulo: e.currentTarget.value })} />}
            </div>
          ))}
          {ninguno && <p class="mal" role="alert">Marca al menos uno, o desmarca «Manual de usuario».</p>}
          {manuales.mobile.si && <p class="ayuda">El de la aplicación móvil muestra la vista de celular.</p>}
        </fieldset>
      )}
      {(!separados || manuales.web.si) && (
        <fieldset>
          <legend>{separados ? '¿Qué vista muestra el manual de la web?' : '¿Qué vista muestra el manual?'}</legend>
          {VISTAS.map((v) => (
            <label key={v.valor}>
              <input type="radio" name="vista" checked={vista === v.valor} onChange={() => alElegirVista(v.valor)} />
              <span>{v.texto}{apps && mismas && v.valor === 'computer-phone' ? ' (sugerida)' : ''}<small>{v.detalle}</small></span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
