# handover-docs

[![npm](https://img.shields.io/npm/v/handover-docs)](https://www.npmjs.com/package/handover-docs)
[![CI](https://github.com/csalhuaa/handover-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/csalhuaa/handover-kit/actions/workflows/ci.yml)
[![Licencia MIT](https://img.shields.io/npm/l/handover-docs)](https://github.com/csalhuaa/handover-kit/blob/main/LICENSE)

Prepara con tu agente de IA la **documentación de entrega de un software**: manual de usuario, guía visual, manual de despliegue, acta de entrega y siete documentos más. Salen en Word y PDF, con capturas reales de tu aplicación, y se comprueban contra el repositorio antes de firmar.

![Dibujo «quién hace qué»: el vendedor registra un pedido y el almacén lo despacha](https://raw.githubusercontent.com/csalhuaa/handover-kit/main/docs/img/flujo-roles.png)

![Recorrido por pantallas: los cuatro pasos para registrar un pedido, con el lugar donde pulsar marcado](https://raw.githubusercontent.com/csalhuaa/handover-kit/main/docs/img/recorrido-pantallas.png)

*Dos dibujos de una guía visual, hechos por el kit con una aplicación de ejemplo.*

## Qué resuelve

- **Datos que se contradicen entre documentos.** Producto, versión, commit, partes y contactos se escriben una sola vez, en `handover.yaml`.
- **Capturas que nadie puede repetir.** Cada captura tiene una receta: cuando cambia una pantalla, `handover recapture` la vuelve a tomar.
- **Pendientes que aparecen al firmar.** `handover check` detecta documentos desactualizados, resultados de pruebas de otro commit y datos sin completar.

El agente escribe los documentos; el kit le da el método, extrae los datos del repositorio, compila y comprueba. Tú decides y apruebas.

## Instalación

Se prueba en **Windows y Linux** con cada cambio. En macOS debería funcionar, pero hoy no se prueba. Necesitas [Node.js 22 o posterior](https://nodejs.org) y git.

```bash
npm install -g handover-docs
handover doctor
```

`handover doctor` dice qué falta en tu equipo y cómo instalarlo. El kit no instala nada por su cuenta.

| Para | Windows | Linux | macOS |
|---|---|---|---|
| Word (`.docx`) | Nada más | Nada más | Nada más |
| PDF | Microsoft Word o LibreOffice | `sudo apt install libreoffice-writer python3-uno` | `brew install --cask libreoffice` |
| Capturas y dibujos | Chrome o Edge | Chrome, Chromium o Edge | Chrome o Edge |

Si no tienes ninguno de esos navegadores: `npx playwright install chromium` (en Linux, `npx playwright install --with-deps chromium`).

### Conéctalo a tu agente

Elige **una** de estas opciones.

**Claude Code**

```text
/plugin marketplace add csalhuaa/handover-kit
/plugin install handover-docs@csalhuaa-handover
```

**Antigravity**

```bash
agy plugin install https://github.com/csalhuaa/handover-kit
```

**Codex, Cursor y otros agentes que leen skills**

```bash
handover skills install
```

Copia las 12 skills en `~/.agents/skills` y en las carpetas de los agentes que encuentre (`~/.claude`, `~/.codex`, `~/.gemini`). No reemplaza una skill tuya que tenga el mismo nombre: te avisa. Con `--target codex` eliges uno solo y con `--local` la instalas solo en el repositorio actual.

## Empezar

Abre tu agente en la carpeta del sistema que vas a documentar y pídelo:

| Agente | Escribe |
|---|---|
| Claude Code (plugin) | `/handover-docs:entrega` |
| Los demás | «Usa la skill entrega y prepara la documentación de entrega» |

1. El agente abre una página en tu navegador, servida solo en tu equipo.
2. Ahí eliges los documentos y respondes lo que solo tú sabes.
3. Vuelves al chat, escribes «listo» y el agente trabaja en esos documentos.

También puedes nombrarlos de entrada: `/handover-docs:entrega solo el manual de usuario y la guía visual`.

**Para las capturas**, ten el sistema en marcha con datos ficticios y una cuenta de prueba por rol. Las contraseñas van en variables de entorno, nunca en los archivos ni en el chat.

**Si es para tu propio equipo**, sin cliente ni firmas, dilo al empezar o elige «Mi propio equipo» al crear el paquete.

## Documentos

| Documento | Para quién |
|---|---|
| Manual de usuario | Quien usa el sistema; en vista de computadora, de celular o ambas |
| Guía visual | Quien nunca lo vio: casi sin texto, por roles y pantallas |
| Guías rápidas | Cada rol, en una o dos páginas |
| Manual de despliegue y operación | Quien lo instala y mantiene en marcha |
| Manual técnico | El equipo que seguirá desarrollándolo |
| Diccionario de datos | Quien trabaja con la base de datos |
| Dependencias y licencias | Revisión legal y de seguridad |
| Informe de verificación funcional | Quien necesita saber qué se probó y con qué resultado |
| Pruebas de aceptación | El cliente, que las ejecuta y firma |
| Notas de versión | El cliente: qué cambió |
| Acta de entrega y conformidad | Las partes que firman |

Puedes [agregar los tuyos](https://github.com/csalhuaa/handover-kit/blob/main/docs/referencia.md#documentos-personalizados) y usar la [plantilla de Word de tu cliente](https://github.com/csalhuaa/handover-kit/blob/main/docs/referencia.md#formato-del-cliente-plantilla-word).

Las estructuras toman como base ISO/IEC/IEEE 26514, ISO/IEC 29110 e ISO/IEC/IEEE 29119-3. El kit no certifica su cumplimiento.

## Qué proyectos admite

Los documentos no dependen del lenguaje de tu proyecto. Lo que se extrae solo, sí:

- **Capturas:** aplicaciones web y Android. iOS no.
- **Base de datos:** PostgreSQL, MySQL y SQLite.
- **Dependencias:** Node de forma directa; los demás ecosistemas, con un inventario CycloneDX o SPDX.
- **API:** OpenAPI.
- **Pruebas:** cualquier herramienta que produzca JUnit XML, además de Vitest, Jest y Playwright.

## Usarlo sin agente

```bash
handover init --docs manual-usuario   # crea el paquete en docs/handover/
handover ui                           # lo abre en el navegador
handover build --all                  # genera Word y PDF
handover check --final                # comprueba que se puede entregar
```

Todos los comandos, la configuración y los formatos están en la [referencia](https://github.com/csalhuaa/handover-kit/blob/main/docs/referencia.md). `handover --help` los resume.

## Actualizar

```bash
npm install -g handover-docs@latest
```

Actualiza también el plugin de tu agente o repite `handover skills install`. Si tenías el paquete con su nombre anterior, quítalo antes: `npm uninstall -g @csalhuaa/handover-kit`.

## Privacidad

El kit no envía tus documentos a ningún servicio y la interfaz solo responde en tu equipo. Tu agente de IA sí lee el repositorio y lo procesa según las condiciones de su proveedor.

## Desarrollo

```bash
git clone https://github.com/csalhuaa/handover-kit.git
cd handover-kit
npm install -g pnpm@11.5.0
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

Los problemas y propuestas van en [Issues](https://github.com/csalhuaa/handover-kit/issues). Los cambios de cada versión, en el [CHANGELOG](https://github.com/csalhuaa/handover-kit/blob/main/CHANGELOG.md).

## Licencia

[MIT](https://github.com/csalhuaa/handover-kit/blob/main/LICENSE)
