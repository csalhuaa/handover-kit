import { useEffect, useState } from 'preact/hooks';
import type { DeliveryField, DeliveryKey, DeliveryResponse } from '../../src/ui/contract';
import { ApiFailure, getDelivery, patchDelivery } from './api';
import { useDatos } from './datos';
import { plural } from './format';
import { irA, useRuta } from './router';
import { useRecurso } from './recurso';

interface Campo {
  key: DeliveryKey;
  nombre: string;
  para: string;
  opcional?: boolean;
  fecha?: boolean;
}

const GRUPOS: Array<{ nombre: string; campos: Campo[] }> = [
  {
    nombre: 'Cliente',
    campos: [
      { key: 'client.organization', nombre: 'Nombre de la organización', para: 'Aparece en la portada y en el acta.' },
      { key: 'client.taxId', nombre: 'Identificador fiscal', para: 'RUC, NIF o equivalente, para el acta de entrega.', opcional: true },
      { key: 'client.address', nombre: 'Domicilio legal', para: 'Para el acta de entrega.', opcional: true },
      { key: 'client.representative.name', nombre: 'Representante del cliente', para: 'Quien firma por el cliente.', opcional: true },
      { key: 'client.representative.role', nombre: 'Cargo del representante', para: 'Va junto a su nombre.', opcional: true },
    ],
  },
  {
    nombre: 'Quién aprueba',
    campos: [
      { key: 'approver.name', nombre: 'Nombre de quien aprueba', para: 'Figura como «Aprobado por» en los documentos.', opcional: true },
      { key: 'approver.role', nombre: 'Cargo de quien aprueba', para: 'Va junto a su nombre.', opcional: true },
    ],
  },
  { nombre: 'Quién entrega', campos: [{ key: 'provider.name', nombre: 'Equipo o empresa que entrega', para: 'Figura como autor de los documentos y parte del acta.' }] },
  {
    nombre: 'Fechas',
    campos: [
      { key: 'dates.delivery', nombre: 'Fecha de entrega', para: 'Fecha que llevan los documentos.', fecha: true },
      { key: 'dates.signature', nombre: 'Fecha de firma', para: 'Si el cliente la escribe al firmar, márcalo y el acta deja la línea en blanco.', opcional: true, fecha: true },
    ],
  },
  {
    nombre: 'Producto',
    campos: [
      { key: 'product.name', nombre: 'Nombre del sistema', para: 'El nombre oficial de lo que se entrega.' },
      { key: 'product.version', nombre: 'Versión entregada', para: 'Aparece en cada documento.' },
      { key: 'codePrefix', nombre: 'Siglas de los documentos', para: 'De 2 a 6 mayúsculas o números; forman códigos como SIGLAS-MU-001.' },
    ],
  },
];

const campoDe = (clave: string): Campo | undefined => GRUPOS.flatMap((g) => g.campos).find((c) => c.key === clave);
const enFrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

/** El nombre de un dato dentro de una frase; uno que el formulario no tiene se nombra por su ruta en handover.yaml. */
export const nombreDato = (campo: string): string => {
  const c = campoDe(campo);
  return c ? enFrase(c.nombre) : `${campo} (en handover.yaml)`;
};

/** Con varios campos no se sabe cuál es: se nombran todos. */
export const textoFalta = (campos: string[]): string => `Falta un dato de la entrega: ${campos.map(nombreDato).join(' o ')}`;

/** Abre el formulario en ese campo. */
export const irAlDato = (campo: string): void => irA('ficha', campoDe(campo) ? { campo } : {});

export const enlaceAlDato = (campo: string): string => `#/ficha${campoDe(campo) ? `?campo=${campo}` : ''}`;

const idDe = (clave: string): string => `dat-${clave.replace(/\./g, '-')}`;

/** Los datos que solo la persona conoce, en un formulario. Se guarda por partes; lo escrito se conserva si algo falla. */
export function FormEntrega() {
  const { recargar } = useDatos();
  const recurso = useRecurso(getDelivery, ['state']);
  const [guardado, setGuardado] = useState<DeliveryResponse | null>(null);
  /** Lo escrito sin guardar, y lo que decía el archivo cuando se empezó a escribir. */
  const [cambios, setCambios] = useState<Partial<Record<DeliveryKey, { valor: string; antes: string }>>>({});
  /** Campos opcionales marcados «No aplica» y todavía sin guardar. */
  const [sinAplicar, setSinAplicar] = useState<DeliveryKey[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const datos = guardado && guardado.etag === recurso.datos?.etag ? guardado : recurso.datos;
  /** Llegada desde un aviso: el cursor queda en el dato que falta. */
  const pedido = useRuta().params.get('campo');
  const listo = !!datos;
  useEffect(() => {
    if (listo && pedido) document.getElementById(idDe(pedido))?.focus();
  }, [listo, pedido]);
  if (!datos) return <p class={recurso.error ? 'mal' : 'ayuda'}>{recurso.error ?? 'Leyendo handover.yaml…'}</p>;
  const campo = (key: DeliveryKey): DeliveryField => datos.fields.find((f) => f.key === key)!;
  const pendientes = Object.entries(cambios).filter(([key, c]) => c.valor.trim() !== (campo(key as DeliveryKey).value ?? ''));
  const faltan = datos.fields.filter((f) => f.missing).length;
  // Una entrega interna no trae los campos del cliente, de quien aprueba ni la firma.
  const grupos = GRUPOS.map((g) => ({ ...g, campos: g.campos.filter((c) => datos.fields.some((f) => f.key === c.key)) })).filter((g) => g.campos.length > 0);
  const interna = !datos.fields.some((f) => f.key === 'client.organization');
  const hay = pendientes.length + sinAplicar.length > 0;

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    if (!hay || ocupado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const r = await patchDelivery(datos.etag, {
        values: Object.fromEntries(pendientes.filter(([k]) => !sinAplicar.includes(k as DeliveryKey) && !sinAplicar.includes(k.replace(/role$/, 'name') as DeliveryKey)).map(([k, c]) => [k, c.valor.trim() || null])),
        ...(sinAplicar.length ? { notApplicable: sinAplicar } : {}),
      });
      setGuardado(r.cuerpo);
      setCambios({});
      setSinAplicar([]);
      setAviso({ ok: true, texto: 'Datos guardados en handover.yaml.' });
      recurso.recargar();
      recargar();
    } catch (e) {
      const conflicto = e instanceof ApiFailure && e.status === 409;
      if (conflicto) recurso.recargar();
      setAviso({ ok: false, texto: conflicto ? 'handover.yaml cambió mientras escribías. No se guardó; lo que escribiste sigue aquí. Revísalo y guarda otra vez.' : `${e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.'} Lo que escribiste sigue aquí.` });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form class="ficha-entrega" onSubmit={guardar} noValidate>
      <p class="explica">{faltan ? `${faltan === 1 ? 'Falta' : 'Faltan'} ${plural(faltan, 'dato', 'datos')}.` : 'No falta ningún dato.'} Puedes guardar solo lo que sepas; si todavía no sabes algo, déjalo vacío.</p>
      {grupos.map((g) => (
        <fieldset key={g.nombre}>
          <legend>{g.nombre}</legend>
          {g.campos.map((c) => {
            const f = campo(c.key);
            const escrito = cambios[c.key];
            const valor = escrito?.valor ?? f.value ?? '';
            const id = idDe(c.key);
            const movido = escrito && (f.value ?? '') !== escrito.antes;
            const marcado = sinAplicar.includes(c.key);
            const noAplica = !!f.notApplicable && !escrito;
            const comoNo = c.key === 'dates.signature' ? 'La escribe el cliente al firmar' : 'No aplica';
            return (
              <div class="dato" key={c.key}>
                <label for={id}>{c.nombre}{c.opcional && !f.missing && <span class="opcional"> (opcional)</span>}{f.missing && <span class="falta">{c.opcional ? 'Sin responder' : 'Falta'}</span>}</label>
                <input
                  id={id}
                  type={c.fecha && /^(\d{4}-\d{2}-\d{2})?$/.test(valor) ? 'date' : ('text' as 'date')}
                  value={marcado ? '' : valor}
                  maxLength={200}
                  autocomplete="off"
                  aria-describedby={`${id}-para`}
                  onInput={(e) => {
                    const nuevo = e.currentTarget.value;
                    setSinAplicar((x) => x.filter((k) => k !== c.key));
                    setCambios((x) => ({ ...x, [c.key]: { valor: nuevo, antes: x[c.key]?.antes ?? f.value ?? '' } }));
                    setAviso(null);
                  }}
                />
                <p class="ayuda" id={`${id}-para`}>{interna && c.key === 'provider.name' ? 'Figura como autor de los documentos.' : c.para}</p>
                {c.opcional && (marcado ? (
                  <p class="ayuda">{comoNo}: se guardará así. <button class="enlace" type="button" onClick={() => setSinAplicar((x) => x.filter((k) => k !== c.key))}>Deshacer</button></p>
                ) : noAplica ? (
                  <p class="ayuda">Marcado: {comoNo.toLowerCase()}. Escribe un valor para cambiarlo.</p>
                ) : (
                  <button class="enlace" type="button" aria-label={`${comoNo}: ${c.nombre}`} onClick={() => {
                    setSinAplicar((x) => [...x, c.key]);
                    setCambios(({ [c.key]: _, ...resto }) => resto);
                    setAviso(null);
                  }}>{comoNo}</button>
                ))}
                {movido && <p class="ayuda aviso-ocre">El archivo ahora dice «{f.value ?? 'nada'}».</p>}
              </div>
            );
          })}
        </fieldset>
      ))}
      <div class="ficha-pie">
        <button class="boton" type="submit" disabled={!hay || ocupado}>{ocupado ? 'Guardando…' : 'Guardar datos'}</button>
        {aviso && <p class={aviso.ok ? 'ayuda' : 'mal'} role={aviso.ok ? 'status' : 'alert'}>{aviso.texto}</p>}
      </div>
    </form>
  );
}
