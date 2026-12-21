import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseInline, parseManual } from '../src/manual/parse.js';

describe('parseInline', () => {
  it('keeps code spans inside bold and italic as code', () => {
    expect(parseInline('**Ver `x` ahora**')).toEqual([
      { type: 'bold', text: 'Ver ' },
      { type: 'code', text: 'x', bold: true },
      { type: 'bold', text: ' ahora' },
    ]);
    expect(parseInline('`docker ps --format \\{{.Names}}`')).toEqual([{ type: 'code', text: 'docker ps --format {{.Names}}' }]);
    expect(parseInline('*`y`*')).toEqual([{ type: 'code', text: 'y', italic: true }]);
  });

  it('parses bold, italic, code, and guillemets', () => {
    const nodes = parseInline(
      'Presione «Guardar» con **negrita**, *cursiva* y `handover build`.',
    );
    expect(nodes).toEqual([
      { type: 'text', text: 'Presione «Guardar» con ' },
      { type: 'bold', text: 'negrita' },
      { type: 'text', text: ', ' },
      { type: 'italic', text: 'cursiva' },
      { type: 'text', text: ' y ' },
      { type: 'code', text: 'handover build' },
      { type: 'text', text: '.' },
    ]);
  });

  it('follows CommonMark flanking rules for asterisks and supports \\* escapes', () => {
    expect(parseInline('Escriba la «Cantidad *» y el «Precio Unitario *».')).toEqual([
      { type: 'text', text: 'Escriba la «Cantidad *» y el «Precio Unitario *».' },
    ]);

    expect(parseInline('2 * 3 * 4')).toEqual([{ type: 'text', text: '2 * 3 * 4' }]);

    expect(parseInline('Campo \\*obligatorio\\* con **muy \\*importante\\*** y **a ** no')).toEqual([
      { type: 'text', text: 'Campo *obligatorio* con ' },
      { type: 'bold', text: 'muy *importante*' },
      { type: 'text', text: ' y **a ** no' },
    ]);

    expect(parseInline('**Clave:** (*nota*) y «*valor*»')).toEqual([
      { type: 'bold', text: 'Clave:' },
      { type: 'text', text: ' (' },
      { type: 'italic', text: 'nota' },
      { type: 'text', text: ') y «' },
      { type: 'italic', text: 'valor' },
      { type: 'text', text: '»' },
    ]);
  });

  it('parses external and internal links', () => {
    expect(parseInline('Visite [la guía](https://example.com/a_(b)) o [sección](#intro).')).toEqual([
      { type: 'text', text: 'Visite ' },
      { type: 'link', text: 'la guía', url: 'https://example.com/a_(b)' },
      { type: 'text', text: ' o ' },
      { type: 'link', text: 'sección', url: '#intro' },
      { type: 'text', text: '.' },
    ]);
  });
});

describe('parseManual new features', () => {
  it('parses fenced code blocks preserving indentation and ignoring inline syntax', () => {
    const md = `# Manual

## 1. Código

\`\`\`yaml
app:
  # no es heading
  msg: "**literal** y [no](#link)"
\`\`\`
`;
    const parsed = parseManual(md);
    expect(parsed.problems).toEqual([]);
    const codeBlock = parsed.blocks.find((b) => b.type === 'code_block');
    expect(codeBlock).toEqual({
      type: 'code_block',
      language: 'yaml',
      line: 5,
      lines: [
        'app:',
        '  # no es heading',
        '  msg: "**literal** y [no](#link)"',
      ],
    });
  });

  it('reports unclosed fenced code block with line number', () => {
    const md = `# Manual

## 1. Código

\`\`\`
sin cerrar
`;
    const parsed = parseManual(md);
    expect(parsed.problems.some((p) => p.line === 5 && /Unclosed fenced code block/.test(p.message))).toBe(true);
  });

  it('F8: accepts ~~~ fences and requires matching fence character and length', () => {
    const md = `# Manual

~~~~md
## no es heading
~~~
sigue dentro
~~~~

~~~yaml
key: value
~~~

\`\`\`
sin cerrar con tilde
~~~
`;
    const parsed = parseManual(md);
    const codeBlocks = parsed.blocks.filter((b) => b.type === 'code_block');
    expect(codeBlocks).toHaveLength(3);
    expect(codeBlocks[0]).toEqual({
      type: 'code_block',
      language: 'md',
      line: 3,
      lines: ['## no es heading', '~~~', 'sigue dentro'],
    });
    expect(codeBlocks[1]).toEqual({
      type: 'code_block',
      language: 'yaml',
      line: 9,
      lines: ['key: value'],
    });
    expect(parsed.problems.some((p) => p.line === 13 && /Unclosed fenced code block/.test(p.message))).toBe(true);
  });

  it('strips heading {#id} into anchor and detects duplicates and broken internal links', () => {
    const md = `# Manual

## 1. Intro {#intro}

Ver [detalle](#detalles) y [roto](#inexistente).

### 1.1 Detalles {#detalles}

## 2. Otra {#intro}
`;
    const parsed = parseManual(md);
    const headings = parsed.blocks.filter((b) => b.type === 'heading');
    expect(headings[0]).toMatchObject({ text: '1. Intro', anchor: 'intro' });
    expect(headings[1]).toMatchObject({ text: '1.1 Detalles', anchor: 'detalles' });

    const byLine = new Map(parsed.problems.map((p) => [p.line, p.message]));
    expect(byLine.get(5)).toMatch(/#inexistente.*non-existent/);
    expect(byLine.get(9)).toMatch(/Duplicate heading anchor "#intro"/);
  });

  it('parses composite and cropped figures and validates crop percentages', () => {
    const md = `# Manual

## 1. Figuras

![Tres vistas](assets/a.png|assets/b.png@10,20,90,80|assets/c.png)

![Recorte inválido](assets/a.png@80,10,20,90)
`;
    const parsed = parseManual(md);
    const figures = parsed.blocks.filter((b) => b.type === 'figure');
    expect(figures[0].images).toEqual([
      { path: 'assets/a.png' },
      { path: 'assets/b.png', crop: { x1: 10, y1: 20, x2: 90, y2: 80 } },
      { path: 'assets/c.png' },
    ]);
    expect(parsed.problems.some((p) => p.line === 7 && /Invalid crop/.test(p.message))).toBe(true);
  });

  it('converts ¦ inside table cells to |', () => {
    const md = `# Manual

## 1. Tablas

Tabla: Expresiones
| Patrón | Uso |
|---|---|
| \`a ¦ b\` | Alternativa ¦ ejemplo |
`;
    const parsed = parseManual(md);
    expect(parsed.problems).toEqual([]);
    const table = parsed.blocks.find((b) => b.type === 'table')!;
    expect(table.rows[0][0].raw).toBe('`a | b`');
    expect(table.rows[0][0].inlines).toEqual([{ type: 'code', text: 'a | b' }]);
    expect(table.rows[0][1].raw).toBe('Alternativa | ejemplo');
  });
});

describe('parseManual', () => {
  it('parses all §5 constructs from the basic fixture without problems', () => {
    const md = fs.readFileSync(
      path.resolve('tests/fixtures/basic/manual-usuario/manual.md'),
      'utf8',
    );
    const parsed = parseManual(md);

    expect(parsed.problems).toEqual([]);
    expect(parsed.cover.title).toBe('Manual de Usuario');
    expect(parsed.cover.subtitle).toBe('Sistema de Demostración');
    expect(parsed.cover.metadata).toHaveLength(3);
    expect(parsed.cover.metadata[0]).toMatchObject({
      key: 'Versión del documento',
      value: '1.0',
    });

    expect(parsed.counts).toEqual({
      chapters: 2,
      figures: 2,
      tables: 1,
      callouts: 4,
    });

    expect(parsed.blocks.some((b) => b.type === 'toc')).toBe(true);
    expect(parsed.blocks.some((b) => b.type === 'list_of_figures')).toBe(true);
    expect(parsed.blocks.some((b) => b.type === 'list_of_tables')).toBe(true);
    expect(parsed.blocks.some((b) => b.type === 'page_break')).toBe(true);

    const headings = parsed.blocks.filter((b) => b.type === 'heading');
    expect(headings.map((h) => h.level)).toEqual([2, 2, 2, 3, 2, 3, 4]);

    const listItems = parsed.blocks.filter((b) => b.type === 'list_item');
    expect(listItems).toHaveLength(6);
    expect(listItems[0]).toMatchObject({ ordered: false, level: 0 });
    expect(listItems[1]).toMatchObject({ ordered: false, level: 1 });
    expect(listItems[3]).toMatchObject({ ordered: true, number: 1, level: 0 });
    expect(listItems[4]).toMatchObject({ ordered: true, number: 1, level: 1 });

    const callouts = parsed.blocks.filter((b) => b.type === 'callout');
    expect(callouts.map((c) => c.kind)).toEqual(['note', 'important', 'caution', 'tip']);

    const tables = parsed.blocks.filter((b) => b.type === 'table');
    expect(tables).toHaveLength(1);
    expect(tables[0].caption).toBe('Roles disponibles en el sistema');
    expect(tables[0].headers).toHaveLength(3);
    expect(tables[0].rows).toHaveLength(3);
  });

  it('supports English callout keywords and Table: captions', () => {
    const md = `# User Manual
# Demo

## 1. Intro

> **Note:** First note.
> **Important:** Second.
> **Caution:** Third.
> **Tip:** Fourth.

Table: Sample table
| Col A | Col B |
|---|---|
| 1 | 2 |
`;
    const parsed = parseManual(md);
    expect(parsed.problems).toEqual([]);
    const callouts = parsed.blocks.filter((b) => b.type === 'callout');
    expect(callouts.map((c) => c.kind)).toEqual(['note', 'important', 'caution', 'tip']);
    const tables = parsed.blocks.filter((b) => b.type === 'table');
    expect(tables[0].caption).toBe('Sample table');
  });

  it('reports parse problems with accurate line numbers', () => {
    const md = `# Title

## Chapter 1

##### Unsupported H5

> **Unknown:** Bad callout

Tabla: Dangling caption

Paragraph after dangling caption.

| Only header without separator |

    - Too deep list item
`;
    const parsed = parseManual(md);
    const byLine = new Map(parsed.problems.map((p) => [p.line, p.message]));

    expect(byLine.get(5)).toMatch(/Unsupported heading level 5/);
    expect(byLine.get(7)).toMatch(/Unknown callout keyword/);
    expect(byLine.get(9)).toMatch(/not followed by a Markdown table/);
    expect(byLine.get(13)).toMatch(/Malformed Markdown table/);
    expect(byLine.get(15)).toMatch(/exceeds maximum supported depth/);
  });
});
