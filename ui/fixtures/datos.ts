import type { DataPage, DependencyRow, EndpointRow, NotesKind, TableRow } from '../../src/ui/contract';
import { groupUnresolvedLicenses, matchesPackagePattern } from '../../src/vendors';

const dep = (name: string, version: string, license: string | null, purpose: string | null, extra: Partial<DependencyRow> = {}): DependencyRow => ({
  key: `${name}@${version}`,
  name,
  version,
  ecosystem: 'npm',
  scope: 'prod',
  direct: true,
  license,
  noassertion: license === null,
  purpose,
  ...extra,
});

export const dependencies: DependencyRow[] = [
  dep('maplibre-gl', '4.7.1', 'BSD-3-Clause', null),
  dep('supercluster', '8.0.1', 'ISC', null),
  dep('idb', '8.0.0', 'ISC', null),
  dep('fastify', '5.1.0', 'MIT', 'Servidor HTTP de la API.'),
  dep('pg', '8.13.1', 'MIT', 'Conexión a PostgreSQL.'),
  dep('zod', '3.23.8', 'MIT', 'Validación de las solicitudes de la API.'),
  dep('preact', '10.24.3', 'MIT', 'Interfaz web.'),
  dep('workbox-window', '7.3.0', 'MIT', 'Funcionamiento sin conexión de la aplicación web.'),
  dep('@arequipa/geoid', '1.2.0', null, null),
  dep('sharp', '0.33.5', 'Apache-2.0', 'Miniaturas de las fotos de las rutas.'),
  dep('pino', '9.5.0', 'MIT', 'Registro de eventos del servidor.'),
  dep('jsonwebtoken', '9.0.2', 'MIT', 'Sesiones de usuario.'),
  dep('bcryptjs', '2.4.3', 'MIT', 'Contraseñas de los usuarios.'),
  dep('dayjs', '1.11.13', 'MIT', 'Fechas de las rutas.'),
  dep('@turf/length', '7.1.0', 'MIT', 'Longitud de las rutas trazadas.', { direct: true }),
  dep('lodash', '4.17.21', 'MIT', null, { direct: false }),
  dep('typescript', '5.6.3', 'Apache-2.0', 'Compilador.', { scope: 'dev' }),
  dep('vite', '5.4.10', 'MIT', 'Compilador de la interfaz.', { scope: 'dev' }),
  dep('vitest', '2.1.4', 'MIT', 'Pruebas automáticas.', { scope: 'dev' }),
  dep('playwright', '1.48.2', 'Apache-2.0', 'Pruebas de la interfaz.', { scope: 'dev' }),
  dep('com.acme.maps:android', '11.0.0', null, 'Mapa de la app Android.', { ecosystem: 'maven' }),
  dep('com.acme.maps:base', '11.0.0', null, null, { ecosystem: 'maven', direct: false }),
  dep('com.acme.common:logger', '0.12.0', null, null, { ecosystem: 'maven', direct: false }),
  ...Array.from({ length: 18 }, (_, i) => dep(`transitiva-${String(i + 1).padStart(2, '0')}`, `1.${i}.0`, i % 6 === 5 ? 'BSD-2-Clause' : 'MIT', null, { direct: false })),
];

const tabla = (name: string, group: string | null, columns: number, description: string | null): TableRow => ({ key: name, name, group, columns, description, undocumented: description === null });

export const schema: TableRow[] = [
  tabla('usuarios', 'cuentas', 9, 'Personas con sesión. Una fila por cuenta.'),
  tabla('rutas', 'rutas', 12, 'Rutas turísticas publicadas por el municipio.'),
  tabla('rutas_guardadas', 'rutas', 6, null),
  tabla('puntos_ruta', 'rutas', 7, 'Puntos de paso de cada ruta, en orden.'),
  tabla('fotos', 'contenido', 8, null),
  tabla('lugares', 'contenido', 14, 'Lugares de interés con su ubicación.'),
  tabla('sesiones', 'cuentas', 5, 'Sesiones abiertas, para cerrar todas de una vez.'),
  tabla('bitacora', null, 6, null),
];

const op = (method: string, path: string, tag: string | null, summary: string | null): EndpointRow => ({ key: `${method} ${path}`, method, path, tag, summary });

export const api: EndpointRow[] = [
  op('get', '/rutas', 'rutas', 'Lista las rutas publicadas.'),
  op('get', '/rutas/cercanas', 'rutas', null),
  op('post', '/rutas', 'rutas', 'Crea una ruta nueva.'),
  op('get', '/rutas/{id}', 'rutas', 'Devuelve una ruta con sus puntos.'),
  op('delete', '/rutas/{id}', 'rutas', null),
  op('get', '/lugares', 'lugares', 'Lista los lugares de interés.'),
  op('get', '/lugares/{id}/fotos', 'lugares', null),
  op('post', '/sesion', 'cuentas', 'Abre una sesión con correo y contraseña.'),
  op('delete', '/sesion', 'cuentas', 'Cierra la sesión actual.'),
  op('get', '/salud', null, 'Responde 200 si el servidor está vivo.'),
];

export interface NotasEstado {
  etag: string;
  textos: Record<NotesKind, Record<string, string | null>>;
  /** `licenses` de notes/dependencies.yaml: clave o patrón y licencia. */
  licencias: Record<string, string>;
}

export const notasIniciales = (): NotasEstado => ({ etag: 'n0', textos: { dependencies: {}, schema: {}, api: {} }, licencias: {} });

const PAGE_SIZE = 100;

/** Lo mismo que hace GET /api/data/:kind: filtros, atención y paginación. */
export function pagina(kind: NotesKind, q: string, atencion: boolean, page: number, notas: NotasEstado): DataPage<DependencyRow | TableRow | EndpointRow> {
  const t = notas.textos[kind];
  const ponerTexto = <T extends { key: string }>(fila: T, campo: string): T => (fila.key in t ? { ...fila, [campo]: t[fila.key] } : fila);
  const termino = q.trim().toLowerCase();
  let rows: Array<DependencyRow | TableRow | EndpointRow>;
  let licenseGroups;
  if (kind === 'dependencies') {
    let r = dependencies.map((d) => {
      const clave = [d.key, d.name, ...Object.keys(notas.licencias).filter((k) => k.includes('*'))].find((k) => k in notas.licencias && (!k.includes('*') || (d.noassertion && matchesPackagePattern(k, d.name))));
      return ponerTexto(clave ? { ...d, license: notas.licencias[clave], noassertion: false } : d, 'purpose');
    });
    licenseGroups = groupUnresolvedLicenses(r.map((d) => ({ ...d, dev: d.scope === 'dev', license: d.noassertion ? 'NOASSERTION' : d.license })))
      .filter((g) => !termino || g.vendor.includes(termino) || g.packages.some((p) => p.includes(termino)));
    if (termino) r = r.filter((d) => d.name.toLowerCase().includes(termino));
    if (atencion) r = r.filter((d) => d.scope === 'prod' && d.direct && !d.purpose);
    rows = r;
  } else if (kind === 'schema') {
    let r = schema.map((d) => {
      const x = ponerTexto(d, 'description');
      return { ...x, undocumented: !x.description };
    });
    if (termino) r = r.filter((d) => d.name.toLowerCase().includes(termino));
    if (atencion) r = r.filter((d) => d.undocumented || !d.description);
    rows = r;
  } else {
    let r = api.map((d) => ponerTexto(d, 'summary'));
    if (termino) r = r.filter((d) => d.path.toLowerCase().includes(termino) || d.key.toLowerCase().includes(termino));
    if (atencion) r = r.filter((d) => !d.summary);
    rows = r;
  }
  const start = (page - 1) * PAGE_SIZE;
  return { total: rows.length, page, pageSize: PAGE_SIZE, rows: rows.slice(start, start + PAGE_SIZE), notesEtag: notas.etag, ...(licenseGroups ? { licenseGroups } : {}) };
}
