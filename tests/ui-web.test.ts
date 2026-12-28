import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright';
import { build, preview, type PreviewServer } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DocumentView, NewReviewRequest, StateResponse } from '../src/ui/contract';

// La interfaz web (ui/) compilada y servida con los datos de ui/fixtures, vista en un Chromium real.

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configFile = path.join(raiz, 'ui', 'vite.config.ts');
const capturas = process.env.HANDOVER_UI_SHOTS ? path.resolve(process.env.HANDOVER_UI_SHOTS) : null;

let salida: string;
let servidor: PreviewServer;
let base: string;
let browser: Browser;

beforeAll(async () => {
  salida = mkdtempSync(path.join(tmpdir(), 'handover-ui-'));
  await build({ configFile, logLevel: 'silent', build: { outDir: salida, emptyOutDir: true } });
  servidor = await preview({ configFile, logLevel: 'silent', build: { outDir: salida }, preview: { host: '127.0.0.1', port: 0, strictPort: false } });
  base = servidor.resolvedUrls?.local[0] ?? '';
  browser = await chromium.launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  servidor?.httpServer.closeAllConnections?.();
  await servidor?.close();
  if (salida) rmSync(salida, { recursive: true, force: true });
}, 60_000);

/** Cada página abierta en la prueba en curso, con sus errores de consola. */
let abiertas: Array<{ ctx: BrowserContext; errores: string[] }> = [];

// El servidor de ejemplo guarda respuestas, hallazgos y casos en memoria: cada prueba parte de los datos iniciales.
beforeEach(async () => {
  await fetch(`${base}api/_reiniciar`, { method: 'POST' });
});

afterEach(async () => {
  const paginas = abiertas;
  abiertas = [];
  await Promise.all(paginas.map((p) => p.ctx.close()));
  expect(paginas.flatMap((p) => p.errores)).toEqual([]);
});

interface Opciones {
  ancho?: number;
  alto?: number;
  oscuro?: boolean;
  /** Errores de consola que la prueba provoca a propósito. */
  tolerar?: RegExp;
  /** Rutas de red que deben estar puestas antes de cargar. */
  antes?: (page: Page) => Promise<unknown>;
}

/** Abre `ruta` (relativa a la raíz, por ejemplo `#/datos`) en un contexto nuevo: sin preferencias guardadas. */
async function abrir(ruta: string, { ancho = 1440, alto = 900, oscuro = false, tolerar, antes }: Opciones = {}): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-PE', colorScheme: oscuro ? 'dark' : 'light' });
  ctx.setDefaultTimeout(10_000);
  const page = await ctx.newPage();
  const errores: string[] = [];
  abiertas.push({ ctx, errores });
  page.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !tolerar?.test(m.text())) errores.push(`console: ${m.text()}`);
  });
  await antes?.(page);
  await page.goto(`${base}${ruta}`);
  return page;
}

/** Texto visible sin espacios duros ni saltos, para comparar frases. */
const texto = async (l: Locator): Promise<string> => ((await l.textContent()) ?? '').replace(/\s+/g, ' ').trim();
const h1 = (page: Page, name: string | RegExp): Locator => page.getByRole('heading', { level: 1, name });
const pulsado = (l: Locator): Promise<string | null> => l.getAttribute('aria-pressed');

describe('interfaz web: entrega', () => {
  const camino = (page: Page) => page.getByRole('region', { name: 'Camino de la entrega' });

  it('«Seguir sin decidir» anota lo que falta como no sabido y se puede deshacer', async () => {
    await fetch(`${base}api/plan`, { method: 'PATCH', body: JSON.stringify({ part: 'temporary', value: null }) });
    const page = await abrir('#/mesa');
    await camino(page).getByRole('button', { name: /^Decidir/ }).click();
    const plan = async () => ((await (await fetch(`${base}api/plan`)).json()) as { plan: { temporary?: unknown } }).plan.temporary;
    await page.getByRole('button', { name: 'Seguir sin decidir' }).click();
    await page.getByText('Quedaron como «Todavía no lo sé»').waitFor();
    expect(await plan()).toBe('unknown');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await page.getByRole('button', { name: 'Seguir sin decidir' }).waitFor();
    expect(await plan()).toBeUndefined();
  });

  it('da el veredicto, el commit entregado y el camino de siete pasos con sus datos', async () => {
    const page = await abrir('#/mesa');
    await h1(page, /^Te toca a ti/).waitFor();
    expect(await texto(h1(page, /./))).toBe('Te toca a ti: 1 pregunta y 9 pendientes más');
    await page.getByText('AppExplorer 2.0 para Municipalidad de Arequipa').waitFor();
    await page.getByText(/Commit 55dc362.*igual al código actual/).waitFor();

    const pasos = camino(page).getByRole('listitem').getByRole('button');
    await expect.poll(async () => (await pasos.allTextContents()).map((t) => t.replace(/\s+/g, ' '))).toEqual([
      'Decidir, hechoTodo decidido',
      'Escribir, hecho6 de 6 documentos',
      'Responder, es lo que sigue1 pregunta, 9 pendientes más',
      'Corregir, pendiente12 para el agente',
      'Compilar, pendiente5 de 6 actualizados',
      'Probar, pendiente4 de 8 casos',
      'Firmar, pendiente3 por cerrar',
    ]);
  });

  it('abrir otro paso cambia el detalle y sus botones llevan a la pantalla', async () => {
    const page = await abrir('#/mesa');
    const paso = (n: string) => camino(page).getByRole('button', { name: new RegExp(`^${n} ?,`) });
    await camino(page).getByRole('button', { name: 'Guardar y seguir' }).waitFor();
    expect(await paso('Responder').getAttribute('aria-expanded')).toBe('true');

    await paso('Compilar').click();
    expect(await paso('Compilar').getAttribute('aria-expanded')).toBe('true');
    expect(await paso('Responder').getAttribute('aria-expanded')).toBe('false');
    await camino(page).getByRole('button', { name: 'Compilar todo' }).waitFor();
    expect(await camino(page).getByRole('button', { name: 'Guardar y seguir' }).count()).toBe(0);

    await paso('Corregir').click();
    await camino(page).getByText('3 notas tuyas por aplicar y 9 correcciones que marcó la revisión.').waitFor();
    await camino(page).getByText('Ver el encargo').click();
    expect(await camino(page).getByLabel('Texto del encargo').textContent()).toContain('handover review list --open');

    await paso('Probar').click();
    await camino(page).getByRole('button', { name: 'Registrar resultados' }).click();
    await h1(page, 'Aceptación').waitFor();
  });

  it('la siguiente pregunta se contesta en la portada y pasa a otra', async () => {
    const page = await abrir('#/mesa');
    const titulo = camino(page).getByRole('heading', { level: 2 });
    const primera = await titulo.textContent();
    await camino(page).getByRole('button', { name: 'Saltar esta' }).click();
    await expect.poll(() => titulo.textContent()).not.toBe(primera);
    const segunda = await titulo.textContent();
    const pedido = page.waitForRequest((q) => q.url().endsWith('/api/review') && q.method() === 'POST');
    await camino(page).getByRole('textbox', { name: 'Escribe el dato que falta' }).fill('Mesa de ayuda, 8:00 a 17:00');
    await camino(page).getByRole('button', { name: 'Guardar y seguir' }).click();
    expect((await pedido).postDataJSON()).toMatchObject({ kind: 'answer', prompt: segunda, reply: 'Mesa de ayuda, 8:00 a 17:00' });
    await expect.poll(() => titulo.textContent()).not.toBe(segunda);
    await expect.poll(() => camino(page).getByRole('textbox').inputValue()).toBe('');
  });

  it('las banderitas de la portada llevan al punto exacto del documento', async () => {
    const page = await abrir('#/mesa');
    const b = page.locator('.banderita-tapa').first();
    const en = new URLSearchParams((await b.getAttribute('href'))!.split('?')[1]).get('en');
    expect(en).toMatch(/^documents\/.+\.md:\d+$/);
    await b.click();
    await page.locator('.documento .resaltado').waitFor();
  });

  it('las fichas descargan PDF y Word, pintan la tapa del PDF y abren el documento', async () => {
    const page = await abrir('#/mesa');
    await page.locator('canvas.tapa-pdf.lista').nth(5).waitFor({ state: 'attached' });
    expect(await page.locator('canvas.tapa-pdf.lista').first().evaluate((c) => (c as HTMLCanvasElement).width)).toBeGreaterThan(0);
    const docs = page.getByRole('region', { name: 'Documentos' });
    expect(await docs.getByRole('listitem').count()).toBe(6);
    for (const [formato, ext] of [['PDF', 'pdf'], ['Word', 'docx']]) {
      const enlace = docs.getByRole('link', { name: `Descargar Manual de usuario en ${formato}` });
      const href = await enlace.getAttribute('href');
      expect(href).toContain(`manual-usuario.${ext}`);
      expect(href).toContain('&download=1');
      expect(await enlace.getAttribute('download')).not.toBeNull();
    }
    // Solo el desactualizado ofrece compilarse.
    expect(await docs.getByRole('button', { name: 'Compilar' }).count()).toBe(1);
    await docs.getByRole('heading', { name: 'Manual de usuario' }).getByRole('link').click();
    await h1(page, 'Manual de usuario').waitFor();
    expect(page.url()).toContain('#/expediente?doc=manual-usuario');
    expect(await page.getByRole('navigation', { name: 'Documentos' }).locator('[aria-current="page"]').textContent()).toContain('Manual de usuario');
  });

  it('compilar lanza la acción del kit y muestra su salida en vivo', async () => {
    const page = await abrir('#/mesa');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/actions') && r.method() === 'POST');
    await page.getByRole('region', { name: 'Documentos' }).getByRole('button', { name: 'Compilar' }).click();
    expect((await pedido).postDataJSON()).toEqual({ name: 'build', args: ['dependencias-licencias'] });
    const consola = page.getByRole('region', { name: 'Salida de la acción' });
    await consola.getByRole('status').filter({ hasText: 'Terminó bien' }).waitFor();
    await consola.getByRole('button', { name: 'Ver salida' }).click();
    const log = await consola.getByRole('log').textContent();
    expect(log).toContain('$ handover build dependencias-licencias');
    expect(log).toContain('Documento generado.');
  });

  it('avisa cuando el código cambió y cuando hay errores que impiden entregar', async () => {
    const conSello = (cambios: Partial<StateResponse['seal']>) => (page: Page) =>
      page.route('**/api/state', async (route) => {
        const res = await route.fetch();
        const s = (await res.json()) as StateResponse;
        Object.assign(s.seal, cambios);
        await route.fulfill({ response: res, json: s });
      });
    const cambiado = await abrir('#/mesa', { antes: conSello({ sameCodeTree: false, dirty: true }) });
    await cambiado.getByText('El código cambió después de ese commit').waitFor();
    await cambiado.getByText('Hay cambios sin confirmar en el repositorio').waitFor();

    // Con algo pendiente de la persona el titular es suyo; sin nada, es el veredicto de la revisión.
    const bloqueado = await abrir('#/mesa', {
      antes: async (page) => {
        await page.route('**/api/inbox', (route) => route.fulfill({ json: { items: [] } }));
        await conSello({ state: 'blocked', errors: 2, blocking: 2 })(page);
      },
    });
    await h1(bloqueado, /impiden/).waitFor();
    expect(await texto(h1(bloqueado, /./))).toBe('2 errores impiden entregar');
  });

  it('vuelve a pedir el estado cuando /api/events avisa de un cambio', async () => {
    let pedidos = 0;
    await abrir('#/mesa', {
      antes: async (page) => {
        await page.route('**/api/state', async (route) => {
          pedidos++;
          await route.continue();
        });
        await page.route('**/api/events', (route) => route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"type":"changed","areas":["state","inbox"]}\n\n' }));
      },
    });
    await expect.poll(() => pedidos, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
  });

  it('cuando falla la API dice qué pasó y deja reintentar', async () => {
    let falla = true;
    const page = await abrir('#/mesa', {
      tolerar: /status of 401/,
      antes: (p) => p.route('**/api/state', (route) => (falla ? route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"x"}' }) : route.continue())),
    });
    const alerta = page.getByRole('alert');
    await alerta.waitFor();
    expect(await alerta.textContent()).toContain('La sesión caducó');
    falla = false;
    await alerta.getByRole('button', { name: 'Reintentar' }).click();
    await h1(page, /^Te toca a ti/).waitFor();
    expect(await page.getByRole('alert').count()).toBe(0);
  });
});

describe('interfaz web: arranque sin paquete', () => {
  /** El servidor de ejemplo respondiendo como uno que abrió `handover ui --agent`. */
  const conAgente = (page: Page) =>
    page.route('**/api/setup', async (ruta) => {
      const respuesta = await ruta.fetch();
      await ruta.fulfill({ response: respuesta, json: { ...((await respuesta.json()) as object), agent: true } });
    });

  it('marca todos o solo los habituales, y sin agente explica que el encargo vendrá después', async () => {
    const page = await abrir('?vacio#/');
    await page.getByRole('button', { name: 'Marcar todos' }).click();
    expect(await page.getByRole('checkbox', { checked: false }).count()).toBe(0);
    await page.getByRole('button', { name: /^Crear el paquete con 11 documentos/ }).waitFor();
    await page.getByRole('button', { name: 'Solo los habituales' }).click();
    await page.getByRole('button', { name: /^Crear el paquete con 6 documentos/ }).waitFor();
    await page.getByText(/con el encargo que te dará la siguiente pantalla/).waitFor();
    expect(await page.getByText(/escribe «listo»/).count()).toBe(0);
  });

  it('con el agente esperando, la selección y la portada piden volver al chat y copiar queda en segundo plano', async () => {
    const page = await abrir('?vacio#/', { antes: conAgente });
    await page.getByText(/vuelve al chat y escribe «listo»/).waitFor();
    await page.getByRole('button', { name: /^Crear el paquete/ }).click();
    const camino = page.getByRole('region', { name: 'Camino de la entrega' });
    await camino.waitFor();
    await page.locator('.siguiente-chat').getByText(/vuelve al chat y escribe «listo»/).waitFor();
    await camino.getByRole('button', { name: /^Escribir|^Corregir/ }).last().click();
    const copiar = camino.getByRole('button', { name: /^(Copiar el encargo: escribir|Revisar el sistema primero)/ });
    expect(await copiar.isVisible()).toBe(false);
    await camino.getByText('Usar otra ventana u otro agente').click();
    expect(await copiar.isVisible()).toBe(true);
    expect(await copiar.getAttribute('class')).toContain('sec');
  });

  /** El repositorio de ejemplo con una aplicación web y una móvil; guarda lo que se envía al crear. */
  const conDosApps = (enviado: unknown[]) => async (page: Page) => {
    await page.route('**/api/setup', async (ruta) => {
      if (ruta.request().method() === 'POST') {
        enviado.push(ruta.request().postDataJSON());
        return ruta.fulfill({ status: 409, json: { error: 'capturado' } });
      }
      const respuesta = await ruta.fetch();
      const apps = { web: [{ dir: 'apps/web', tech: 'next' }], mobile: [{ dir: 'apps/movil', tech: 'Expo' }] };
      await ruta.fulfill({ response: respuesta, json: { ...((await respuesta.json()) as object), apps } });
    });
  };
  const crear = (page: Page) => page.getByRole('button', { name: /^Crear el paquete/ });
  const vista = (page: Page) => page.getByRole('group', { name: /^¿Qué vista muestra el manual/ });

  it('pregunta la vista solo con el manual marcado, con Computadora de partida y sin enviar nada si no se toca', async () => {
    const enviado: Array<Record<string, unknown>> = [];
    const page = await abrir('?vacio#/', {
      tolerar: /409/,
      antes: (p) =>
        p.route('**/api/setup', async (ruta) => {
          if (ruta.request().method() !== 'POST') return ruta.fallback();
          enviado.push(ruta.request().postDataJSON() as Record<string, unknown>);
          await ruta.fulfill({ status: 409, json: { error: 'capturado' } });
        }),
    });
    expect(await vista(page).getByRole('radio', { name: /^Computadora Capturas/ }).isChecked()).toBe(true);
    expect(await page.getByText('¿Las usan las mismas personas').count()).toBe(0);
    // The text fields' width rule must not stretch the radios.
    expect((await vista(page).getByRole('radio', { name: /^Celular/ }).boundingBox())?.width).toBeLessThan(24);
    await crear(page).click();
    await page.getByRole('alert').getByText('capturado').waitFor();
    expect(enviado[0]).not.toHaveProperty('view');
    expect(enviado[0]).not.toHaveProperty('manuals');
    await vista(page).getByRole('radio', { name: /^Celular/ }).check();
    await crear(page).click();
    await expect.poll(() => enviado.length).toBe(2);
    expect(enviado[1].view).toBe('phone');
    await page.getByRole('checkbox', { name: /^Manual de usuario/ }).uncheck();
    expect(await vista(page).count()).toBe(0);
    await crear(page).click();
    await expect.poll(() => enviado.length).toBe(3);
    expect(enviado[2]).not.toHaveProperty('view');
  });

  it('con web y móvil pregunta si las usan las mismas personas: sí, un manual con la vista sugerida', async () => {
    const enviado: unknown[] = [];
    const page = await abrir('?vacio#/', { antes: conDosApps(enviado), tolerar: /409/ });
    await page.getByText(/Hay una aplicación web \(next en apps\/web\) y una móvil \(Expo en apps\/movil\)/).waitFor();
    await crear(page).filter({ hasText: '6 documentos' }).waitFor();
    await page.getByRole('radio', { name: 'Sí: un solo manual' }).check();
    expect(await page.getByRole('radio', { name: /solo donde cambia \(sugerida\)/ }).isChecked()).toBe(true);
    await crear(page).click();
    await expect.poll(() => enviado.length).toBe(1);
    expect(enviado[0]).toMatchObject({ view: 'computer-phone' });
    expect(enviado[0]).not.toHaveProperty('manuals');
  });

  it('con web y móvil y respuesta no: propone los nombres, no crea el segundo solo y deja elegir uno', async () => {
    const enviado: unknown[] = [];
    const page = await abrir('?vacio#/', { antes: conDosApps(enviado), tolerar: /409/ });
    await page.getByRole('radio', { name: 'No: un manual por aplicación' }).check();
    const web = page.getByRole('checkbox', { name: 'Aplicación web' });
    const movil = page.getByRole('checkbox', { name: 'Aplicación móvil' });
    expect([await web.isChecked(), await movil.isChecked()]).toEqual([true, false]);
    await crear(page).filter({ hasText: '6 documentos' }).waitFor();
    await movil.check();
    await crear(page).filter({ hasText: '7 documentos' }).waitFor();
    const titulo = page.getByRole('textbox', { name: 'Título del manual de la aplicación móvil' });
    expect(await titulo.inputValue()).toBe('Manual de usuario: aplicación móvil');
    await titulo.fill('Manual de campo');
    await crear(page).click();
    await expect.poll(() => enviado.length).toBe(1);
    expect(enviado[0]).toMatchObject({ manuals: [{ app: 'web', title: 'Manual de usuario: aplicación web' }, { app: 'mobile', title: 'Manual de campo' }] });
    await web.uncheck();
    await crear(page).click();
    await expect.poll(() => enviado.length).toBe(2);
    expect(enviado[1]).toMatchObject({ manuals: [{ app: 'mobile', title: 'Manual de campo' }] });
    expect(enviado[1]).not.toHaveProperty('view');
    await movil.uncheck();
    expect(await crear(page).isDisabled()).toBe(true);
    await page.getByRole('alert').getByText(/Marca al menos uno/).waitFor();
  });

  it('la vista se cambia desde el documento y dice qué capturas repetir', async () => {
    const enviado: unknown[] = [];
    const lista = (view: string) => ({ etag: 'e1', documents: [{ type: 'manual-usuario', title: 'Manual de usuario', code: 'X-MU-001', included: true, citedBy: [], view }] });
    const page = await abrir('#/expediente?doc=manual-usuario', {
      antes: async (p) => {
        await p.route('**/api/documents', (ruta) => ruta.fulfill({ json: lista('computer') }));
        await p.route('**/api/documents/manual-usuario', (ruta) => {
          // The same address reads the document and changes its entry.
          if (ruta.request().method() !== 'PATCH') return ruta.fallback();
          enviado.push(ruta.request().postDataJSON());
          return ruta.fulfill({ json: { ...lista('phone'), change: { retake: ['inicio'], message: 'Hay que volver a tomar en celular: inicio.' } } });
        });
      },
    });
    const selector = page.getByRole('combobox', { name: 'Vista' });
    expect(await selector.inputValue()).toBe('computer');
    await selector.selectOption('phone');
    await page.getByRole('status').filter({ hasText: 'Hay que volver a tomar en celular: inicio.' }).waitFor();
    expect(enviado).toEqual([{ view: 'phone' }]);
  });

  it('sin agente la portada deja el encargo como siempre', async () => {
    const page = await abrir('#/mesa');
    const camino = page.getByRole('region', { name: 'Camino de la entrega' });
    await camino.getByRole('button', { name: /^Corregir/ }).click();
    await camino.getByRole('button', { name: /^(Copiar el encargo: escribir|Revisar el sistema primero)/ }).waitFor();
    expect(await page.locator('.siguiente-chat').count()).toBe(0);
    expect(await page.getByText('Usar otra ventana u otro agente').count()).toBe(0);
  });

  it('propone los valores del repositorio, bloquea las siglas inválidas y al crear lleva a Entrega', async () => {
    const page = await abrir('?vacio#/');
    await h1(page, 'Prepara la entrega de AppExplorer').waitFor();
    expect(await page.getByLabel('Nombre', { exact: true }).inputValue()).toBe('AppExplorer');
    expect(await page.getByLabel('Versión', { exact: true }).inputValue()).toBe('2.0');
    expect(await page.getByLabel('Siglas').inputValue()).toBe('APP');
    expect(await page.getByRole('checkbox', { checked: true }).count()).toBe(6);
    const crear = page.getByRole('button', { name: /^Crear el paquete con 6 documentos/ });
    expect(await crear.isEnabled()).toBe(true);

    for (const mala of ['A', 'ÁB-1']) {
      await page.getByLabel('Siglas').fill(mala);
      await page.getByText('Usa de 2 a 6 letras o números, sin tildes.').waitFor();
      expect(await page.getByLabel('Siglas').getAttribute('aria-invalid')).toBe('true');
      expect(await crear.isDisabled()).toBe(true);
    }
    await page.getByLabel('Siglas').fill('muni');
    expect(await page.getByLabel('Siglas').inputValue()).toBe('MUNI');
    await page.getByLabel('Cliente (opcional)').fill('Municipalidad');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/setup') && r.method() === 'POST');
    await crear.click();
    expect((await pedido).postDataJSON()).toMatchObject({ name: 'AppExplorer', version: '2.0', prefix: 'MUNI', client: 'Municipalidad', documents: expect.arrayContaining(['manual-usuario', 'manual-tecnico']) });
    await page.getByRole('region', { name: 'Camino de la entrega' }).waitFor();
    expect(page.url()).toContain('#/mesa');
  });
});

describe('interfaz web: por resolver', () => {
  const responsables = (page: Page) => page.getByRole('group', { name: 'Responsable' });
  const filas = (page: Page) => page.getByRole('listbox').getByRole('option');
  const detalle = (page: Page) => page.getByRole('complementary', { name: 'Detalle del pendiente' });

  it('separa por responsable con sus cuentas, filtra por documento y ofrece quitar el filtro', async () => {
    const page = await abrir('#/bandeja');
    await filas(page).first().waitFor();
    await expect.poll(async () => (await responsables(page).getByRole('button').allTextContents()).map((t) => t.replace(/\s+/g, ' '))).toEqual(['Tuyos 10', 'Del agente 7', 'Del kit 6']);
    expect(await filas(page).count()).toBe(10);

    await responsables(page).getByRole('button', { name: /^Del kit/ }).click();
    expect(await pulsado(responsables(page).getByRole('button', { name: /^Del kit/ }))).toBe('true');
    expect(await filas(page).count()).toBe(6);
    await page.getByRole('combobox', { name: 'Documento' }).selectOption('diccionario-datos');
    await page.getByText('No hay pasos mecánicos pendientes en este documento.').waitFor();
    expect(await filas(page).count()).toBe(0);
    await page.getByRole('combobox', { name: 'Documento' }).selectOption('');
    expect(await filas(page).count()).toBe(6);
  });

  it('las flechas, Inicio y Fin mueven la selección y el detalle la sigue', async () => {
    const page = await abrir('#/bandeja');
    await filas(page).first().waitFor();
    const elegida = async () => {
      const marcadas = await filas(page).evaluateAll((f) => f.map((x) => x.getAttribute('aria-selected')));
      return marcadas.indexOf('true');
    };
    await filas(page).first().focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect.poll(elegida).toBe(2);
    await page.keyboard.press('ArrowUp');
    await expect.poll(elegida).toBe(1);
    const titulo = await filas(page).nth(1).locator('.titulo').textContent();
    await detalle(page).getByRole('heading', { level: 2, name: titulo! }).waitFor();
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-selected'))).toBe('true');
    await page.keyboard.press('End');
    await expect.poll(elegida).toBe(9);
    await page.keyboard.press('Home');
    await expect.poll(elegida).toBe(0);
  });

  it('responder guarda la nota, marca la fila como respondida y avanza a la siguiente', async () => {
    const page = await abrir('#/bandeja');
    await filas(page).first().waitFor();
    const primera = filas(page).first();
    const titulo = (await primera.locator('.titulo').textContent())!;
    await detalle(page).getByRole('heading', { name: titulo }).waitFor();
    await detalle(page).getByLabel('Fragmento del archivo').getByText('El soporte atiende de').waitFor();
    const guardar = detalle(page).getByRole('button', { name: 'Guardar' });
    expect(await guardar.isDisabled()).toBe(true);
    await detalle(page).getByRole('textbox', { name: 'Escribe el dato que falta' }).fill('Ana Pérez, analista de QA');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await guardar.click();
    const cuerpo = (await pedido).postDataJSON() as NewReviewRequest;
    expect(cuerpo).toMatchObject({
      kind: 'answer',
      target: { document: 'manual-usuario', file: 'documents/manual-usuario/manual.md', line: 211 },
      prompt: titulo,
      reply: 'Ana Pérez, analista de QA',
      inboxId: 'human-placeholder-5',
    });
    expect(cuerpo.target.sha256).toMatch(/^[0-9a-f]{64}$/);

    // La respondida pasa al final de su grupo; se avanza a la siguiente por responder.
    const respondida = filas(page).filter({ hasText: titulo });
    await respondida.filter({ hasText: 'Respondida' }).waitFor();
    await responsables(page).getByRole('button', { name: /^Tuyos 9/ }).waitFor();
    const elegida = page.getByRole('listbox').getByRole('option', { selected: true });
    await expect.poll(() => elegida.textContent()).not.toContain(titulo);
    expect(await elegida.textContent()).not.toContain('Respondida');
    expect(await detalle(page).getByRole('textbox').inputValue()).toBe('');
    await respondida.click();
    await detalle(page).getByText('Ana Pérez, analista de QA').waitFor();
  });

  it('si el guardado falla conserva lo escrito y muestra el error del servidor', async () => {
    const page = await abrir('#/bandeja', {
      tolerar: /status of 409/,
      antes: (p) => p.route('**/api/review', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'review.yaml cambió mientras escribías.' }) }) : route.continue())),
    });
    const campo = detalle(page).getByRole('textbox', { name: 'Escribe el dato que falta' });
    await campo.fill('Ana');
    await campo.press('Control+Enter');
    const alerta = detalle(page).getByRole('alert');
    await alerta.waitFor();
    expect(await alerta.textContent()).toContain('review.yaml cambió mientras escribías. No se guardó tu respuesta');
    expect(await campo.inputValue()).toBe('Ana');
    expect(await filas(page).filter({ hasText: 'Respondida' }).count()).toBe(0);
  });

  it('un pendiente del kit se corre desde su detalle', async () => {
    const page = await abrir('#/bandeja?owner=kit');
    await filas(page).filter({ hasText: 'Dependencias y licencias está desactualizado' }).click();
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/actions') && r.method() === 'POST');
    await detalle(page).getByRole('button', { name: 'Recompilar el documento' }).click();
    expect((await pedido).postDataJSON()).toEqual({ name: 'build', args: ['dependencias-licencias'] });
    await page.getByRole('region', { name: 'Salida de la acción' }).getByRole('status').filter({ hasText: 'Terminó bien' }).waitFor();
  });
});

/** Elige con la selección del navegador desde `desde` hasta `hasta` (incluido) dentro de la hoja y suelta el ratón. */
async function elegirTexto(page: Page, desde: string, hasta = desde): Promise<void> {
  await page.evaluate(
    ([a, b]) => {
      const hoja = document.querySelector('.documento') as HTMLElement;
      const walker = document.createTreeWalker(hoja, NodeFilter.SHOW_TEXT);
      let ini: [Node, number] | null = null;
      let fin: [Node, number] | null = null;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n.textContent ?? '';
        if (!ini && t.includes(a)) ini = [n, t.indexOf(a)];
        if (ini && !fin) {
          const i = t.indexOf(b, n === ini[0] ? ini[1] : 0);
          if (i >= 0) fin = [n, i + b.length];
        }
      }
      if (!ini || !fin) throw new Error('No se encontró el texto a elegir');
      const r = document.createRange();
      r.setStart(ini[0], ini[1]);
      r.setEnd(fin[0], fin[1]);
      const s = window.getSelection()!;
      s.removeAllRanges();
      s.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    },
    [desde, hasta],
  );
}

describe('interfaz web: lector', () => {
  const panel = (page: Page) => page.getByRole('complementary', { name: 'Índice, notas y avisos' });
  const pestana = (page: Page, nombre: string) => panel(page).getByRole('group', { name: 'Contenido del panel' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
  const resaltado = (page: Page) => page.locator('.documento .resaltado');
  const marcas = (page: Page) => page.evaluate(() => (CSS as unknown as { highlights: Map<string, { size: number }> }).highlights.get('ancla')?.size ?? 0);
  const lector = async (opciones?: Opciones): Promise<Page> => {
    const page = await abrir('#/expediente?doc=manual-usuario', opciones);
    await page.locator('.documento h2').first().waitFor();
    return page;
  };

  it('en móvil las banderitas no tapan el texto', async () => {
    const page = await lector({ ancho: 390 });
    await page.locator('.banderita').first().waitFor();
    await expect
      .poll(() => page.evaluate(() => {
        const texto = (document.querySelector('.documento') as HTMLElement).getBoundingClientRect().right;
        return [...document.querySelectorAll('.banderita:not(.despegada)')].every((s) => s.getBoundingClientRect().left >= texto);
      }))
      .toBe(true);
  });

  it('el índice lleva al apartado', async () => {
    const page = await lector();
    await panel(page).getByRole('button', { name: 'Rutas guardadas', exact: true }).click();
    await expect.poll(() => resaltado(page).textContent()).toBe('Rutas guardadas');
    await expect.poll(() => resaltado(page).evaluate((e) => e.getBoundingClientRect().top < window.innerHeight)).toBe(true);
  });

  it('marca los pasajes comentados, lista las notas y lleva al pasaje', async () => {
    const page = await lector();
    await pestana(page, 'Notas').click();
    expect(await texto(pestana(page, 'Notas'))).toBe('Notas 3');
    await expect.poll(() => marcas(page)).toBe(2);
    // La nota cuya cita ya no está marca el bloque entero y lo dice.
    expect(await page.locator('.documento .ancla-marca').getAttribute('data-src')).toMatch(/manual\.md:32$/);
    await panel(page).getByRole('button').filter({ hasText: 'El texto cambió después de escribirla' }).waitFor();
    const resueltas = panel(page).getByText('Resueltas (1)');
    expect(await panel(page).getByText('Cada usuario puede guardar hasta 50 rutas').isVisible()).toBe(false);
    await resueltas.click();
    await panel(page).getByText('Cada usuario puede guardar hasta 50 rutas').waitFor();
    await panel(page).getByRole('button').filter({ hasText: 'diez caracteres' }).click();
    await expect.poll(() => resaltado(page).textContent()).toContain('una contraseña de al menos ocho caracteres');
    await page.getByRole('dialog', { name: 'Nota' }).getByText(/R-0101/).waitFor();
  });

  it('seleccionar un pasaje y pulsar C abre el formulario; Escape lo cierra', async () => {
    const page = await lector();
    await elegirTexto(page, 'se puede abrir sin conexión');
    await page.getByRole('button', { name: 'Comentar', exact: true }).waitFor();
    await page.keyboard.press('c');
    const globo = page.getByRole('dialog', { name: 'Comentar el pasaje' });
    const campo = globo.getByRole('textbox', { name: 'Qué hay que cambiar aquí' });
    await campo.waitFor();
    await expect.poll(() => campo.evaluate((c) => c === document.activeElement)).toBe(true);
    await page.keyboard.press('Escape');
    await globo.waitFor({ state: 'detached' });
  });

  it('comentar un pasaje lo guarda con su destino, lo resalta, lo lista y se puede descartar', async () => {
    const page = await lector();
    await pestana(page, 'Notas').click();
    await expect.poll(() => marcas(page)).toBe(2);
    await elegirTexto(page, 'se puede abrir sin conexión');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    const globo = page.getByRole('dialog', { name: 'Comentar el pasaje' });
    await globo.getByRole('textbox').fill('Aclarar cómo se descargan las rutas.');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await globo.getByRole('button', { name: 'Comentar' }).click();
    expect((await pedido).postDataJSON()).toEqual({
      kind: 'comment',
      target: { document: 'manual-usuario', file: 'documents/manual-usuario/manual.md', line: 38, lineEnd: 38, sha256: null, quote: 'se puede abrir sin conexión' },
      prompt: 'Aclarar cómo se descargan las rutas.',
    });
    const enLista = panel(page).getByRole('button').filter({ hasText: 'Aclarar cómo se descargan' });
    await enLista.waitFor();
    await expect.poll(() => marcas(page)).toBe(3);
    await expect.poll(() => texto(pestana(page, 'Notas'))).toBe('Notas 4');

    await enLista.click();
    const descartado = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/api/review/R-'));
    await page.getByRole('dialog', { name: 'Nota' }).getByRole('button', { name: 'Descartar' }).click();
    expect((await descartado).postDataJSON()).toEqual({ status: 'dismissed' });
    await enLista.waitFor({ state: 'detached' });
    await expect.poll(() => marcas(page)).toBe(2);
  });

  it('una selección de varios bloques toma la primera y la última línea; una demasiado larga no se guarda', async () => {
    const page = await lector();
    await elegirTexto(page, 'Este manual explica', 'escribe a ');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await page.getByRole('dialog').getByRole('textbox').fill('Revisar la apertura.');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await page.getByRole('dialog').getByRole('button', { name: 'Comentar' }).click();
    const { target } = (await pedido).postDataJSON() as NewReviewRequest;
    expect([target.line, target.lineEnd]).toEqual([12, 14]);
    expect(target.quote?.startsWith('Este manual explica')).toBe(true);
    await page.getByRole('dialog').waitFor({ state: 'detached' });

    await elegirTexto(page, 'Abre la aplicación', 'hora de Lima');
    await page.keyboard.press('c');
    const globo = page.getByRole('dialog', { name: 'Comentar el pasaje' });
    expect(await globo.getByRole('alert').textContent()).toContain('el máximo es 500');
    expect(await globo.getByRole('textbox').count()).toBe(0);
  });

  it('una pregunta se lee y se responde desde el texto', async () => {
    const page = await lector();
    const marca = page.getByRole('article').getByRole('button', { name: 'Pregunta para ti. Responder: ¿Desde qué hora atiende la mesa de ayuda?' });
    await marca.click();
    const globo = page.getByRole('dialog', { name: 'Responder el dato que falta' });
    await globo.getByText('¿Desde qué hora atiende la mesa de ayuda?').waitFor();
    await globo.getByRole('textbox', { name: 'Escribe el dato que falta' }).fill('8:00');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await globo.getByRole('button', { name: 'Responder' }).click();
    expect((await pedido).postDataJSON()).toMatchObject({ kind: 'answer', prompt: '¿Desde qué hora atiende la mesa de ayuda?', reply: '8:00', target: { document: 'manual-usuario', file: 'documents/manual-usuario/manual.md' } });
    await globo.waitFor({ state: 'detached' });
    await expect.poll(() => marca.getAttribute('class')).toContain('respondida');
    // La respuesta se lee en su sitio y la otra pregunta de la misma línea sigue abierta.
    expect(await marca.getAttribute('data-respuesta')).toBe('8:00');
    const otra = page.getByRole('article').getByRole('button', { name: /¿Hasta qué hora/ });
    expect(await otra.getAttribute('class')).not.toContain('respondida');
    await otra.click();
    const rapida = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await globo.getByRole('button', { name: 'Lo define el cliente' }).click();
    expect((await rapida).postDataJSON()).toMatchObject({ prompt: '¿Hasta qué hora atiende la mesa de ayuda?', reply: 'Lo define el cliente' });
    await globo.waitFor({ state: 'detached' });
    await marca.press('Enter');
    await globo.getByText('8:00').waitFor();
    await globo.getByRole('textbox', { name: 'Cambiar la respuesta' }).waitFor();
  });

  it('lo que no es pregunta dice de quién es y qué falta', async () => {
    const page = await lector();
    const texto_ = page.getByRole('article');
    const globo = page.getByRole('dialog', { name: 'Responder el dato que falta' });
    await texto_.getByRole('button', { name: 'Sin comprobar. Ver' }).click();
    await globo.getByText('Falta comprobar: requiere un teléfono sin datos móviles').waitFor();
    await page.keyboard.press('Escape');
    await texto_.getByRole('button', { name: 'Falta un dato. Ver' }).click();
    await globo.getByText('El agente no explicó qué falta aquí.').waitFor();
    expect(await globo.getByRole('button', { name: 'No aplica' }).count()).toBe(0);
  });

  it('un aviso de la revisión ubica su pasaje', async () => {
    const page = await lector();
    await pestana(page, 'Avisos').click();
    // Cada aviso tiene su propio destino y siempre responde, también si ya estaba elegido.
    const avisos = panel(page).locator('.avisos li > button');
    const n = await avisos.count();
    expect(n).toBeGreaterThan(3);
    expect(await texto(pestana(page, 'Avisos'))).toBe(`Avisos ${n}`);
    for (let i = 0; i < n; i++) {
      await avisos.nth(i).click();
      await expect.poll(() => avisos.nth(i).getAttribute('aria-current')).toBe('true');
      await page.locator('.globo').waitFor();
      expect(await resaltado(page).evaluate((e) => { const y = e.getBoundingClientRect(); return y.bottom > 0 && y.top < window.innerHeight; })).toBe(true);
    }
  });

  it('varios [por confirmar] iguales llevan cada uno al suyo', async () => {
    const html = Array.from({ length: 12 }, (_, i) => `<p data-src="documents/manual-usuario/manual.md:${10 + i * 2}">Dato ${i}: ${'texto '.repeat(120)} [por confirmar].</p>`).join('');
    const lint = [10, 20, 32].map((line) => ({ line, file: 'documents/manual-usuario/manual.md', rule: 'unresolved-marker', severity: 'warning', message: 'Marcador sin resolver encontrado: "[por confirmar]".' }));
    const page = await abrir('#/expediente?doc=manual-usuario', {
      antes: (p) => p.route('**/api/documents/manual-usuario', async (q) => q.fulfill({ json: { ...(await (await q.fetch()).json()), html, lint } })),
    });
    await pestana(page, 'Avisos').click();
    const avisos = panel(page).locator('.avisos li > button');
    await expect.poll(() => avisos.count()).toBe(12);
    for (const i of [11, 0, 6]) {
      await avisos.nth(i).click();
      await expect.poll(() => resaltado(page).evaluate((e) => e.closest('p')!.textContent!.split(':')[0])).toBe(`Dato ${i}`);
    }
  });

  it('las banderitas se recorren con N y se despegan al responder', async () => {
    const page = await lector();
    const pasador = page.getByRole('group', { name: 'Recorrer las banderitas' });
    const total = await page.locator('.banderita:not(.despegada)').count();
    await pasador.getByText(`${total} por resolver`).waitFor();
    await page.keyboard.press('n');
    await pasador.getByText(`1 de ${total}`).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.banderita.b-falta').first().click();
    await page.getByRole('dialog', { name: 'Responder el dato que falta' }).getByRole('textbox').fill('8:00');
    await page.keyboard.press('Control+Enter');
    await expect.poll(() => page.locator('.banderita.despegada').count()).toBeGreaterThan(0);
    await expect.poll(() => page.locator('.banderita:not(.despegada)').count()).toBeLessThan(total);
  });

  it('la vista PDF muestra las páginas, salta a una y cambia el zoom', async () => {
    const page = await lector();
    await page.getByRole('group', { name: 'Cómo verlo' }).getByRole('button', { name: 'PDF' }).click();
    const barra = page.getByRole('toolbar', { name: 'Controles del PDF' });
    await barra.getByText('de 3').waitFor();
    await page.getByRole('img', { name: 'Página 1' }).locator('canvas').waitFor();
    const ancho = async () => (await page.getByRole('img', { name: 'Página 1' }).boundingBox())!.width;
    const alCien = await ancho();

    const numero = barra.getByRole('spinbutton', { name: 'Página' });
    await numero.fill('3');
    await numero.press('Enter');
    await page.getByRole('img', { name: 'Página 3' }).locator('canvas').waitFor();
    await expect.poll(() => numero.inputValue()).toBe('3');
    expect(await barra.getByRole('button', { name: 'Página siguiente' }).isDisabled()).toBe(true);
    await barra.getByRole('button', { name: 'Página anterior' }).click();
    await expect.poll(() => numero.inputValue()).toBe('2');

    await barra.getByRole('button', { name: 'Acercar' }).click();
    await barra.getByRole('button', { name: '125 %' }).waitFor();
    await expect.poll(ancho).toBeGreaterThan(alCien);
    await barra.getByRole('button', { name: '125 %' }).click();
    await barra.getByRole('button', { name: '100 %' }).waitFor();
    await barra.getByRole('button', { name: 'Alejar' }).click();
    await barra.getByRole('button', { name: '80 %' }).waitFor();
    await expect.poll(ancho).toBeLessThan(alCien);
  });
});

describe('interfaz web: capturas y diagramas', () => {
  const galeria = async (opciones?: Opciones): Promise<Page> => {
    const page = await abrir('#/evidencia', opciones);
    await page.locator('.miniatura').first().waitFor();
    return page;
  };
  const abrirImagen = (page: Page, nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
  const visor = (page: Page) => page.getByRole('dialog', { name: /^Visor:/ });
  const zoom = async (page: Page) => Number((await visor(page).getByTitle('Tamaño real (1)').textContent())!.replace(/\D/g, ''));

  it('filtra por tipo y por lo que requiere atención', async () => {
    const page = await galeria();
    const filtros = page.getByRole('group', { name: 'Qué imágenes ver' });
    for (const [nombre, n] of [['Todas', 10], ['Capturas', 7], ['Diagramas', 3], ['Requieren atención', 5]] as const) {
      const boton = filtros.getByRole('button', { name: `${nombre} ${n}` });
      await boton.click();
      await expect.poll(() => page.locator('.miniatura').count()).toBe(n);
      expect(await pulsado(boton)).toBe('true');
    }
  });

  it('cuando nada requiere atención lo dice', async () => {
    const vigente = { kind: 'capture', document: 'manual-usuario', file: 'documents/manual-usuario/captures/a.png', url: '/api/asset?path=a.png', state: 'fresh', source: 'a', orphan: false, missingRecipe: false, width: 10, height: 10, usedIn: [], sourceFile: null, sourceText: null };
    const page = await abrir('#/evidencia?ver=atencion', { antes: (p) => p.route('**/api/evidence', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [vigente] }) })) });
    await page.getByText('Ninguna imagen requiere atención: todas están vigentes y en uso.').waitFor();
  });

  it('el visor hace zoom con botones y teclado, pasa de imagen, va a pantalla completa y se cierra con Escape', async () => {
    const page = await galeria();
    await abrirImagen(page, 'Pantalla inicio');
    await visor(page).waitFor();
    await visor(page).locator('img').waitFor();
    await expect.poll(() => visor(page).locator('img').getAttribute('style')).toContain('scale');
    // El ajuste a la ventana se calcula al abrirse el diálogo: se espera a que deje de cambiar.
    let ajuste = -1;
    await expect.poll(async () => { const antes = ajuste; ajuste = await zoom(page); return ajuste === antes; }, { interval: 200 }).toBe(true);

    await visor(page).getByRole('button', { name: 'Acercar' }).click();
    await expect.poll(() => zoom(page)).toBeGreaterThan(ajuste);
    await page.keyboard.press('0');
    await expect.poll(() => zoom(page)).toBe(ajuste);
    await page.keyboard.press('+');
    await expect.poll(() => zoom(page)).toBeGreaterThan(ajuste);
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    await expect.poll(() => zoom(page)).toBeLessThan(ajuste);
    await page.keyboard.press('1');
    await expect.poll(() => zoom(page)).toBe(100);

    const nav = visor(page).getByRole('navigation', { name: 'Imágenes' });
    await nav.getByText('1 de 10').waitFor();
    await nav.getByRole('button', { name: 'Imagen siguiente' }).click();
    await nav.getByText('2 de 10').waitFor();
    await page.getByRole('dialog', { name: 'Visor: Pantalla buscar ruta' }).waitFor();
    await page.keyboard.press('ArrowLeft');
    await nav.getByText('1 de 10').waitFor();
    await nav.getByRole('button', { name: 'Imagen anterior' }).click();
    await nav.getByText('10 de 10').waitFor();
    await page.keyboard.press('ArrowRight');
    await nav.getByText('1 de 10').waitFor();

    const completa = () => page.evaluate(() => document.fullscreenElement !== null);
    await page.keyboard.press('f');
    await expect.poll(completa).toBe(true);
    await expect.poll(() => pulsado(visor(page).getByRole('button', { name: 'Pantalla completa' }))).toBe('true');
    await page.keyboard.press('f');
    await expect.poll(completa).toBe(false);

    await page.keyboard.press('Escape');
    await visor(page).waitFor({ state: 'detached' });
  });

  it('el detalle dice dónde aparece y cómo se genera, y permite pedir un cambio', async () => {
    const page = await galeria();
    await abrirImagen(page, 'Pantalla buscar ruta');
    const detalle = visor(page).getByRole('complementary', { name: 'Detalle de la imagen' });
    expect(await detalle.getByLabel('Comando de recaptura').textContent()).toBe('handover recapture --only buscar-ruta');
    await detalle.getByRole('textbox', { name: 'Qué debe cambiar en la captura' }).fill('Usar datos de Arequipa.');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await detalle.getByRole('button', { name: 'Pedir' }).click();
    expect((await pedido).postDataJSON()).toMatchObject({ kind: 'edit-request', target: { document: 'manual-usuario', file: 'documents/manual-usuario/captures/buscar-ruta.png', line: null }, prompt: 'Pantalla buscar ruta: Usar datos de Arequipa.' });
    await detalle.getByRole('listitem').filter({ hasText: 'Usar datos de Arequipa.' }).waitFor();

    await detalle.getByRole('button', { name: 'Manual de usuario, línea 26' }).click();
    await h1(page, 'Manual de usuario').waitFor();
    expect(page.url()).toContain('en=documents');
    await visor(page).waitFor({ state: 'detached' });
  });

  it('un diagrama muestra su fuente y se puede regenerar', async () => {
    const page = await galeria();
    await abrirImagen(page, 'Diagrama de despliegue');
    const detalle = visor(page).getByRole('complementary', { name: 'Detalle de la imagen' });
    await detalle.getByText('Desactualizada').waitFor();
    expect(await detalle.getByLabel('Fuente del diagrama').textContent()).toContain('flowchart LR');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/actions') && r.method() === 'POST');
    await detalle.getByRole('button', { name: 'Regenerar diagramas' }).click();
    expect((await pedido).postDataJSON()).toEqual({ name: 'diagrams', args: [] });
    await visor(page).getByRole('button', { name: 'Detalle' }).click();
    await detalle.waitFor({ state: 'detached' });
  });
});

describe('interfaz web: buscador', () => {
  const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Buscar en la entrega' });
  const buscar = async (consulta: string): Promise<Page> => {
    const page = await abrir('#/mesa');
    await page.getByRole('region', { name: 'Camino de la entrega' }).waitFor();
    await page.keyboard.press('Control+k');
    await dialogo(page).getByRole('combobox').fill(consulta);
    return page;
  };

  it('encuentra un apartado de un documento y navega a él', async () => {
    const page = await buscar('primeros pasos');
    await dialogo(page).getByRole('option', { name: /Primeros pasos.*Manual de usuario/ }).waitFor();
    await page.keyboard.press('Enter');
    await dialogo(page).waitFor({ state: 'detached' });
    await h1(page, 'Manual de usuario').waitFor();
    expect(page.url()).toContain('a=primeros-pasos');
    await expect.poll(() => page.locator('.documento .resaltado').textContent()).toBe('Primeros pasos');
  });

  it('dice cuando nada coincide y se cierra con Escape', async () => {
    const page = await buscar('zzzz');
    await dialogo(page).getByText('Nada coincide con «zzzz».').waitFor();
    expect(await dialogo(page).getByRole('option').count()).toBe(0);
    await page.keyboard.press('Escape');
    await dialogo(page).waitFor({ state: 'detached' });
  });
});

describe('interfaz web: paneles', () => {
  it('los anchos se cambian con el teclado sobre el separador y persisten al recargar', async () => {
    const page = await abrir('#/expediente?doc=manual-usuario');
    await page.locator('.documento h2').first().waitFor();
    for (const [nombre, tecla, contenedor] of [['Ancho de la barra lateral', 'ArrowRight', '.lateral'], ['Ancho del panel', 'ArrowLeft', '.panel']] as const) {
      const tirador = page.getByRole('separator', { name: nombre });
      const antes = Number(await tirador.getAttribute('aria-valuenow'));
      const anchoAntes = (await page.locator(contenedor).boundingBox())!.width;
      await tirador.press(tecla);
      await expect.poll(() => tirador.getAttribute('aria-valuenow')).toBe(String(antes + 16));
      await expect.poll(async () => (await page.locator(contenedor).boundingBox())!.width).toBeGreaterThan(anchoAntes);
      await page.reload();
      await page.locator('.documento h2').first().waitFor();
      expect(await tirador.getAttribute('aria-valuenow')).toBe(String(antes + 16));
    }
  });

  it('la barra lateral se pliega, conserva los nombres de sus enlaces y lo recuerda', async () => {
    const page = await abrir('#/mesa');
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    const ancho = async () => (await page.locator('.lateral').boundingBox())!.width;
    await page.getByRole('navigation', { name: 'Documentos' }).waitFor();
    await page.getByRole('button', { name: 'Plegar la barra lateral' }).click();
    await expect.poll(ancho).toBeLessThan(80);
    expect(await page.getByRole('navigation', { name: 'Documentos' }).count()).toBe(0);
    expect(await page.getByRole('separator', { name: 'Ancho de la barra lateral' }).count()).toBe(0);
    await page.reload();
    await page.getByRole('button', { name: 'Desplegar la barra lateral' }).waitFor();
    await secciones.getByRole('link', { name: 'Datos y licencias' }).click();
    await h1(page, 'Datos y licencias').waitFor();
    await page.getByRole('button', { name: 'Desplegar la barra lateral' }).click();
    await expect.poll(ancho).toBeGreaterThan(180);
  });
});

describe('interfaz web: datos y licencias', () => {
  const lista = (page: Page, nombre: string) => page.getByRole('listbox', { name: nombre });
  const detalle = (page: Page) => page.getByRole('complementary', { name: 'Detalle de la fila' });
  const datos = async (opciones?: Opciones): Promise<Page> => {
    const page = await abrir('#/datos', opciones);
    await lista(page, 'Dependencias').getByRole('option').first().waitFor();
    return page;
  };

  it('muestra las tres secciones, filtra por atención y busca por nombre', async () => {
    const page = await datos();
    for (const t of ['Dependencias', 'Esquema', 'API']) await page.getByRole('heading', { level: 2, name: new RegExp(`^${t}`) }).waitFor();
    const filas = lista(page, 'Dependencias').getByRole('option');
    expect(await filas.count()).toBe(4);
    await page.getByRole('button', { name: 'Todas', exact: true }).click();
    await expect.poll(() => filas.count()).toBe(41);
    await page.getByLabel('Buscar por nombre').fill('fastify');
    await expect.poll(() => filas.count()).toBe(1);
  });

  it('una licencia sin leer explica cómo registrarla y el propósito se guarda con If-Match', async () => {
    const page = await datos();
    const filas = lista(page, 'Dependencias').getByRole('option');
    await filas.filter({ hasText: '@arequipa/geoid' }).click();
    await detalle(page).getByText('bajo licenses').waitFor();
    await filas.filter({ hasText: 'maplibre-gl' }).click();
    await detalle(page).getByLabel('Propósito').fill('Dibuja el mapa de rutas.');
    const pedido = page.waitForRequest((r) => r.method() === 'PATCH');
    await detalle(page).getByRole('button', { name: 'Guardar', exact: true }).click();
    const req = await pedido;
    expect(req.headers()['if-match']).toBe('"n0"');
    expect(req.postDataJSON()).toEqual({ key: 'maplibre-gl@4.7.1', field: 'purpose', value: 'Dibuja el mapa de rutas.' });
    await page.getByRole('status').filter({ hasText: 'Quedó en notes/dependencies.yaml' }).waitFor();
    await expect.poll(() => filas.count()).toBe(3);
  });

  it('si las notas cambiaron afuera conserva lo escrito y ofrece cargar la versión actual', async () => {
    const page = await datos({ tolerar: /status of 409/ });
    await lista(page, 'Dependencias').getByRole('option').filter({ hasText: 'maplibre-gl' }).click();
    const campo = detalle(page).getByLabel('Propósito');
    await campo.fill('Mi texto a medias');
    await fetch(`${base}api/notes/dependencies`, { method: 'PATCH', headers: { 'If-Match': '"n0"' }, body: JSON.stringify({ key: 'supercluster@8.0.1', field: 'purpose', value: 'Agrupa puntos.' }) });
    await detalle(page).getByRole('button', { name: 'Guardar', exact: true }).click();
    await detalle(page).getByRole('alert').filter({ hasText: 'cambió mientras editabas' }).waitFor();
    expect(await campo.inputValue()).toBe('Mi texto a medias');
    await detalle(page).getByRole('button', { name: 'Cargar la versión actual y descartar mis cambios' }).click();
    await expect.poll(() => campo.inputValue()).toBe('');
  });
});

describe('interfaz web: licencias por proveedor y herramientas', () => {
  it('pide una licencia por proveedor, la guarda para todos y el proveedor deja de estar pendiente', async () => {
    const page = await abrir('#/datos');
    const filas = page.getByRole('listbox', { name: 'Dependencias' }).getByRole('option');
    const proveedor = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 4, name: 'com.acme' }) });
    await proveedor.getByText('3 paquetes; el producto usa 1 directamente y los demás vienen con ellos.').waitFor();
    // Cuatro filas más dos proveedores; sus paquetes no se repiten en la lista.
    await page.getByRole('heading', { level: 2, name: 'Dependencias6' }).waitFor();
    expect(await filas.filter({ hasText: 'com.acme' }).count()).toBe(0);
    await proveedor.getByText('Ver los paquetes').click();
    await proveedor.getByText('com.acme.maps:base@11.0.0').waitFor();

    const guardar = proveedor.getByRole('button', { name: 'Guardar para los 3' });
    expect(await guardar.isDisabled()).toBe(true);
    await proveedor.getByLabel('Licencia', { exact: true }).fill('LicenseRef-Acme-Terms');
    await proveedor.getByLabel('Dónde lo comprobaste (dirección web)').fill('https://acme.example/terms');
    const pedido = page.waitForRequest((r) => r.method() === 'PATCH');
    await guardar.click();
    const req = await pedido;
    expect(req.headers()['if-match']).toBe('"n0"');
    expect(req.postDataJSON()).toEqual({ key: 'com.acme.*', license: 'LicenseRef-Acme-Terms', source: 'https://acme.example/terms' });
    await page.getByRole('status').filter({ hasText: 'licencia de com.acme' }).waitFor();
    await expect.poll(() => proveedor.count()).toBe(0);

    await page.getByRole('button', { name: 'Todas', exact: true }).click();
    await filas.filter({ hasText: 'com.acme.maps:base' }).filter({ hasText: 'LicenseRef-Acme-Terms' }).filter({ hasText: 'Viene con otra dependencia' }).waitFor();
    expect(await page.getByText('Sin licencia').count()).toBe(0);
  });

  it('la pantalla Herramientas ordena por lo que falta, da la orden para instalar y avisa en la barra', async () => {
    const page = await abrir('#/herramientas');
    await page.getByText('Falta una herramienta que esta entrega necesita.').waitFor();
    expect(await page.locator('.herramienta h3').allTextContents()).toEqual(['Chromium (Playwright)', 'Microsoft Word', 'Git', 'Node.js', 'draw.io', 'adb (Android)']);
    const chromium = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Chromium (Playwright)' }) });
    await chromium.getByText('npx playwright install chromium').waitFor();
    await chromium.getByRole('button', { name: 'Copiar' }).waitFor();
    expect(await chromium.locator('.herramienta-estado').textContent()).toBe('Falta');
    const enlace = page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: /^Herramientas/ });
    expect(await texto(enlace)).toBe('Herramientas1');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/tools?refresh=1'));
    await page.getByRole('button', { name: 'Volver a comprobar' }).click();
    await pedido;
  });
});

describe('interfaz web: hallazgos y pruebas', () => {
  const detalle = (page: Page) => page.getByRole('complementary', { name: 'Detalle' });
  const hallazgos = (page: Page) => page.getByRole('listbox', { name: 'Hallazgos' }).getByRole('option');
  const abrirHallazgos = async (opciones?: Opciones): Promise<Page> => {
    const page = await abrir('#/hallazgos', opciones);
    await hallazgos(page).first().waitFor();
    return page;
  };

  it('ordena por gravedad y muestra la corrección y las pruebas con su procedencia', async () => {
    const page = await abrirHallazgos();
    expect(await hallazgos(page).locator('.id').allTextContents()).toEqual(['H-001', 'H-002', 'H-004', 'H-003', 'H-005', 'H-006']);
    await page.getByText('Corregido en 4f2a1c9, incluido en la entrega').waitFor();
    await page.getByText('Corregido en b7c3e19, no está en la entrega').waitFor();
    await page.getByText('1128 de 1128 pasaron').waitFor();
    await page.getByText('Ejecutada por el kit').waitFor();
    await page.getByText('Importada a mano').waitFor();
    await page.getByRole('option').filter({ hasText: 'Web (playwright)' }).click();
    await detalle(page).getByText('guarda una ruta con tres puntos').waitFor();
  });

  it('edita con If-Match y un commit mal escrito muestra el mensaje del servidor', async () => {
    const page = await abrirHallazgos({ tolerar: /status of 400/ });
    await hallazgos(page).filter({ hasText: 'H-003' }).click();
    const commit = detalle(page).getByLabel('Commit de la corrección');
    await commit.fill('zzz');
    await detalle(page).getByRole('button', { name: 'Guardar cambios' }).click();
    await detalle(page).getByRole('alert').filter({ hasText: 'no es un hash de commit válido' }).waitFor();
    expect(await commit.inputValue()).toBe('zzz');
    await commit.fill('abc1234');
    await detalle(page).getByLabel('Estado').selectOption('fixed');
    const pedido = page.waitForRequest((r) => r.method() === 'PATCH');
    await detalle(page).getByRole('button', { name: 'Guardar cambios' }).click();
    const req = await pedido;
    expect(req.headers()['if-match']).toBeTruthy();
    expect(req.postDataJSON()).toEqual({ status: 'fixed', fixCommit: 'abc1234' });
    await detalle(page).getByText('Cambios guardados en findings.yaml.').waitFor();
  });

  it('si el archivo cambió afuera conserva lo escrito y ofrece cargar la versión actual', async () => {
    const page = await abrirHallazgos({ tolerar: /status of 409/ });
    await detalle(page).getByText('Editar estado, commit y nota').click();
    const nota = detalle(page).getByLabel('Nota', { exact: true });
    await nota.fill('Mi nota a medias');
    const { etag } = (await (await fetch(`${base}api/findings`)).json()) as { etag: string };
    await fetch(`${base}api/findings/H-001`, { method: 'PATCH', headers: { 'If-Match': `"${etag}"` }, body: JSON.stringify({ note: 'Nota de otra persona' }) });
    await detalle(page).getByRole('button', { name: 'Guardar cambios' }).click();
    await detalle(page).getByRole('alert').filter({ hasText: 'findings.yaml cambió mientras editabas.' }).waitFor();
    expect(await nota.inputValue()).toBe('Mi nota a medias');
    await detalle(page).getByRole('button', { name: 'Cargar la versión actual y descartar mis cambios' }).click();
    await expect.poll(() => nota.inputValue()).toBe('Nota de otra persona');
  });
});

describe('interfaz web: decisiones, datos y documentos', () => {
  it('decide un hallazgo bloqueante: el motivo es obligatorio y la decisión queda a la vista', async () => {
    const page = await abrir('#/hallazgos');
    const panel = page.getByRole('complementary', { name: 'Detalle' });
    await panel.getByText('Bloqueante: no se puede entregar mientras siga abierto').waitFor();
    const guardar = panel.getByRole('button', { name: 'Guardar decisión' });
    expect(await panel.getByRole('radio').count()).toBe(4);
    expect(await guardar.isDisabled()).toBe(true);

    await panel.getByRole('radio', { name: /^Entregar así/ }).check();
    expect(await guardar.isDisabled()).toBe(true);
    await panel.getByRole('radio', { name: /^Que lo corrija el agente/ }).check();
    await panel.getByLabel('Comentario para el agente (opcional)').fill('Antes del viernes');
    const pedido = page.waitForRequest((q) => q.url().endsWith('/api/review') && q.method() === 'POST');
    await guardar.click();
    expect((await pedido).postDataJSON()).toMatchObject({ kind: 'edit-request', decision: 'agent', target: { finding: 'H-001' }, reply: 'Antes del viernes' });
    await panel.getByRole('status').filter({ hasText: 'Decidiste: que lo corrija el agente.' }).waitFor();
  });

  it('guarda por partes los datos de la entrega y, si el archivo cambió, conserva lo escrito', async () => {
    const claves = ['client.organization', 'client.taxId', 'client.address', 'client.representative.name', 'client.representative.role', 'approver.name', 'approver.role', 'provider.name', 'dates.delivery', 'dates.signature', 'product.name', 'product.version', 'codePrefix'];
    const enviados: unknown[] = [];
    const page = await abrir('#/ficha', {
      tolerar: /status of 409/,
      antes: (p) =>
        p.route('**/api/delivery', (route) => {
          const fields = claves.map((key) => ({ key, value: null, missing: true }));
          if (route.request().method() === 'GET') return route.fulfill({ json: { etag: 'a', fields } });
          enviados.push(route.request().postDataJSON());
          return route.fulfill({ status: 409, json: { error: 'x', etag: 'a', current: { etag: 'a', fields } } });
        }),
    });
    await page.getByText('Faltan 13 datos.').waitFor();
    const campo = page.getByLabel('Nombre de la organización');
    await campo.fill('Municipalidad Demo');
    await page.getByRole('button', { name: 'Guardar datos' }).click();
    await page.getByRole('alert').filter({ hasText: 'lo que escribiste sigue aquí' }).waitFor();
    expect(enviados).toEqual([{ values: { 'client.organization': 'Municipalidad Demo' } }]);
    expect(await campo.inputValue()).toBe('Municipalidad Demo');
  });

  it('un dato que falta es una banderita amarilla que abre el formulario en ese campo', async () => {
    const page = await abrir('#/mesa', {
      antes: async (p) => {
        await p.route('**/api/state', async (route) => {
          const res = await route.fetch();
          const s = (await res.json()) as StateResponse;
          const f = s.folios[0];
          Object.assign(f, { pending: 0, lintWarnings: 0, lintErrors: 0, dataMissing: [{ field: 'client.organization', places: [{ file: null, line: null }] }] });
          await route.fulfill({ response: res, json: s });
        });
        await p.route('**/api/documents/manual-usuario', async (route) => {
          const res = await route.fetch();
          const d = (await res.json()) as DocumentView;
          const origin = { kind: 'delivery' as const, fields: ['client.organization'] };
          d.lint = [
            { line: null, file: null, rule: 'template-placeholder', severity: 'warning', message: 'portada', origin: { ...origin, cover: true } },
            { line: 10, file: 'documents/manual-usuario/manual.md', rule: 'template-placeholder', severity: 'warning', message: 'Marcador "AppExplorer".', origin },
          ];
          await route.fulfill({ response: res, json: d });
        });
        await p.route('**/api/delivery', (route) => route.fulfill({ json: { etag: 'a', fields: ['client.organization', 'client.taxId', 'client.address', 'client.representative.name', 'client.representative.role', 'approver.name', 'approver.role', 'provider.name', 'dates.delivery', 'dates.signature', 'product.name', 'product.version', 'codePrefix'].map((key) => ({ key, value: null, missing: true })) } }));
      },
    });
    const ficha = page.getByRole('region', { name: 'Documentos' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Manual de usuario' }) });
    await ficha.getByText('Compilado, falta 1 dato de la entrega').waitFor();
    expect(await ficha.getByRole('link', { name: 'falta 1 dato de la entrega' }).getAttribute('href')).toBe('#/ficha?campo=client.organization');

    await ficha.getByRole('link', { name: 'Abrir Manual de usuario' }).or(ficha.getByRole('heading', { name: 'Manual de usuario' }).getByRole('link')).first().click();
    await page.getByRole('button', { name: /^Por responder: Falta un dato de la entrega: nombre de la organización/ }).waitFor();
    await page.getByRole('button', { name: /^Avisos/ }).click();
    const datos = page.getByRole('region', { name: 'Datos que faltan' });
    expect(await texto(datos)).toContain('Falta un dato de la entrega: nombre de la organizaciónEn la portada y en 1 lugar del texto');
    await datos.getByRole('button', { name: 'Completar nombre de la organización' }).click();
    await h1(page, 'Datos de la entrega').waitFor();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('dat-client-organization');
  });

  it('deja un documento escrito fuera de la entrega con confirmación y lo vuelve a incluir, también a 375 px', async () => {
    const page = await abrir('#/mesa', { ancho: 375, alto: 800 });
    const docs = page.getByRole('region', { name: 'Documentos' });
    const boton = docs.getByRole('button', { name: 'Dejar Manual de usuario fuera de la entrega' });
    await boton.focus();
    await page.keyboard.press('Enter');
    const confirmar = docs.getByRole('group', { name: /Confirmar que Manual de usuario/ });
    await confirmar.getByText('Su texto se conserva').waitFor();
    await confirmar.getByText('Lo cita: Manual técnico.', { exact: false }).waitFor();
    await confirmar.getByRole('button', { name: 'Dejar fuera' }).click();

    await docs.getByRole('status').filter({ hasText: 'quedó fuera de la entrega' }).waitFor();
    await expect.poll(() => docs.getByRole('heading', { name: 'Manual de usuario' }).count()).toBe(0);
    await docs.getByText('Fuera de la entrega (1)').click();
    await docs.getByRole('button', { name: 'Volver a incluir Manual de usuario' }).click();
    await docs.getByRole('heading', { name: 'Manual de usuario' }).waitFor();
    expect(await docs.getByText('Fuera de la entrega (1)').count()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

describe('interfaz web: qué pasa con lo respondido', () => {
  it('tras guardar avisa que el agente no lo ha aplicado, ofrece copiar el aviso y no roba el foco a 375 px', async () => {
    const page = await abrir('#/mesa', { ancho: 375, alto: 800 });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const aviso = page.getByRole('region', { name: 'Para el agente' });
    const campo = page.getByRole('textbox', { name: 'Escribe el dato que falta' });
    await campo.fill('Mesa de ayuda');
    await page.getByRole('button', { name: 'Guardar y seguir' }).click();
    await aviso.getByRole('status').filter({ hasText: /respuesta.*todavía no .* ha aplicado.*No se le envía nada automáticamente/ }).waitFor();
    await expect.poll(() => page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))).toContain('<textarea');
    const caja = (await campo.boundingBox())!;
    expect(caja.y + caja.height).toBeLessThanOrEqual((await aviso.boundingBox())!.y);

    await aviso.getByRole('button', { name: 'Copiar aviso para el agente' }).click();
    const copiado = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiado).toContain('handover review list --open');
    expect(copiado).toContain('handover build --all');
    // En el teléfono el encargo completo queda plegado y el aviso ocupa poco.
    expect((await aviso.boundingBox())!.height).toBeLessThanOrEqual(115);
    await aviso.getByText('Más opciones').click();
    await aviso.getByRole('button', { name: /Copiar el encargo completo: escribir/ }).waitFor();
  });

  it('con documentos sin escribir y sin decisiones el titular habla de escribir y ofrece completar los datos', async () => {
    const page = await abrir('#/mesa', {
      antes: async (p) => {
        await p.route('**/api/state', async (route) => {
          const res = await route.fetch();
          const s = (await res.json()) as StateResponse;
          for (const f of s.folios) f.content = 'template';
          await route.fulfill({ response: res, json: s });
        });
        await p.route('**/api/delivery', (route) => route.fulfill({ json: { etag: 'a', fields: ['client.organization', 'client.taxId', 'client.address', 'client.representative.name', 'client.representative.role', 'approver.name', 'approver.role', 'provider.name', 'dates.delivery', 'dates.signature', 'product.name', 'product.version', 'codePrefix'].map((key) => ({ key, value: null, missing: true })) } }));
        await p.route('**/api/inbox', (route) => route.fulfill({ json: { items: [{ id: 'd', owner: 'human', rule: 'delivery-data', document: null, title: 'Datos de la entrega', detail: null, file: 'handover.yaml', line: null, excerpt: null, occurrences: 11 }] } }));
      },
    });
    await h1(page, 'El paquete está creado. Falta escribirlo').waitFor();
    expect(await page.getByRole('button', { name: /^Escribir/ }).getAttribute('aria-expanded')).toBe('true');
    await page.getByRole('link', { name: 'completar los datos de la entrega' }).click();
    await h1(page, 'Datos de la entrega').waitFor();
  });

  it('un dato opcional se marca «No aplica» y se envía como tal', async () => {
    const enviados: unknown[] = [];
    const page = await abrir('#/ficha', {
      antes: (p) =>
        p.route('**/api/delivery', (route) => {
          const claves = ['client.organization', 'client.taxId', 'client.address', 'client.representative.name', 'client.representative.role', 'approver.name', 'approver.role', 'provider.name', 'dates.delivery', 'dates.signature', 'product.name', 'product.version', 'codePrefix'];
          if (route.request().method() !== 'GET') enviados.push(route.request().postDataJSON());
          return route.fulfill({ json: { etag: 'a', fields: claves.map((key) => ({ key, value: null, missing: true })) } });
        }),
    });
    await page.getByRole('button', { name: 'No aplica: Identificador fiscal' }).click();
    await page.getByRole('button', { name: 'La escribe el cliente al firmar: Fecha de firma' }).click();
    expect(await page.locator('label[for="dat-client-taxId"]').textContent()).toContain('Sin responder');
    await page.getByRole('button', { name: 'Guardar datos' }).click();
    await expect.poll(() => enviados).toEqual([{ values: {}, notApplicable: ['client.taxId', 'dates.signature'] }]);
  });
});

describe('interfaz web: aceptación', () => {
  const marcar = (page: Page, caso: string, resultado: string) => page.getByRole('group', { name: `Resultado de ${caso}` }).getByRole('button', { name: resultado, exact: true });
  const acta = async (opciones?: Opciones): Promise<Page> => {
    const page = await abrir('#/acta', opciones);
    await page.getByText('4 de 8 ejecutados, 1 de 5 críticos conformes').waitFor();
    return page;
  };

  it('marca un resultado con un clic, registra la observación y la promueve a hallazgo', async () => {
    const page = await acta();
    expect(await page.getByRole('listbox').getByRole('option').evaluateAll((f) => f.map((x) => x.getAttribute('data-id')))).toEqual(['PA-004', 'PA-005', 'PA-006', 'PA-007']);
    await marcar(page, 'PA-005', 'Conforme').click();
    await page.getByText('5 de 8 ejecutados, 2 de 5 críticos conformes').waitFor();
    await marcar(page, 'PA-006', 'No conforme').click();
    const form = page.getByRole('form', { name: 'Observación de PA-006' });
    await form.getByLabel('Qué ocurrió').fill('Aparece la acción Aprobar');
    await form.getByRole('button', { name: 'Registrar observación' }).click();
    await page.getByText('OBS-002').waitFor();
    await page.getByRole('button', { name: 'Registrar como hallazgo' }).click();
    await page.getByText('Registrada como hallazgo H-007').waitFor();
    await page.getByText(/No se cumple el criterio de aceptación/).waitFor();
    await page.getByText('Falta el domicilio del cliente').waitFor();
  });

  it('el control de resultado se ve entero en cualquier ancho', async () => {
    const page = await acta();
    for (const ancho of [390, 768, 800, 1024, 1100, 1181, 1440]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await expect
        .poll(() => page.locator('.segmentado').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().right > (e.closest('.fila') as HTMLElement).getBoundingClientRect().right).length), { message: `a ${ancho} px` })
        .toBe(0);
    }
  });

  it('guarda los datos de un caso', async () => {
    const page = await acta();
    await page.getByRole('listbox').getByRole('option').filter({ hasText: 'PA-004' }).click();
    const form = page.getByRole('form', { name: 'Registro de PA-004' });
    await form.getByLabel('Resultado real obtenido').fill('Lista solo ese cliente.');
    await form.getByLabel('Probador').fill('Ana Pérez');
    const pedido = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/cases/PA-004'));
    await form.getByRole('button', { name: 'Guardar datos del caso' }).click();
    expect((await pedido).postDataJSON()).toMatchObject({ actual: 'Lista solo ese cliente.', tester: 'Ana Pérez' });
    await expect.poll(() => form.getByRole('button', { name: 'Guardar datos del caso' }).isDisabled()).toBe(true);
  });

  it('si acceptance.yaml cambió afuera deshace la marca y lo avisa', async () => {
    const page = await acta({ tolerar: /status of 409/ });
    await fetch(`${base}api/acceptance/cases/PA-007`, { method: 'PATCH', body: JSON.stringify({ result: 'pass' }) });
    await marcar(page, 'PA-005', 'Conforme').click();
    await page.getByRole('alert').filter({ hasText: 'acceptance.yaml cambió mientras trabajabas' }).waitFor();
    await expect.poll(() => pulsado(marcar(page, 'PA-005', 'Conforme'))).toBe('false');
    await page.getByText('5 de 8 ejecutados, 2 de 5 críticos conformes').waitFor();
  });

  it('la trazabilidad muestra lo que falta y lleva al caso', async () => {
    const page = await acta();
    const traza = page.getByRole('region', { name: /^Trazabilidad/ });
    await traza.getByText('Acceso y sesión').waitFor();
    await traza.getByText('Sin apartado en el manual').waitFor();
    await traza.getByText(/La característica CP-02 lista el caso "PA-009"/).waitFor();
    await traza.getByText(/Agrega PA-009 a la sección 5/).waitFor();
    await traza.getByRole('button', { name: 'PA-001' }).click();
    await page.getByRole('option', { selected: true }).filter({ hasText: 'PA-001' }).waitFor();
  });
});

// Cada pantalla y lo que indica que ya está pintada.
const PANTALLAS: Array<[string, string, (page: Page) => Locator]> = [
  ['entrega', '#/mesa', (p) => p.locator('canvas.tapa-pdf.lista').first()],
  ['resolver', '#/bandeja', (p) => p.locator('[role="option"]').first()],
  ['hallazgos', '#/hallazgos', (p) => p.locator('[role="option"]').first()],
  ['datos', '#/datos', (p) => p.locator('.form-licencia').first()],
  ['imagenes', '#/evidencia', (p) => p.locator('.miniatura img').first()],
  ['aceptacion', '#/acta', (p) => p.getByRole('region', { name: /^Trazabilidad/ })],
  ['lector', '#/expediente?doc=manual-usuario', (p) => p.locator('.documento h2').first()],
  ['pdf', '#/expediente?doc=manual-usuario&ver=pdf', (p) => p.locator('.pagina-pdf canvas').first()],
  ['herramientas', '#/herramientas', (p) => p.locator('.herramienta').first()],
];

/** Contenedores que se desplazan de lado cuando su contenido no cabe (la página en sí no se mueve: cada hoja tiene su scroll). */
const desbordes = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll<HTMLElement>('.hoja, .inicio, .panel-cuerpo, .paginas, .visor-detalle')]
      .filter((e) => e.scrollWidth > e.clientWidth)
      .map((e) => `${e.className || e.tagName}: ${e.scrollWidth} > ${e.clientWidth}`),
  );

describe('interfaz web: elegir el tema', () => {
  it.each([false, true])('cada clic cambia los colores aunque el sistema diga otra cosa (sistema oscuro: %s)', async (oscuro) => {
    const page = await abrir('#/mesa', { oscuro });
    const fondo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const boton = page.getByRole('button', { name: /^Cambiar a tema/ });
    await boton.waitFor();
    const inicial = await fondo();
    await boton.click();
    await expect.poll(fondo).not.toBe(inicial);
    const otro = await fondo();
    await page.reload();
    await boton.waitFor();
    expect(await fondo()).toBe(otro);
    await boton.click();
    await expect.poll(fondo).toBe(inicial);
  });
});

describe('interfaz web: responsive y tema oscuro', () => {
  const casos = [false, true].flatMap((oscuro) => [390, 768, 1024, 1440, 1920].map((ancho) => [ancho, oscuro ? 'oscuro' : 'claro', oscuro] as const));

  it.each(casos)('a %i px en tema %s ninguna pantalla se desborda ni deja errores', async (ancho, tema, oscuro) => {
    const alto = ancho < 500 ? 844 : 900;
    const foto = async (page: Page, nombre: string) => {
      if (!capturas) return;
      mkdirSync(capturas, { recursive: true });
      await page.screenshot({ path: path.join(capturas, `${nombre}-${ancho}-${tema}.png`) });
    };
    const page = await abrir('#/mesa', { ancho, alto, oscuro });
    const fallos: string[] = [];
    for (const [nombre, hash, lista] of PANTALLAS) {
      await page.evaluate((h) => { window.location.hash = h; }, hash);
      await lista(page).waitFor({ state: 'attached' });
      fallos.push(...(await desbordes(page)).map((d) => `${nombre}: ${d}`));
      await foto(page, nombre);
    }
    expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(oscuro);
    const inicio = await abrir('?vacio#/', { ancho, alto, oscuro });
    await inicio.getByRole('button', { name: /^Crear el paquete/ }).waitFor();
    fallos.push(...(await desbordes(inicio)).map((d) => `inicio: ${d}`));
    await foto(inicio, 'inicio');
    expect(fallos).toEqual([]);
  });

  it('en móvil el menú abre, navega y se cierra, y el detalle va bajo la fila', async () => {
    const page = await abrir('#/mesa', { ancho: 390, alto: 844 });
    const abrirMenu = page.getByRole('button', { name: 'Abrir el menú' });
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await page.getByRole('region', { name: 'Camino de la entrega' }).waitFor();
    expect(await secciones.count()).toBe(0);

    await abrirMenu.click();
    expect(await abrirMenu.getAttribute('aria-expanded')).toBe('true');
    await secciones.getByRole('link', { name: /^Por resolver/ }).click();
    await h1(page, 'Por resolver').waitFor();
    await secciones.waitFor({ state: 'detached' });

    await abrirMenu.click();
    await page.getByRole('button', { name: 'Cerrar el menú' }).click();
    await secciones.waitFor({ state: 'detached' });
    await abrirMenu.click();
    await secciones.waitFor();
    // El atajo se instala justo después de pintar el menú: se insiste hasta que lo atiende.
    await expect.poll(async () => {
      await page.keyboard.press('Escape');
      return secciones.count();
    }).toBe(0);
    await abrirMenu.click();
    await page.mouse.click(375, 400); // fuera del cajón
    await secciones.waitFor({ state: 'detached' });

    expect(await page.getByRole('complementary').count()).toBe(0);
    await page.getByRole('listbox').getByRole('option').nth(1).click();
    await page.locator('.detalle-en-fila').getByRole('textbox', { name: 'Escribe el dato que falta' }).waitFor();
    expect(await desbordes(page)).toEqual([]);
  });
});

describe('interfaz web: decisiones y hallazgos graves', () => {
  it('guarda una decisión, avisa qué documentos revisar al cambiar el destino y conserva lo escrito al cambiar de parte, a 375 px', async () => {
    const page = await abrir('#/decisiones', { ancho: 375, alto: 800 });
    await page.getByRole('heading', { name: 'Destino', level: 2 }).waitFor();
    await page.getByRole('radio', { name: /Solo un equipo local/ }).check();
    await page.getByText('Al guardar se anotará que hay que revisarlos', { exact: false }).waitFor();
    await page.getByRole('button', { name: /Entorno temporal/ }).click();
    await page.getByRole('heading', { name: 'Entorno temporal', level: 2 }).waitFor();
    await page.getByRole('button', { name: /^Destino/ }).click();
    expect(await page.getByRole('radio', { name: /Solo un equipo local/ }).isChecked()).toBe(true);
    await page.getByRole('button', { name: 'Guardar decisión' }).click();
    await page.getByRole('status').filter({ hasText: 'conviene revisar Manual de despliegue y operación' }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await page.locator('input[type="password"]').count()).toBe(0);
  });

  it('filtra los graves sin decidir y acepta varios con un mismo motivo', async () => {
    const page = await abrir('#/hallazgos?filtro=graves', {
      antes: async (p) => {
        await p.route('**/api/findings', async (route) => {
          const res = await route.fetch();
          const cuerpo = (await res.json()) as { findings: Array<{ severity: string }> };
          for (const f of cuerpo.findings) if (f.severity !== 'blocker') f.severity = 'high';
          await route.fulfill({ response: res, json: cuerpo });
        });
      },
    });
    await page.getByRole('heading', { name: /Graves sin decidir/ }).waitFor();
    await page.getByRole('link', { name: 'Ver todos los hallazgos' }).waitFor();
    await page.getByText('Aceptar varios a la vez como limitaciones conocidas').click();
    const grupo = page.locator('.aceptar-varios');
    const casillas = grupo.getByRole('checkbox');
    const total = await casillas.count();
    expect(total).toBeGreaterThan(1);
    for (let i = 0; i < total; i++) await casillas.nth(i).check();
    expect(await grupo.getByRole('button', { name: /^Aceptar/ }).isDisabled()).toBe(true);
    await grupo.getByRole('textbox').fill('Se corrige en la siguiente versión');
    await grupo.getByRole('button', { name: /^Aceptar/ }).click();
    await page.getByText('No queda ningún hallazgo grave sin decidir.').waitFor();
  });
});

describe('interfaz web: entrega interna', () => {
  /** Los datos de ejemplo vistos como una entrega interna sin pruebas de aceptación. */
  const interna = async (page: Page) => {
    await page.route('**/api/state', async (route) => {
      const state = (await (await route.fetch()).json()) as StateResponse;
      const folios = state.folios.filter((f) => f.type !== 'pruebas-aceptacion');
      await route.fulfill({ json: { ...state, internal: true, folios, product: { ...state.product, client: null } } satisfies StateResponse });
    });
  };

  it('no habla de firmar ni de un cliente, y a 375 px en oscuro no se desborda', async () => {
    const page = await abrir('#/mesa', { ancho: 375, alto: 812, oscuro: true, antes: interna });
    const camino = page.getByRole('region', { name: 'Camino de la entrega' });
    await camino.getByRole('button', { name: /^Entregar/ }).click();
    await camino.getByText(/Para entregar no pueden quedar errores/).waitFor();
    expect(await camino.getByRole('button', { name: /^(Firmar|Probar)/ }).count()).toBe(0);
    const portada = await texto(page.getByRole('main'));
    expect(portada).not.toMatch(/firmar| para Municipalidad|El cliente/);
    expect(await desbordes(page)).toEqual([]);
  });

  it('la pantalla de inicio pregunta para quién es y el equipo propio no pide cliente', async () => {
    let enviado: unknown;
    const page = await abrir('?vacio#/', {
      ancho: 375,
      alto: 812,
      antes: (p) => p.route('**/api/setup', async (route) => {
        if (route.request().method() === 'POST') enviado = route.request().postDataJSON();
        await route.continue();
      }),
    });
    const pregunta = page.getByRole('group', { name: '¿Para quién es?' });
    expect(await pregunta.getByRole('radio', { name: /^Un cliente/ }).isChecked()).toBe(true);
    await page.getByLabel('Cliente (opcional)').fill('Alguien');
    await pregunta.getByRole('radio', { name: /^Mi propio equipo/ }).check();
    expect(await page.getByLabel('Cliente (opcional)').count()).toBe(0);
    expect(await desbordes(page)).toEqual([]);
    await page.getByRole('button', { name: /^Crear el paquete/ }).click();
    await expect.poll(() => enviado).toMatchObject({ internal: true, client: null });
  });
});
