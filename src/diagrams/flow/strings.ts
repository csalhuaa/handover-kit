import type { Locale } from '../../config.js';

/** Words drawn inside flow images, printed by `[[FLUJO]]` and used in validation messages. */
export interface FlowStrings {
  image: {
    screen: string;
    end: string;
    result: string;
    role: string;
    goal: string;
  };
  table: {
    caption: (title: string) => string;
    headers: { n: string; who: string; what: string; screen: string; section: string };
    goTo: (n: number, back: boolean) => string;
    ends: (text: string) => string;
    result: (text: string) => string;
    otherDocument: (code: string, number: string) => string;
  };
  errors: {
    heading: (file: string) => string;
    yaml: (detail: string) => string;
    root: () => string;
    kind: () => string;
    step: (n: number) => string;
    missing: () => string;
    type: (expected: string) => string;
    atLeast: (n: number, unit: string) => string;
    atMost: (n: number, unit: string) => string;
    unknownKey: (keys: string) => string;
    units: { items: string; chars: string };
    types: Record<string, string>;
    range: () => string;
    duplicateRole: (role: string) => string;
    unknownRole: (role: string, roles: string) => string;
    unusedRole: (role: string) => string;
    goOut: (n: number, max: number) => string;
    goSelf: () => string;
    goOrEnd: () => string;
    unreachable: (n: number) => string;
    boxOut: () => string;
    captureOutside: (p: string) => string;
    captureMissing: (p: string) => string;
    captureNotImage: (p: string) => string;
    markOutsideCrop: () => string;
    outsidePackage: (p: string) => string;
    sectionMissing: (anchor: string, doc: string) => string;
    tooTall: (detail: string) => string;
  };
}

const es: FlowStrings = {
  image: { screen: 'Pantalla', end: 'Fin', result: 'Resultado', role: 'Rol', goal: 'Objetivo' },
  table: {
    caption: (title) => `Pasos: ${title}`,
    headers: { n: 'N.º', who: 'Quién', what: 'Qué hace', screen: 'Pantalla', section: 'Apartado' },
    goTo: (n, back) => (back ? `vuelve al paso ${n}` : `sigue en el paso ${n}`),
    ends: (text) => `termina: ${text}`,
    result: (text) => `Resultado: ${text}`,
    otherDocument: (code, number) => `${code}, apartado ${number}`,
  },
  errors: {
    heading: (file) => `El flujo "${file}" no es válido:`,
    yaml: (detail) => `YAML mal escrito: ${detail}`,
    root: () => 'archivo',
    kind: () => 'tipo debe ser "roles" o "recorrido"',
    step: (n) => `paso ${n}`,
    missing: () => 'falta este dato',
    type: (expected) => `debe ser ${expected}`,
    atLeast: (n, unit) => `como mínimo ${n} ${unit}`,
    atMost: (n, unit) => `como máximo ${n} ${unit}`,
    unknownKey: (keys) => `clave no reconocida: ${keys}`,
    units: { items: 'elementos', chars: 'caracteres' },
    types: { string: 'texto', number: 'un número', array: 'una lista', object: 'un bloque con claves', int: 'un número entero' },
    range: () => 'fuera del rango permitido',
    duplicateRole: (role) => `el rol "${role}" está repetido`,
    unknownRole: (role, roles) => `el rol "${role}" no está en "roles" (${roles})`,
    unusedRole: (role) => `el rol "${role}" no hace ningún paso: quítelo o agregue su paso`,
    goOut: (n, max) => `"ir: ${n}" no existe: los pasos van de 1 a ${max}`,
    goSelf: () => 'una respuesta no puede volver al mismo paso',
    goOrEnd: () => 'cada respuesta necesita "ir" (número de paso) o "fin" (texto), solo uno de los dos',
    unreachable: (n) => `ningún camino llega al paso ${n}`,
    boxOut: () => 'el recuadro se sale de la imagen (x + ancho e y + alto no pueden pasar de 100)',
    captureOutside: (p) => `la captura "${p}" debe estar en la carpeta assets/ del documento`,
    captureMissing: (p) => `no existe la captura "${p}" (tómela con handover recapture)`,
    captureNotImage: (p) => `la captura "${p}" no es una imagen PNG o JPEG`,
    markOutsideCrop: () => 'el lugar marcado queda fuera del "recorte"',
    outsidePackage: (p) => `el flujo "${p}" está fuera del paquete de entrega`,
    sectionMissing: (anchor, doc) => `"seccion: ${anchor}" no existe: ningún título de ${doc} tiene el ancla {#${anchor}}`,
    tooTall: (detail) => `no cabe en la página con letra legible (${detail}): divida el flujo en dos o acorte los textos`,
  },
};

const en: FlowStrings = {
  image: { screen: 'Screen', end: 'End', result: 'Result', role: 'Role', goal: 'Goal' },
  table: {
    caption: (title) => `Steps: ${title}`,
    headers: { n: 'No.', who: 'Who', what: 'What they do', screen: 'Screen', section: 'Section' },
    goTo: (n, back) => (back ? `back to step ${n}` : `continues at step ${n}`),
    ends: (text) => `ends: ${text}`,
    result: (text) => `Result: ${text}`,
    otherDocument: (code, number) => `${code}, section ${number}`,
  },
  errors: {
    heading: (file) => `Flow "${file}" is not valid:`,
    yaml: (detail) => `malformed YAML: ${detail}`,
    root: () => 'file',
    kind: () => 'tipo must be "roles" or "recorrido"',
    step: (n) => `step ${n}`,
    missing: () => 'this value is missing',
    type: (expected) => `must be ${expected}`,
    atLeast: (n, unit) => `at least ${n} ${unit}`,
    atMost: (n, unit) => `at most ${n} ${unit}`,
    unknownKey: (keys) => `unknown key: ${keys}`,
    units: { items: 'items', chars: 'characters' },
    types: { string: 'text', number: 'a number', array: 'a list', object: 'a block with keys', int: 'a whole number' },
    range: () => 'out of the allowed range',
    duplicateRole: (role) => `role "${role}" is repeated`,
    unknownRole: (role, roles) => `role "${role}" is not listed in "roles" (${roles})`,
    unusedRole: (role) => `role "${role}" has no step: remove it or add its step`,
    goOut: (n, max) => `"ir: ${n}" does not exist: steps go from 1 to ${max}`,
    goSelf: () => 'an answer cannot go back to its own step',
    goOrEnd: () => 'each answer needs "ir" (step number) or "fin" (text), exactly one of them',
    unreachable: (n) => `no path reaches step ${n}`,
    boxOut: () => 'the box leaves the image (x + ancho and y + alto cannot exceed 100)',
    captureOutside: (p) => `screenshot "${p}" must be inside the assets/ folder of the document`,
    captureMissing: (p) => `screenshot "${p}" does not exist (take it with handover recapture)`,
    captureNotImage: (p) => `screenshot "${p}" is not a PNG or JPEG image`,
    markOutsideCrop: () => 'the marked place falls outside "recorte"',
    outsidePackage: (p) => `flow "${p}" is outside the delivery package`,
    sectionMissing: (anchor, doc) => `"seccion: ${anchor}" does not exist: no heading of ${doc} has the anchor {#${anchor}}`,
    tooTall: (detail) => `it does not fit the page with legible text (${detail}): split the flow in two or shorten the texts`,
  },
};

export function flowStrings(locale: Locale): FlowStrings {
  return locale === 'en' ? en : es;
}
