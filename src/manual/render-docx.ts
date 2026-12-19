import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  SectionType,
  SequentialIdentifier,
  ShadingType,
  Tab,
  Table,
  TableBorders,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
  type FileChild,
  type IParagraphOptions,
  type IRunOptions,
} from 'docx';
import { imageSize } from 'image-size';
import type { HandoverConfig } from '../config.js';
import { getStrings, type CalloutKind } from '../i18n.js';
import type { BlockNode, InlineNode, ParsedManual } from './parse.js';

const PAGE_WIDTH_CM = 21.0;
const PAGE_HEIGHT_CM = 29.7;
const MARGIN_LR_CM = 2.5;
const MARGIN_TOP_CM = 2.2;
const MARGIN_BOTTOM_CM = 2.0;
const USABLE_WIDTH_CM = 16.0;
const MAX_FIGURE_WIDTH_CM = 15.5;
const MAX_FIGURE_HEIGHT_CM = 17.0;
const COVER_LOGO_WIDTH_CM = 4.0;

const GRAY_HEX = '555555';
const DARK_HEX = '333333';
const WHITE_HEX = 'FFFFFF';
const TABLE_BORDER_HEX = 'BFBFBF';
const CAPTION_STYLE_ID = 'HandoverCaption';

const CALLOUT_COLORS: Record<CalloutKind, { fill: string; border: string }> = {
  note: { fill: 'EEF4FB', border: '7FA7D9' },
  important: { fill: 'FFF5E0', border: 'E0A030' },
  caution: { fill: 'FDECEC', border: 'D9534F' },
  tip: { fill: 'EAF7EE', border: '5CB85C' },
};

function cmToTwips(cm: number): number {
  return Math.round(cm * 566.929133858);
}

function cmToPx(cm: number): number {
  return Math.round((cm * 96) / 2.54);
}

function ptToTwips(pt: number): number {
  return Math.round(pt * 20);
}

function ptToHalfPt(pt: number): number {
  return Math.round(pt * 2);
}

function normalizeHex(hex: string): string {
  return hex.replace(/^#/, '').toUpperCase();
}

type SupportedRasterType = 'png' | 'jpg' | 'gif' | 'bmp';

function toRasterType(detected: string | undefined, filePath: string): SupportedRasterType {
  const norm = (detected ?? path.extname(filePath).slice(1)).toLowerCase();
  if (norm === 'png') return 'png';
  if (norm === 'jpg' || norm === 'jpeg') return 'jpg';
  if (norm === 'gif') return 'gif';
  if (norm === 'bmp') return 'bmp';
  return 'png';
}

export interface MissingImage {
  path: string;
  resolvedPath: string;
  line: number;
  kind: 'figure' | 'logo';
}

export class MissingImagesError extends Error {
  constructor(public readonly missing: MissingImage[]) {
    const lines = missing.map((m) =>
      m.kind === 'logo'
        ? `  - logo "${m.path}" (expected at ${m.resolvedPath})`
        : `  - line ${m.line}: "${m.path}" (expected at ${m.resolvedPath})`,
    );
    super(`Missing image file(s):\n${lines.join('\n')}`);
    this.name = 'MissingImagesError';
  }
}

export interface RenderDocxOptions {
  manual: ParsedManual;
  config: HandoverConfig;
  manualDir: string;
  configDir: string;
}

export function findMissingImages(options: RenderDocxOptions): MissingImage[] {
  const { manual, config, manualDir, configDir } = options;
  const missing: MissingImage[] = [];

  if (config.brand.logo) {
    const logoResolved = path.resolve(configDir, config.brand.logo);
    if (!fs.existsSync(logoResolved)) {
      missing.push({
        path: config.brand.logo,
        resolvedPath: logoResolved,
        line: 0,
        kind: 'logo',
      });
    }
  }

  for (const block of manual.blocks) {
    if (block.type === 'figure') {
      const resolved = path.resolve(manualDir, block.path);
      if (!fs.existsSync(resolved)) {
        missing.push({
          path: block.path,
          resolvedPath: resolved,
          line: block.line,
          kind: 'figure',
        });
      }
    }
  }

  return missing;
}

function renderInlines(
  inlines: InlineNode[],
  opts?: { sizePt?: number; color?: string; bold?: boolean },
): TextRun[] {
  return inlines.map((node) => {
    if (node.type === 'code') {
      return new TextRun({
        text: node.text,
        color: opts?.color,
        bold: opts?.bold,
        font: 'Consolas',
        size: ptToHalfPt(9.5),
      });
    }

    const base: IRunOptions = {
      text: node.text,
      color: opts?.color,
      bold: opts?.bold,
      size: opts?.sizePt !== undefined ? ptToHalfPt(opts.sizePt) : undefined,
    };

    if (node.type === 'bold') {
      return new TextRun({ ...base, bold: true });
    }
    if (node.type === 'italic') {
      return new TextRun({ ...base, italics: true });
    }
    return new TextRun(base);
  });
}

function createImageRun(
  imagePath: string,
  computeSizeCm: (widthPx: number, heightPx: number) => { widthCm: number; heightCm: number },
): ImageRun {
  const buffer = fs.readFileSync(imagePath);
  const dims = imageSize(buffer);
  const w = dims.width ?? 1280;
  const h = dims.height ?? 720;
  const { widthCm, heightCm } = computeSizeCm(w, h);
  const rasterType = toRasterType(dims.type, imagePath);

  return new ImageRun({
    type: rasterType,
    data: buffer,
    transformation: {
      width: Math.max(1, cmToPx(widthCm)),
      height: Math.max(1, cmToPx(heightCm)),
    },
  });
}

function computeFigureSizeCm(w: number, h: number): { widthCm: number; heightCm: number } {
  let widthCm = Math.min(USABLE_WIDTH_CM, w < 1280 ? (MAX_FIGURE_WIDTH_CM * w) / 1280 : MAX_FIGURE_WIDTH_CM);
  let heightCm = (widthCm * h) / w;
  if (heightCm > MAX_FIGURE_HEIGHT_CM) {
    widthCm = (widthCm * MAX_FIGURE_HEIGHT_CM) / heightCm;
    heightCm = MAX_FIGURE_HEIGHT_CM;
  }
  return { widthCm, heightCm };
}

function buildCoverChildren(
  manual: ParsedManual,
  config: HandoverConfig,
  configDir: string,
  primaryHex: string,
): FileChild[] {
  const children: FileChild[] = [];

  for (let k = 0; k < 3; k++) {
    children.push(new Paragraph({}));
  }

  if (config.brand.logo) {
    const logoPath = path.resolve(configDir, config.brand.logo);
    if (fs.existsSync(logoPath)) {
      const logoRun = createImageRun(logoPath, (w, h) => ({
        widthCm: COVER_LOGO_WIDTH_CM,
        heightCm: (COVER_LOGO_WIDTH_CM * h) / w,
      }));
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [logoRun],
        }),
      );
    }
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: config.organization,
          bold: true,
          size: ptToHalfPt(12),
        }),
      ],
    }),
  );

  for (let k = 0; k < 2; k++) {
    children.push(new Paragraph({}));
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: manual.cover.title,
          bold: true,
          size: ptToHalfPt(26),
          color: primaryHex,
        }),
      ],
    }),
  );

  if (manual.cover.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: manual.cover.subtitle,
            size: ptToHalfPt(14),
          }),
        ],
      }),
    );
  }

  for (let k = 0; k < 4; k++) {
    children.push(new Paragraph({}));
  }

  if (manual.cover.metadata.length > 0) {
    const colWidths = [cmToTwips(4.5), cmToTwips(9.0)];
    const rows = manual.cover.metadata.map(
      (entry) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: colWidths[0], type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: entry.key,
                      bold: true,
                      size: ptToHalfPt(10),
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: colWidths[1], type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: renderInlines(entry.inlines, { sizePt: 10 }),
                }),
              ],
            }),
          ],
        }),
    );

    children.push(
      new Table({
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        columnWidths: colWidths,
        width: { size: colWidths[0] + colWidths[1], type: WidthType.DXA },
        borders: TableBorders.NONE,
        rows,
      }),
    );
  }

  return children;
}

function buildTableBlock(
  node: Extract<BlockNode, { type: 'table' }>,
  primaryHex: string,
  tableLabel: string,
): FileChild[] {
  const out: FileChild[] = [];

  if (node.caption && node.captionInlines) {
    out.push(
      new Paragraph({
        style: CAPTION_STYLE_ID,
        keepNext: true,
        children: [
          new TextRun({ text: `${tableLabel} ` }),
          new SequentialIdentifier(tableLabel),
          new TextRun({ text: '. ' }),
          ...renderInlines(node.captionInlines),
        ],
      }),
    );
  }

  const colCount = node.headers.length;
  const lens = node.headers.map((header, colIdx) => {
    const maxLen = Math.max(
      header.raw.length,
      ...node.rows.map((r) => (r[colIdx]?.raw.length ?? 0)),
    );
    return Math.min(Math.max(maxLen, 6), 60);
  });
  const totalLen = lens.reduce((acc, v) => acc + v, 0) || 1;
  const colWidthsTwips = lens.map((l) => cmToTwips((USABLE_WIDTH_CM * l) / totalLen));
  const totalWidthTwips = colWidthsTwips.reduce((acc, v) => acc + v, 0);

  const totalRows = 1 + node.rows.length;
  const isShort = totalRows <= 15;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: node.headers.map(
      (cell, colIdx) =>
        new TableCell({
          width: { size: colWidthsTwips[colIdx], type: WidthType.DXA },
          shading: {
            type: ShadingType.CLEAR,
            color: 'auto',
            fill: primaryHex,
          },
          margins: {
            top: 60,
            bottom: 60,
            left: 100,
            right: 100,
          },
          children: [
            new Paragraph({
              keepNext: true,
              spacing: { after: ptToTwips(1) },
              children: renderInlines(cell.inlines, {
                sizePt: 9.5,
                color: WHITE_HEX,
                bold: true,
              }),
            }),
          ],
        }),
    ),
  });

  const bodyRows = node.rows.map((row, rowIdx) => {
    const k = rowIdx + 1;
    const keepNext = isShort && k < totalRows - 1;
    return new TableRow({
      cantSplit: true,
      children: Array.from({ length: colCount }, (_, colIdx) => {
        const cell = row[colIdx];
        return new TableCell({
          width: { size: colWidthsTwips[colIdx], type: WidthType.DXA },
          margins: {
            top: 60,
            bottom: 60,
            left: 100,
            right: 100,
          },
          children: [
            new Paragraph({
              keepNext,
              spacing: { after: ptToTwips(1) },
              children: cell ? renderInlines(cell.inlines, { sizePt: 9.5 }) : [],
            }),
          ],
        });
      }),
    });
  });

  const gridBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: TABLE_BORDER_HEX,
  };

  out.push(
    new Table({
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      columnWidths: colWidthsTwips,
      width: { size: totalWidthTwips, type: WidthType.DXA },
      borders: {
        top: gridBorder,
        bottom: gridBorder,
        left: gridBorder,
        right: gridBorder,
        insideHorizontal: gridBorder,
        insideVertical: gridBorder,
      },
      rows: [headerRow, ...bodyRows],
    }),
  );

  out.push(new Paragraph({ spacing: { after: ptToTwips(2) } }));
  return out;
}

function buildCalloutBlock(
  node: Extract<BlockNode, { type: 'callout' }>,
  label: string,
): FileChild[] {
  const { fill, border } = CALLOUT_COLORS[node.kind];
  const widthTwips = cmToTwips(USABLE_WIDTH_CM);
  const borderSpec = {
    style: BorderStyle.SINGLE,
    size: 6,
    color: border,
  };

  const calloutTable = new Table({
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [widthTwips],
    width: { size: widthTwips, type: WidthType.DXA },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: widthTwips, type: WidthType.DXA },
            shading: {
              type: ShadingType.CLEAR,
              color: 'auto',
              fill,
            },
            borders: {
              top: borderSpec,
              bottom: borderSpec,
              left: borderSpec,
              right: borderSpec,
            },
            margins: {
              top: 100,
              bottom: 100,
              left: 140,
              right: 140,
            },
            children: [
              new Paragraph({
                spacing: { after: ptToTwips(2) },
                children: [
                  new TextRun({ text: `${label}: `, bold: true }),
                  ...renderInlines(node.inlines),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  return [calloutTable, new Paragraph({ spacing: { after: ptToTwips(2) } })];
}

function extractDocumentVersion(manual: ParsedManual): string | undefined {
  for (const entry of manual.cover.metadata) {
    if (/versi[oó]n/i.test(entry.key)) {
      return entry.value;
    }
  }
  return undefined;
}

export async function renderDocx(options: RenderDocxOptions): Promise<Buffer> {
  const missing = findMissingImages(options);
  if (missing.length > 0) {
    throw new MissingImagesError(missing);
  }

  const { manual, config, manualDir, configDir } = options;
  const strings = getStrings(config.locale);
  const primaryHex = normalizeHex(config.brand.primaryColor);
  const font = config.brand.font;

  const pageProps = {
    size: {
      width: cmToTwips(PAGE_WIDTH_CM),
      height: cmToTwips(PAGE_HEIGHT_CM),
    },
    margin: {
      top: cmToTwips(MARGIN_TOP_CM),
      bottom: cmToTwips(MARGIN_BOTTOM_CM),
      left: cmToTwips(MARGIN_LR_CM),
      right: cmToTwips(MARGIN_LR_CM),
    },
  };

  const coverChildren = buildCoverChildren(manual, config, configDir, primaryHex);
  const bodyChildren: FileChild[] = [];

  for (const block of manual.blocks) {
    switch (block.type) {
      case 'toc': {
        bodyChildren.push(
          new Paragraph({
            spacing: { after: ptToTwips(5) },
            children: [
              new TextRun({
                text: strings.tocTitle,
                bold: true,
                size: ptToHalfPt(16),
                color: primaryHex,
              }),
            ],
          }),
        );
        bodyChildren.push(
          new TableOfContents(strings.tocTitle, {
            hyperlink: true,
            headingStyleRange: '1-2',
            useAppliedParagraphOutlineLevel: true,
            hideTabAndPageNumbersInWebView: true,
          }),
        );
        break;
      }

      case 'list_of_figures': {
        bodyChildren.push(
          new TableOfContents(strings.figuresTitle, {
            hyperlink: true,
            captionLabelIncludingNumbers: strings.figureLabel,
            hideTabAndPageNumbersInWebView: true,
          }),
        );
        break;
      }

      case 'list_of_tables': {
        bodyChildren.push(
          new TableOfContents(strings.tablesTitle, {
            hyperlink: true,
            captionLabelIncludingNumbers: strings.tableLabel,
            hideTabAndPageNumbersInWebView: true,
          }),
        );
        break;
      }

      case 'heading': {
        const headingLevel =
          block.level === 2
            ? HeadingLevel.HEADING_1
            : block.level === 3
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3;
        const paraOpts: IParagraphOptions = {
          text: block.text,
          heading: headingLevel,
          keepNext: true,
          pageBreakBefore: block.level === 2 && bodyChildren.length > 0,
        };
        bodyChildren.push(new Paragraph(paraOpts));
        break;
      }

      case 'paragraph': {
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: renderInlines(block.inlines),
          }),
        );
        break;
      }

      case 'list_item': {
        const leftCm = 0.9 + 0.8 * block.level;
        const leadText = block.ordered
          ? `${block.number ?? 1}.`
          : block.level === 0
            ? '•'
            : '–';
        bodyChildren.push(
          new Paragraph({
            indent: {
              left: cmToTwips(leftCm),
              hanging: cmToTwips(0.6),
            },
            tabStops: [
              {
                type: TabStopType.LEFT,
                position: cmToTwips(leftCm),
              },
            ],
            spacing: { after: ptToTwips(3) },
            children: [
              new TextRun({ text: leadText }),
              new TextRun({ children: [new Tab()] }),
              ...renderInlines(block.inlines),
            ],
          }),
        );
        break;
      }

      case 'figure': {
        const imgPath = path.resolve(manualDir, block.path);
        const imgRun = createImageRun(imgPath, computeFigureSizeCm);
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { after: ptToTwips(2) },
            children: [imgRun],
          }),
        );
        bodyChildren.push(
          new Paragraph({
            style: CAPTION_STYLE_ID,
            children: [
              new TextRun({ text: `${strings.figureLabel} ` }),
              new SequentialIdentifier(strings.figureLabel),
              new TextRun({ text: '. ' }),
              ...renderInlines(block.inlines),
            ],
          }),
        );
        break;
      }

      case 'table': {
        bodyChildren.push(...buildTableBlock(block, primaryHex, strings.tableLabel));
        break;
      }

      case 'callout': {
        bodyChildren.push(...buildCalloutBlock(block, strings.callouts[block.kind]));
        break;
      }

      case 'page_break': {
        bodyChildren.push(new Paragraph({ children: [new PageBreak()] }));
        break;
      }
    }
  }

  const version = extractDocumentVersion(manual);
  const headerText = version
    ? `${manual.cover.title} — ${strings.versionLabel} ${version}`
    : manual.cover.title;

  const doc = new Document({
    title: manual.cover.title,
    creator: config.author || undefined,
    features: {
      updateFields: true,
    },
    styles: {
      default: {
        document: {
          run: {
            font: {
              ascii: font,
              hAnsi: font,
              cs: font,
              eastAsia: font,
            },
            size: ptToHalfPt(10.5),
          },
          paragraph: {
            spacing: {
              after: ptToTwips(5),
              line: Math.round(240 * 1.1),
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        heading1: {
          run: {
            font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
            size: ptToHalfPt(16),
            bold: true,
            color: primaryHex,
          },
          paragraph: {
            spacing: { before: ptToTwips(14), after: ptToTwips(5) },
            keepNext: true,
          },
        },
        heading2: {
          run: {
            font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
            size: ptToHalfPt(13),
            bold: true,
            color: primaryHex,
          },
          paragraph: {
            spacing: { before: ptToTwips(10), after: ptToTwips(5) },
            keepNext: true,
          },
        },
        heading3: {
          run: {
            font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
            size: ptToHalfPt(11.5),
            bold: true,
            color: DARK_HEX,
          },
          paragraph: {
            spacing: { before: ptToTwips(10), after: ptToTwips(5) },
            keepNext: true,
          },
        },
      },
      paragraphStyles: [
        {
          id: CAPTION_STYLE_ID,
          name: strings.captionStyleName,
          basedOn: 'Normal',
          next: 'Normal',
          run: {
            size: ptToHalfPt(9),
            italics: true,
            color: GRAY_HEX,
          },
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: { after: ptToTwips(10) },
          },
        },
      ],
    },
    sections: [
      {
        properties: {
          page: pageProps,
        },
        children: coverChildren,
      },
      {
        properties: {
          type: SectionType.NEXT_PAGE,
          page: pageProps,
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: headerText,
                    size: ptToHalfPt(8),
                    color: GRAY_HEX,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${strings.pageLabel} `,
                    size: ptToHalfPt(8),
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: ptToHalfPt(8),
                  }),
                ],
              }),
            ],
          }),
        },
        children: bodyChildren,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
