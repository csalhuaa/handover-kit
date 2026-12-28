import { describe, expect, it } from 'vitest';
import { findMarkers } from '../src/markers.js';

const kinds = (line: string) => findMarkers(line).map((m) => [m.kind, m.text]);

describe('pending markers', () => {
  it('tells a question, a pending verification and a marker that says nothing apart', () => {
    expect(kinds('Garantía: [por confirmar: ¿Cuánto dura la garantía?]')).toEqual([['question', '¿Cuánto dura la garantía?']]);
    expect(kinds('[to be confirmed: Who signs for the client?]')).toEqual([['question', 'Who signs for the client?']]);
    expect(kinds('[por verificar: requiere un dominio público]')).toEqual([['verify', 'requiere un dominio público']]);
    for (const line of ['[por confirmar]', '[Por confirmar con el cliente]', '[por verificar]', '[por confirmar: ¿Cuál?]']) {
      expect(kinds(line).map(([k]) => k), line).toEqual(['unclear']);
    }
  });

  it('finds each question of a line once', () => {
    expect(kinds('De [por confirmar: ¿Desde qué hora atiende?] a [por confirmar: ¿Hasta qué hora atiende?]')).toHaveLength(2);
  });

  it('reads TODO as a marker only in capitals and outside inline code', () => {
    expect(findMarkers('TODO completar')).toHaveLength(1);
    expect(findMarkers('Sirve para todo el equipo, no todos')).toHaveLength(0);
    expect(findMarkers('La clase queda marcada con `TODO` en el código')).toHaveLength(0);
    expect(findMarkers('Valor `[por confirmar]`')).toHaveLength(1);
    expect(findMarkers('Sección «Por confirmar» del sistema')).toHaveLength(0);
    expect(findMarkers('See the To be confirmed screen')).toHaveLength(0);
  });
});
