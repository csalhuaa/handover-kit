import type { DocumentView, StateResponse } from '../../src/ui/contract';

const MANUAL_USUARIO = `
<h2 id="introduccion">Introducción</h2>
<p>AppExplorer es la aplicación del municipio para descubrir rutas turísticas en Arequipa. Este manual explica cómo buscar una ruta, recorrerla y guardarla para usarla sin conexión.</p>
<p>Si algo no queda claro, escribe a <strong>soporte@arequipa.example</strong> o llama a la mesa de ayuda, de lunes a viernes.</p>
<h2 id="primeros-pasos">Primeros pasos</h2>
<h3 id="crear-cuenta">Crear una cuenta</h3>
<p>Abre la aplicación y toca <strong>Crear cuenta</strong>. Escribe tu correo y una contraseña de al menos ocho caracteres. Recibirás un mensaje para confirmar tu dirección.</p>
<ol><li>Toca <strong>Crear cuenta</strong>.</li><li>Escribe tu correo y tu contraseña.</li><li>Abre el mensaje de confirmación y toca el enlace.</li></ol>
<figure><img src="/api/asset?path=documents%2Fmanual-usuario%2Fcaptures%2Finicio.png" alt="Pantalla de inicio" loading="lazy" /><figcaption>Figura 1. Pantalla de inicio de AppExplorer.</figcaption></figure>
<h3 id="buscar-ruta">Buscar una ruta</h3>
<p>Escribe el nombre de un lugar en el buscador o toca <strong>Cerca de mí</strong>. El mapa muestra las rutas que pasan por esa zona. El horario de atención de la mesa de ayuda es de [por confirmar: ¿Desde qué hora atiende la mesa de ayuda?] a [por confirmar: ¿Hasta qué hora atiende la mesa de ayuda?], hora de Lima. El tiempo de carga del mapa sin conexión está [por verificar: requiere un teléfono sin datos móviles], y el límite de fotos es [por confirmar].</p>
<aside class="callout callout-note">Las rutas que ya guardaste aparecen con una marca verde en el mapa.</aside>
<h2 id="rutas-guardadas">Rutas guardadas</h2>
<p>Una ruta guardada se puede abrir sin conexión. Cada usuario puede guardar hasta 50 rutas; al llegar al límite, borra una para guardar otra.</p>
<figure class="table-block"><figcaption>Tabla 1. Límites de la aplicación por tipo de cuenta.</figcaption><table><thead><tr><th>Tipo de cuenta</th><th>Rutas guardadas</th><th>Fotos por ruta</th></tr></thead><tbody><tr><td>Visitante</td><td>5</td><td>0</td></tr><tr><td>Registrada</td><td>50</td><td>10</td></tr><tr><td>Guía autorizado</td><td>200</td><td>40</td></tr></tbody></table></figure>
<aside class="callout callout-warning">Si desinstalas la aplicación sin iniciar sesión, las rutas guardadas se pierden.</aside>
<h2 id="problemas-frecuentes">Problemas frecuentes</h2>
<ul><li>El mapa no carga: revisa tu conexión y vuelve a abrir la aplicación.</li><li>No llega el mensaje de confirmación: mira la carpeta de correo no deseado.</li><li>La ubicación es incorrecta: activa el GPS de alta precisión.</li></ul>
<pre><code>curl https://api.appexplorer.example/salud</code></pre>
<p>Si el comando anterior no responde 200, el servicio está caído y no es un problema de tu teléfono.</p>
`;

const generico = (titulo: string): string => `
<h2 id="alcance">Alcance</h2>
<p>Este documento forma parte de la entrega de AppExplorer v2.0 y describe ${titulo.toLowerCase()} tal como quedó en el commit entregado.</p>
<h2 id="detalle">Detalle</h2>
<p>El contenido completo se arma desde los archivos del paquete, con las variables y los bloques ya expandidos.</p>
<ul><li>Cada dato muestra de dónde sale.</li><li>Lo que falta se marca en el texto.</li></ul>
`;

const LINT_USUARIO: DocumentView['lint'] = [
  { line: 53, file: 'documents/manual-usuario/manual.md', rule: 'broken-table', severity: 'warning', message: 'La tabla no tiene título.' },
  { line: 61, file: 'documents/manual-usuario/manual.md', rule: 'figure-no-recipe', severity: 'warning', message: 'La imagen «guardar-ruta.png» no tiene receta de recaptura.' },
  { line: 88, file: 'documents/manual-usuario/manual.md', rule: 'steps-incomplete', severity: 'error', message: 'El procedimiento «Crear una cuenta» no tiene el paso de confirmación del correo.' },
  { line: 120, file: 'documents/manual-usuario/manual.md', rule: 'broken-ref', severity: 'warning', message: 'La referencia a #seccion-que-no-existe no apunta a ningún título.' },
];

/** Marca cada bloque con su origen (`data-src`), como hace el servidor: una línea nueva cada 2 desde la 10. */
function conOrigen(html: string, archivo: string): string {
  let linea = 8;
  return html.replace(/<(h[234]|p|li|tr|figure|aside|pre)(?=[ >])/g, (_m, tag: string) => `<${tag} data-src="${archivo}:${(linea += 2)}"`);
}

export function documento(tipo: string, state: StateResponse): DocumentView | null {
  const f = state.folios.find((x) => x.type === tipo);
  if (!f) return null;
  const esUsuario = tipo === 'manual-usuario';
  const html = conOrigen(esUsuario ? MANUAL_USUARIO : generico(f.title), `documents/${tipo}/${esUsuario ? 'manual.md' : '01-contenido.md'}`);
  const outline = [...html.matchAll(/<h([234])[^>]* id="([^"]+)">([^<]+)<\/h\1>/g)].map((m) => ({ level: Number(m[1]) as 2 | 3 | 4, text: m[3], anchor: m[2] }));
  return {
    type: f.type,
    code: f.code,
    title: f.title,
    version: f.version,
    status: f.status,
    outline,
    html,
    lint: esUsuario ? LINT_USUARIO : [],
    build: f.build,
    pdfUrl: f.pdfUrl,
    docxUrl: f.docxUrl,
  };
}

/** Un SVG sencillo que hace de captura o diagrama en el modo de desarrollo. */
export function imagenDeEjemplo(ruta: string): { tipo: string; cuerpo: string } {
  const nombre = ruta.split('/').pop() ?? 'imagen';
  const esDiagrama = ruta.includes('/diagramas/');
  const cuerpo = esDiagrama
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#FBFBF9"/><g fill="none" stroke="#1C2433" stroke-width="2"><rect x="40" y="40" width="150" height="70" rx="6"/><rect x="245" y="145" width="150" height="70" rx="6"/><rect x="450" y="250" width="150" height="70" rx="6"/><path d="M190 75h30v105h25M395 180h30v105h25"/></g><text x="115" y="80" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#1C2433">Cliente</text><text x="320" y="185" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#1C2433">API</text><text x="525" y="290" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#1C2433">Base de datos</text><text x="20" y="345" font-family="sans-serif" font-size="12" fill="#5D6675">${nombre}</text></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#F1F2EE"/><rect x="0" y="0" width="640" height="44" fill="#4A3AA8"/><rect x="24" y="68" width="592" height="40" rx="6" fill="#FBFBF9" stroke="#8A9099"/><rect x="24" y="130" width="280" height="230" fill="#E4F0EA"/><rect x="324" y="130" width="292" height="100" fill="#FBFBF9" stroke="#D9DCD5"/><rect x="324" y="250" width="292" height="110" fill="#FBFBF9" stroke="#D9DCD5"/><text x="24" y="390" font-family="sans-serif" font-size="12" fill="#5D6675">${nombre}</text></svg>`;
  return { tipo: 'image/svg+xml', cuerpo };
}
