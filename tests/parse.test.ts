import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseInline, parseManual } from '../src/manual/parse.js';

describe('parseInline', () => {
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
      chapters: 4,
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
