import {
  ConfigError,
  getStrings,
  pngPixelRatio,
  resolveFigureImagePath
} from "./chunk-BKKVX57P.js";
import "./chunk-GN25QER5.js";

// src/manual/render-docx.ts
import crypto from "crypto";
import fs from "fs";
import path2 from "path";
import zlib from "zlib";
import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
  ImageRun,
  InternalHyperlink,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  readTheme,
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
  UnderlineType,
  WidthType
} from "docx";
import { imageSize } from "image-size";

// src/manual/reference-headers.ts
import path from "path";
import JSZip from "jszip";
var REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
var HEADER_CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml";
var FOOTER_CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml";
var MEDIA_CONTENT_TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  emf: "image/x-emf",
  wmf: "image/x-wmf",
  tif: "image/tiff",
  tiff: "image/tiff"
};
var MAX_PART_BYTES = 20 * 1024 * 1024;
function parseAttr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = tag.match(new RegExp(`(?:\\s|^)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return m ? m[1] ?? m[2] : void 0;
}
function resolveTarget(baseDir, target) {
  if (target.startsWith("/")) return target.replace(/^\/+/, "");
  return path.posix.normalize(path.posix.join(baseDir, target));
}
async function readText(zip, name) {
  const file = zip.file(name);
  if (!file) return void 0;
  return (await file.async("string")).replace(/^\uFEFF/, "");
}
async function readBytes(zip, name) {
  const file = zip.file(name);
  if (!file) return void 0;
  const bytes = await file.async("uint8array");
  if (bytes.length > MAX_PART_BYTES) {
    throw new Error(`${name} is too large`);
  }
  return bytes;
}
function parseRels(xml) {
  const out = [];
  for (const m of xml.matchAll(/<Relationship\b[^>]*\/?>/g)) {
    const tag = m[0];
    const id = parseAttr(tag, "Id");
    const type = parseAttr(tag, "Type");
    const target = parseAttr(tag, "Target");
    if (!id || !type || target === void 0) continue;
    out.push({
      id,
      type,
      target,
      external: (parseAttr(tag, "TargetMode") ?? "").toLowerCase() === "external",
      tag
    });
  }
  return out;
}
async function extractReferenceHeaders(referenceBuffer) {
  const zip = await JSZip.loadAsync(referenceBuffer);
  const documentXml = await readText(zip, "word/document.xml");
  const relsXml = await readText(zip, "word/_rels/document.xml.rels");
  if (!documentXml || !relsXml) return void 0;
  const sectMatches = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  if (sectMatches.length === 0) return void 0;
  const sectPr = sectMatches[sectMatches.length - 1][0];
  const titlePgMatch = sectPr.match(/<w:titlePg\b[^>]*\/?>/);
  const titlePg = titlePgMatch ? !["0", "false", "off"].includes((parseAttr(titlePgMatch[0], "w:val") ?? "1").toLowerCase()) : false;
  const rels = new Map(parseRels(relsXml).map((r) => [r.id, r]));
  const settingsXml = await readText(zip, "word/settings.xml");
  const evenMatch = settingsXml?.match(/<w:evenAndOddHeaders\b[^>]*\/?>/);
  const evenAndOdd = evenMatch ? !["0", "false", "off"].includes((parseAttr(evenMatch[0], "w:val") ?? "1").toLowerCase()) : false;
  const files = /* @__PURE__ */ new Map();
  const mediaTypes = /* @__PURE__ */ new Map();
  const refs = [];
  const copied = /* @__PURE__ */ new Map();
  let counter = 0;
  let mediaCounter = 0;
  for (const m of sectPr.matchAll(/<w:(header|footer)Reference\b[^>]*\/?>/g)) {
    const kind = m[1];
    const type = parseAttr(m[0], "w:type") ?? "default";
    const rid = parseAttr(m[0], "r:id");
    if (!rid || !["default", "first", "even"].includes(type)) continue;
    const rel = rels.get(rid);
    if (!rel || rel.external) continue;
    const source = resolveTarget("word", rel.target);
    let part = copied.get(source);
    if (!part) {
      const bytes = await readBytes(zip, source);
      if (!bytes) continue;
      counter += 1;
      part = `ref${kind}${counter}.xml`;
      copied.set(source, part);
      files.set(`word/${part}`, bytes);
      const sourceDir = path.posix.dirname(source);
      const sourceRelsPath = `${sourceDir}/_rels/${path.posix.basename(source)}.rels`;
      const partRelsXml = await readText(zip, sourceRelsPath);
      if (partRelsXml) {
        let rewritten = partRelsXml;
        for (const prel of parseRels(partRelsXml)) {
          if (prel.external) continue;
          const mediaSource = resolveTarget(sourceDir, prel.target);
          const mediaBytes = await readBytes(zip, mediaSource);
          if (!mediaBytes) continue;
          mediaCounter += 1;
          const ext = path.posix.extname(mediaSource).slice(1).toLowerCase();
          const mediaName = `media/refhdr${mediaCounter}${ext ? `.${ext}` : ""}`;
          files.set(`word/${mediaName}`, mediaBytes);
          if (ext && MEDIA_CONTENT_TYPES[ext]) mediaTypes.set(ext, MEDIA_CONTENT_TYPES[ext]);
          const newTag = prel.tag.replace(/(\sTarget\s*=\s*)("[^"]*"|'[^']*')/, `$1"${mediaName}"`);
          rewritten = rewritten.replace(prel.tag, newTag);
        }
        files.set(`word/_rels/${part}.rels`, new TextEncoder().encode(rewritten));
      }
    }
    refs.push({ kind, type, part });
  }
  if (refs.length === 0) return void 0;
  return { refs, titlePg, evenAndOdd, files, mediaTypes };
}
function refElements(parts, ridByPart, types, kinds) {
  return parts.refs.filter((r) => types.includes(r.type) && kinds.includes(r.kind)).map((r) => `<w:${r.kind}Reference w:type="${r.type}" r:id="${ridByPart.get(r.part)}"/>`).join("");
}
function stripReferences(sectPr, kinds) {
  let out = sectPr;
  for (const kind of kinds) {
    out = out.replace(new RegExp(`<w:${kind}Reference\\b[^>]*\\/>`, "g"), "");
  }
  return out;
}
function insertReferences(sectPr, elements) {
  if (!elements) return sectPr;
  return sectPr.replace(/^(<w:sectPr\b[^>]*>)/, `$1${elements}`);
}
function addTitlePg(sectPr) {
  if (/<w:titlePg\b/.test(sectPr)) return sectPr;
  const anchor = sectPr.search(/<w:(textDirection|bidi|rtlGutter|docGrid|printerSettings)\b/);
  if (anchor >= 0) return `${sectPr.slice(0, anchor)}<w:titlePg/>${sectPr.slice(anchor)}`;
  return sectPr.replace(/<\/w:sectPr>$/, "<w:titlePg/></w:sectPr>");
}
async function applyReferenceHeaders(docxBuffer, parts) {
  const zip = await JSZip.loadAsync(docxBuffer);
  const documentXml = await readText(zip, "word/document.xml");
  const relsXml = await readText(zip, "word/_rels/document.xml.rels");
  const typesXml = await readText(zip, "[Content_Types].xml");
  if (!documentXml || !relsXml || !typesXml) return docxBuffer;
  for (const [name, bytes] of parts.files) {
    zip.file(name, bytes);
  }
  const usedIds = new Set(parseRels(relsXml).map((r) => r.id));
  let nextId = 1;
  const ridByPart = /* @__PURE__ */ new Map();
  let newRels = "";
  const partKinds = /* @__PURE__ */ new Map();
  for (const ref of parts.refs) partKinds.set(ref.part, ref.kind);
  for (const [part, kind] of partKinds) {
    while (usedIds.has(`rIdRef${nextId}`)) nextId += 1;
    const id = `rIdRef${nextId}`;
    usedIds.add(id);
    ridByPart.set(part, id);
    newRels += `<Relationship Id="${id}" Type="${REL_NS}/${kind}" Target="${part}"/>`;
  }
  zip.file(
    "word/_rels/document.xml.rels",
    relsXml.replace("</Relationships>", `${newRels}</Relationships>`)
  );
  let overrides = "";
  for (const [part, kind] of partKinds) {
    overrides += `<Override ContentType="${kind === "header" ? HEADER_CT : FOOTER_CT}" PartName="/word/${part}"/>`;
  }
  let defaults = "";
  for (const [ext, ct] of parts.mediaTypes) {
    if (!new RegExp(`<Default\\b[^>]*Extension="${ext}"`, "i").test(typesXml)) {
      defaults += `<Default ContentType="${ct}" Extension="${ext}"/>`;
    }
  }
  zip.file(
    "[Content_Types].xml",
    typesXml.replace(/(<Types\b[^>]*>)/, `$1${defaults}`).replace("</Types>", `${overrides}</Types>`)
  );
  const sections = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  let patched = documentXml;
  const replacements = [];
  const bodyTypes = parts.evenAndOdd ? ["default", "even"] : ["default"];
  const hasKind = (kind, types) => parts.refs.some((r) => r.kind === kind && types.includes(r.type));
  const last = sections[sections.length - 1];
  if (last) {
    const kinds = ["header", "footer"].filter((k) => hasKind(k, ["default"]));
    if (kinds.length > 0) {
      let next = stripReferences(last[0], [...kinds]);
      next = insertReferences(next, refElements(parts, ridByPart, bodyTypes, [...kinds]));
      replacements.push({ from: last[0], to: next, index: last.index ?? 0 });
    }
  }
  const first = sections.length > 1 ? sections[0] : void 0;
  if (first && parts.titlePg) {
    let next = addTitlePg(first[0]);
    next = insertReferences(next, refElements(parts, ridByPart, ["first"], ["header", "footer"]));
    replacements.push({ from: first[0], to: next, index: first.index ?? 0 });
  }
  replacements.sort((a, b) => b.index - a.index);
  for (const r of replacements) {
    patched = patched.slice(0, r.index) + r.to + patched.slice(r.index + r.from.length);
  }
  zip.file("word/document.xml", patched);
  if (parts.evenAndOdd && parts.refs.some((r) => r.type === "even")) {
    const settingsXml = await readText(zip, "word/settings.xml");
    if (settingsXml) {
      const next = /<w:evenAndOddHeaders\b[^>]*\/?>/.test(settingsXml) ? settingsXml.replace(/<w:evenAndOddHeaders\b[^>]*\/?>/, "<w:evenAndOddHeaders/>") : settingsXml.replace(/(<w:updateFields\b|<w:compat\b|<\/w:settings>)/, "<w:evenAndOddHeaders/>$1");
      zip.file("word/settings.xml", next);
    }
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// src/manual/render-docx.ts
var PAGE_WIDTH_CM = 21;
var PAGE_HEIGHT_CM = 29.7;
var MARGIN_LR_CM = 2.5;
var MARGIN_TOP_CM = 2.2;
var MARGIN_BOTTOM_CM = 2;
var USABLE_WIDTH_CM = 16;
var MAX_FIGURE_WIDTH_CM = 15.5;
var MAX_FIGURE_HEIGHT_CM = 17;
var MAX_COMPOSITE_HEIGHT_CM = 12;
var MAX_PORTRAIT_HEIGHT_CM = 11;
var COMPOSITE_GAP_CM = 0.4;
var COVER_LOGO_WIDTH_CM = 4;
var COVER_LOGO_MAX_HEIGHT_CM = 3;
var MAX_KEEP_TOGETHER_BODY_ROWS = 6;
var MAX_KEEP_TOGETHER_HEIGHT_CM = (PAGE_HEIGHT_CM - MARGIN_TOP_CM - MARGIN_BOTTOM_CM) * 0.6;
var TABLE_LINE_HEIGHT_CM = 0.42;
var TABLE_ROW_PADDING_CM = 0.25;
var TABLE_CELL_SIDE_PADDING_CM = 0.35;
var MIN_COL_CHAR_WIDTH_CM = 0.19;
var MIN_COL_PADDING_CM = 0.5;
var MIN_COL_MAX_CM = 4.5;
var GRAY_HEX = "555555";
var DARK_HEX = "333333";
var WHITE_HEX = "FFFFFF";
var TABLE_BORDER_HEX = "BFBFBF";
var CODE_BLOCK_FILL_HEX = "F1F1F1";
var CAPTION_STYLE_ID = "HandoverCaption";
var CALLOUT_COLORS = {
  note: { fill: "EEF4FB", border: "7FA7D9" },
  important: { fill: "FFF5E0", border: "E0A030" },
  caution: { fill: "FDECEC", border: "D9534F" },
  tip: { fill: "EAF7EE", border: "5CB85C" }
};
var TWIPS_PER_CM = 566.929133858;
var MAX_ZIP_ENTRY_BYTES = 50 * 1024 * 1024;
function cmToTwips(cm) {
  return Math.round(cm * TWIPS_PER_CM);
}
function cmToPx(cm) {
  return Math.round(cm * 96 / 2.54);
}
function ptToTwips(pt) {
  return Math.round(pt * 20);
}
function ptToHalfPt(pt) {
  return Math.round(pt * 2);
}
function normalizeHex(hex) {
  return hex.replace(/^#/, "").toUpperCase();
}
function toRasterType(detected, filePath) {
  const norm = (detected ?? path2.extname(filePath).slice(1)).toLowerCase();
  if (norm === "png") return "png";
  if (norm === "jpg" || norm === "jpeg") return "jpg";
  if (norm === "gif") return "gif";
  if (norm === "bmp") return "bmp";
  return "png";
}
var MissingImagesError = class extends Error {
  constructor(missing) {
    const lines = missing.map(
      (m) => m.kind === "logo" ? `  - logo "${m.path}" (expected at ${m.resolvedPath})` : `  - line ${m.line}: "${m.path}" (expected at ${m.resolvedPath})`
    );
    super(`Missing image file(s):
${lines.join("\n")}`);
    this.missing = missing;
    this.name = "MissingImagesError";
  }
  missing;
};
var MAX_BOOKMARK_LEN = 40;
var BOOKMARK_HASH_LEN = 8;
function toBookmarkName(anchor) {
  const sanitized = anchor.replace(/[^A-Za-z0-9_]/g, "_");
  const needsHash = sanitized !== anchor || `s_${sanitized}`.length > MAX_BOOKMARK_LEN;
  if (!needsHash) {
    return `s_${sanitized}`;
  }
  const hash = crypto.createHash("sha1").update(anchor).digest("hex").slice(0, BOOKMARK_HASH_LEN);
  const maxBaseLen = MAX_BOOKMARK_LEN - 2 - 1 - BOOKMARK_HASH_LEN;
  const base = sanitized.slice(0, maxBaseLen);
  return `s_${base}_${hash}`;
}
function findMissingImages(options) {
  const { manual, config, manualDir, configDir } = options;
  const missing = [];
  if (config.brand.logo) {
    const logoResolved = path2.resolve(configDir, config.brand.logo);
    if (!fs.existsSync(logoResolved)) {
      missing.push({
        path: config.brand.logo,
        resolvedPath: logoResolved,
        line: 0,
        kind: "logo"
      });
    }
  }
  for (const block of manual.blocks) {
    if (block.type === "figure") {
      for (const img of block.images) {
        const resolved = resolveFigureImagePath(manualDir, img.path, options.landscape ? "wide" : "portrait");
        if (!fs.existsSync(resolved)) {
          missing.push({
            path: img.path,
            resolvedPath: resolved,
            line: block.line,
            kind: "figure"
          });
        }
      }
    }
  }
  return missing;
}
var SYMBOL_FONT = "Segoe UI Symbol";
var SYMBOL_CHARS_RE = /([\u2610-\u2612\u26A0\u2713\u2714\u2717\u2718]+)/g;
function createTextRunsWithSymbolFont(base) {
  const { text: raw, ...rest } = base;
  const text = raw.replace(
    /([\u2610-\u2612]) (?=\S)(No (?=[a-z]))?/g,
    (_, box, no) => `${box}\xA0${no ? "No\xA0" : ""}`
  );
  const parts = text.split(SYMBOL_CHARS_RE);
  if (parts.length <= 1) {
    return [new TextRun({ ...rest, text })];
  }
  const runs = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      runs.push(
        new TextRun({
          ...rest,
          text: part,
          font: {
            ascii: SYMBOL_FONT,
            hAnsi: SYMBOL_FONT,
            cs: SYMBOL_FONT,
            eastAsia: SYMBOL_FONT
          }
        })
      );
    } else {
      runs.push(new TextRun({ ...rest, text: part }));
    }
  }
  return runs;
}
var IDENT_MIN_LENGTH = 10;
var IDENT_RE = /^\(?[A-Za-z][A-Za-z0-9_.]*[A-Za-z0-9][,;:)]*$/;
var MAVEN_RE = /^[A-Za-z][A-Za-z0-9_.-]*:[A-Za-z0-9_.-]*[A-Za-z0-9]$/;
function allowIdentifierBreaks(text) {
  return text.replace(/\S+/g, (word) => {
    if (word.length < IDENT_MIN_LENGTH) return word;
    if (IDENT_RE.test(word)) return word.replace(/([_.])(?=[A-Za-z0-9])/g, "$1\u200B");
    if (MAVEN_RE.test(word)) return word.replace(/([.:])(?=[A-Za-z0-9])/g, "$1\u200B");
    if (!word.includes("://") && /[A-Za-z]/.test(word) && /[/?&]/.test(word.slice(1, -1))) {
      return word.replace(/([/?&])(?=[^/?&\s])/g, "$1\u200B");
    }
    return word;
  });
}
function breakableInlines(inlines) {
  return inlines.map((n) => n.type === "link" ? n : { ...n, text: allowIdentifierBreaks(n.text) });
}
function renderInlines(inlines, opts) {
  return inlines.flatMap((node) => {
    if (node.type === "code") {
      return [
        new TextRun({
          text: node.text,
          color: opts?.color,
          bold: node.bold || opts?.bold,
          italics: node.italic || void 0,
          font: "Consolas",
          size: ptToHalfPt(9.5)
        })
      ];
    }
    if (node.type === "link") {
      const linkRuns = createTextRunsWithSymbolFont({
        text: node.text,
        color: opts?.linkColor ?? opts?.color,
        bold: opts?.bold,
        underline: { type: UnderlineType.SINGLE },
        size: opts?.sizePt !== void 0 ? ptToHalfPt(opts.sizePt) : void 0
      });
      if (node.url.startsWith("#")) {
        return [
          new InternalHyperlink({
            anchor: toBookmarkName(node.url.slice(1)),
            children: linkRuns
          })
        ];
      }
      return [
        new ExternalHyperlink({
          link: node.url,
          children: linkRuns
        })
      ];
    }
    const base = {
      text: node.text,
      color: opts?.color,
      bold: opts?.bold,
      size: opts?.sizePt !== void 0 ? ptToHalfPt(opts.sizePt) : void 0
    };
    if (node.type === "bold") {
      return createTextRunsWithSymbolFont({ ...base, bold: true });
    }
    if (node.type === "italic") {
      return createTextRunsWithSymbolFont({ ...base, italics: true });
    }
    return createTextRunsWithSymbolFont(base);
  });
}
function createImageRun(imagePath, computeSizeCm, opts) {
  const buffer = fs.readFileSync(imagePath);
  const dims = imageSize(buffer);
  const ratio = pngPixelRatio(buffer);
  const rawW = (dims.width ?? 1280) / ratio;
  const rawH = (dims.height ?? 720) / ratio;
  const crop = opts?.crop;
  const w = crop ? Math.max(1, rawW * ((crop.x2 - crop.x1) / 100)) : rawW;
  const h = crop ? Math.max(1, rawH * ((crop.y2 - crop.y1) / 100)) : rawH;
  const { widthCm, heightCm } = computeSizeCm(w, h);
  const rasterType = toRasterType(dims.type, imagePath);
  return new ImageRun({
    type: rasterType,
    data: buffer,
    transformation: {
      width: Math.max(1, cmToPx(widthCm)),
      height: Math.max(1, cmToPx(heightCm))
    },
    crop: crop ? {
      left: crop.x1,
      top: crop.y1,
      right: 100 - crop.x2,
      bottom: 100 - crop.y2
    } : void 0,
    altText: opts?.altDescription ? {
      name: path2.basename(imagePath),
      description: opts.altDescription
    } : void 0
  });
}
function decodeXml(bytes) {
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(bytes).replace(/^\uFEFF/, "");
}
function normalizeZipPath(entryName) {
  return entryName.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
}
function readZipEntry(zipBuffer, targetPath) {
  const minEocdSize = 22;
  const maxCommentSize = 65535;
  if (zipBuffer.length < minEocdSize) {
    throw new Error("not a valid ZIP archive");
  }
  let eocdOffset = -1;
  const searchStart = Math.max(0, zipBuffer.length - minEocdSize - maxCommentSize);
  for (let i = zipBuffer.length - minEocdSize; i >= searchStart; i--) {
    if (zipBuffer.readUInt32LE(i) === 101010256) {
      const commentLen = zipBuffer.readUInt16LE(i + 20);
      if (i + minEocdSize + commentLen === zipBuffer.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset === -1) {
    throw new Error("not a valid ZIP archive");
  }
  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  if (totalEntries === 65535 || cdOffset === 4294967295 || cdOffset + cdSize > eocdOffset) {
    throw new Error("unsupported or corrupted ZIP archive");
  }
  const wanted = normalizeZipPath(targetPath);
  let pos = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > eocdOffset || zipBuffer.readUInt32LE(pos) !== 33639248) {
      throw new Error("corrupted ZIP central directory");
    }
    const method = zipBuffer.readUInt16LE(pos + 10);
    const compressedSize = zipBuffer.readUInt32LE(pos + 20);
    const fileNameLen = zipBuffer.readUInt16LE(pos + 28);
    const extraLen = zipBuffer.readUInt16LE(pos + 30);
    const commentLen = zipBuffer.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(pos + 42);
    const nameEnd = pos + 46 + fileNameLen;
    if (nameEnd > eocdOffset) {
      throw new Error("corrupted ZIP entry name");
    }
    const entryName = zipBuffer.subarray(pos + 46, nameEnd).toString("utf8");
    pos = nameEnd + extraLen + commentLen;
    if (normalizeZipPath(entryName) !== wanted) {
      continue;
    }
    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 67324752) {
      throw new Error("corrupted ZIP local file header");
    }
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) {
      throw new Error("corrupted ZIP entry data");
    }
    const compressed = zipBuffer.subarray(dataStart, dataEnd);
    if (method === 0) {
      return compressed;
    }
    if (method === 8) {
      return zlib.inflateRawSync(compressed, { maxOutputLength: MAX_ZIP_ENTRY_BYTES });
    }
    throw new Error(`unsupported ZIP compression method (${method})`);
  }
  return void 0;
}
function parseXmlAttr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tag.match(new RegExp(`(?:\\s|^)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return match ? match[1] ?? match[2] : void 0;
}
function parseTwipsAttr(tag, name) {
  const raw = parseXmlAttr(tag, name);
  if (raw === void 0) return void 0;
  const num = Number(raw);
  return Number.isFinite(num) && Number.isInteger(num) ? num : void 0;
}
function defaultPageProps() {
  return {
    size: {
      width: cmToTwips(PAGE_WIDTH_CM),
      height: cmToTwips(PAGE_HEIGHT_CM)
    },
    margin: {
      top: cmToTwips(MARGIN_TOP_CM),
      bottom: cmToTwips(MARGIN_BOTTOM_CM),
      left: cmToTwips(MARGIN_LR_CM),
      right: cmToTwips(MARGIN_LR_CM)
    },
    usableWidthCm: USABLE_WIDTH_CM
  };
}
function toLandscape(page) {
  if (page.size.orientation === PageOrientation.LANDSCAPE) return page;
  const width = Number(page.size.width);
  const height = Number(page.size.height);
  const [short, long] = width < height ? [width, height] : [height, width];
  const margins = Number(page.margin.left) + Number(page.margin.right);
  return {
    size: { width: short, height: long, orientation: PageOrientation.LANDSCAPE },
    margin: page.margin,
    usableWidthCm: (long - margins) / cmToTwips(1)
  };
}
function parseReferencePageProps(documentXml) {
  const base = defaultPageProps();
  const sectMatches = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  if (sectMatches.length === 0) {
    return base;
  }
  const sectPr = sectMatches[sectMatches.length - 1][0];
  let actualWidthTwips = Number(base.size.width);
  let size = base.size;
  const pgSzMatch = sectPr.match(/<w:pgSz\b[^>]*\/?>/);
  if (pgSzMatch) {
    const tag = pgSzMatch[0];
    const w = parseTwipsAttr(tag, "w:w");
    const h = parseTwipsAttr(tag, "w:h");
    const orient = parseXmlAttr(tag, "w:orient");
    if (w !== void 0 && w > 0 && h !== void 0 && h > 0) {
      actualWidthTwips = w;
      if (orient === "landscape") {
        size = { width: h, height: w, orientation: PageOrientation.LANDSCAPE };
      } else if (orient === "portrait") {
        size = { width: w, height: h, orientation: PageOrientation.PORTRAIT };
      } else {
        size = { width: w, height: h };
      }
    }
  }
  let margin = base.margin;
  let leftTwips = Number(base.margin.left);
  let rightTwips = Number(base.margin.right);
  const pgMarMatch = sectPr.match(/<w:pgMar\b[^>]*\/?>/);
  if (pgMarMatch) {
    const tag = pgMarMatch[0];
    const top = parseTwipsAttr(tag, "w:top");
    const bottom = parseTwipsAttr(tag, "w:bottom");
    const left = parseTwipsAttr(tag, "w:left");
    const right = parseTwipsAttr(tag, "w:right");
    const header = parseTwipsAttr(tag, "w:header");
    const footer = parseTwipsAttr(tag, "w:footer");
    const gutter = parseTwipsAttr(tag, "w:gutter");
    margin = {
      top: top ?? base.margin.top,
      bottom: bottom ?? base.margin.bottom,
      left: left ?? base.margin.left,
      right: right ?? base.margin.right,
      ...header !== void 0 ? { header } : {},
      ...footer !== void 0 ? { footer } : {},
      ...gutter !== void 0 ? { gutter } : {}
    };
    leftTwips = Number(margin.left);
    rightTwips = Number(margin.right);
  }
  const computedUsableCm = (actualWidthTwips - leftTwips - rightTwips) / TWIPS_PER_CM;
  const usableWidthCm = computedUsableCm > 2 ? computedUsableCm : USABLE_WIDTH_CM;
  return { size, margin, usableWidthCm };
}
function collectExistingStyleKeys(stylesXml) {
  const ids = /* @__PURE__ */ new Set();
  const names = /* @__PURE__ */ new Set();
  const idByName = /* @__PURE__ */ new Map();
  const styleRe = /<w:style\b([^>]*)(?:\/>|>([\s\S]*?)<\/w:style>)/g;
  for (const match of stylesXml.matchAll(styleRe)) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";
    const styleId = parseXmlAttr(attrs, "w:styleId");
    const styleType = parseXmlAttr(attrs, "w:type")?.toLowerCase();
    if (styleId) {
      ids.add(styleId);
    }
    const nameMatch = body.match(/<w:name\b[^>]*\/?>/);
    if (nameMatch) {
      const styleName = parseXmlAttr(nameMatch[0], "w:val");
      if (styleName && (!styleType || styleType === "paragraph")) {
        const key = styleName.trim().toLowerCase();
        names.add(key);
        if (styleId && !idByName.has(key)) {
          idByName.set(key, styleId);
        }
      }
    }
  }
  return { ids, names, idByName };
}
function resolveReferenceStyleId(reference, preferredId, styleName) {
  if (reference.existingStyleIds.has(preferredId)) {
    return preferredId;
  }
  if (styleName) {
    return reference.styleIdByName.get(styleName.trim().toLowerCase());
  }
  return void 0;
}
function loadReferenceDoc(refPath, configDir, locale) {
  const m = getStrings(locale).manifest;
  const resolvedPath = path2.resolve(configDir, refPath);
  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    throw new ConfigError(resolvedPath, m.referenceDocNotFound(refPath, resolvedPath));
  }
  let buffer;
  try {
    buffer = fs.readFileSync(resolvedPath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, msg));
  }
  let stylesBytes;
  let documentBytes;
  try {
    stylesBytes = readZipEntry(buffer, "word/styles.xml");
    documentBytes = readZipEntry(buffer, "word/document.xml");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, msg));
  }
  if (!stylesBytes) {
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, "missing word/styles.xml"));
  }
  const stylesXml = decodeXml(stylesBytes);
  if (!/<w:styles\b/.test(stylesXml)) {
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, "word/styles.xml has no <w:styles> element"));
  }
  let theme;
  try {
    theme = readTheme(buffer);
  } catch {
    theme = void 0;
  }
  const pageProps = documentBytes ? parseReferencePageProps(decodeXml(documentBytes)) : defaultPageProps();
  const { ids, names, idByName } = collectExistingStyleKeys(stylesXml);
  return {
    resolvedPath,
    buffer,
    stylesXml,
    theme,
    pageProps,
    existingStyleIds: ids,
    existingStyleNames: names,
    styleIdByName: idByName
  };
}
function readReferenceHeading1Color(stylesXml, styleId) {
  if (!styleId) return void 0;
  for (const match of stylesXml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    if (parseXmlAttr(match[1] ?? "", "w:styleId") !== styleId) continue;
    const colorTag = (match[2] ?? "").match(/<w:color\b[^>]*\/?>/);
    const val = colorTag ? parseXmlAttr(colorTag[0], "w:val") : void 0;
    return val && /^[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : void 0;
  }
  return void 0;
}
function resolveTableHeaderHex(config, reference) {
  if (config.brand.tableHeaderColor) return normalizeHex(config.brand.tableHeaderColor);
  if (reference?.heading1Color) return reference.heading1Color;
  return normalizeHex(config.brand.primaryColor);
}
function contrastTextHex(fillHex) {
  const r = parseInt(fillHex.slice(0, 2), 16);
  const g = parseInt(fillHex.slice(2, 4), 16);
  const b = parseInt(fillHex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? DARK_HEX : WHITE_HEX;
}
function computeFigureSizeCm(w, h, usableWidthCm = USABLE_WIDTH_CM) {
  const maxFigureWidthCm = usableWidthCm === USABLE_WIDTH_CM ? MAX_FIGURE_WIDTH_CM : Math.max(1, Math.min(usableWidthCm - 0.5, usableWidthCm));
  let widthCm = Math.min(usableWidthCm, w < 1280 ? maxFigureWidthCm * w / 1280 : maxFigureWidthCm);
  let heightCm = widthCm * h / w;
  const maxHeightCm = h > w ? MAX_PORTRAIT_HEIGHT_CM : MAX_FIGURE_HEIGHT_CM;
  if (heightCm > maxHeightCm) {
    widthCm = widthCm * maxHeightCm / heightCm;
    heightCm = maxHeightCm;
  }
  return { widthCm, heightCm };
}
function computeFlowSizeCm(w, h, usableWidthCm) {
  let widthCm = usableWidthCm - 0.5;
  let heightCm = widthCm * h / w;
  const maxHeightCm = usableWidthCm > 20 ? 13.4 : 21;
  if (heightCm > maxHeightCm) {
    widthCm = widthCm * maxHeightCm / heightCm;
    heightCm = maxHeightCm;
  }
  return { widthCm, heightCm };
}
function computeRowSlotSizeCm(w, h, count, usableWidthCm = USABLE_WIDTH_CM) {
  const slotMaxWidth = (usableWidthCm - COMPOSITE_GAP_CM * (count - 1)) / count;
  let widthCm = slotMaxWidth;
  let heightCm = widthCm * h / w;
  const maxHeightCm = h > w ? MAX_PORTRAIT_HEIGHT_CM : MAX_COMPOSITE_HEIGHT_CM;
  if (heightCm > maxHeightCm) {
    widthCm = widthCm * maxHeightCm / heightCm;
    heightCm = maxHeightCm;
  }
  return { widthCm, heightCm };
}
function computeCompositeSlotSizeCm(w, h, count, usableWidthCm = USABLE_WIDTH_CM) {
  const slotMaxWidth = (usableWidthCm - COMPOSITE_GAP_CM * (count - 1)) / count;
  let widthCm = slotMaxWidth;
  let heightCm = widthCm * h / w;
  if (heightCm > MAX_COMPOSITE_HEIGHT_CM) {
    widthCm = widthCm * MAX_COMPOSITE_HEIGHT_CM / heightCm;
    heightCm = MAX_COMPOSITE_HEIGHT_CM;
  }
  if (widthCm > slotMaxWidth) {
    heightCm = heightCm * slotMaxWidth / widthCm;
    widthCm = slotMaxWidth;
  }
  return { widthCm, heightCm };
}
var COVER_LONG_TITLE = 34;
function buildOwnCover(manual, config, configDir, primaryHex, landscape = false) {
  const [titleGapCm, metaGapCm] = landscape ? [2.5, 1.5] : [6, 5];
  const children = [];
  const logoPath = config.brand.logo ? path2.resolve(configDir, config.brand.logo) : void 0;
  let logoHeightCm = 0;
  if (logoPath && fs.existsSync(logoPath)) {
    const logoRun = createImageRun(logoPath, (w, h) => {
      const scale = Math.min(COVER_LOGO_WIDTH_CM / w, COVER_LOGO_MAX_HEIGHT_CM / h);
      logoHeightCm = h * scale;
      return { widthCm: w * scale, heightCm: logoHeightCm };
    });
    children.push(new Paragraph({ spacing: { after: ptToTwips(8) }, children: [logoRun] }));
  }
  children.push(
    new Paragraph({
      spacing: { after: 0 },
      children: [new TextRun({ text: config.organization, bold: true, size: ptToHalfPt(12), color: DARK_HEX })]
    }),
    new Paragraph({
      spacing: { before: cmToTwips(Math.max(titleGapCm / 2, titleGapCm - logoHeightCm)), after: ptToTwips(6), line: 240, lineRule: LineRuleType.AUTO },
      children: [
        new TextRun({
          text: manual.cover.title,
          bold: true,
          size: ptToHalfPt(manual.cover.title.length > COVER_LONG_TITLE ? 28 : 36),
          color: primaryHex
        })
      ]
    }),
    new Paragraph({
      spacing: { after: cmToTwips(metaGapCm) },
      border: { bottom: { style: BorderStyle.SINGLE, size: 24, color: primaryHex, space: 14 } },
      children: [new TextRun({ text: manual.cover.subtitle ?? "", size: ptToHalfPt(18), color: DARK_HEX })]
    })
  );
  if (manual.cover.metadata.length > 0) {
    const colWidths = [cmToTwips(5), cmToTwips(USABLE_WIDTH_CM - 5)];
    const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
    const line = { style: BorderStyle.SINGLE, size: 4, color: TABLE_BORDER_HEX };
    children.push(
      new Table({
        layout: TableLayoutType.FIXED,
        columnWidths: colWidths,
        width: { size: colWidths[0] + colWidths[1], type: WidthType.DXA },
        borders: { top: line, bottom: line, left: none, right: none, insideHorizontal: line, insideVertical: none },
        rows: manual.cover.metadata.map(
          (entry) => new TableRow({
            cantSplit: true,
            children: [
              [new TextRun({ text: entry.key, size: ptToHalfPt(10), color: GRAY_HEX })],
              renderInlines(entry.inlines, { sizePt: 10, linkColor: primaryHex })
            ].map(
              (runs, i) => new TableCell({
                width: { size: colWidths[i], type: WidthType.DXA },
                margins: { top: 70, bottom: 70, left: i === 0 ? 0 : 100, right: 100 },
                children: [new Paragraph({ spacing: { after: 0 }, children: runs })]
              })
            )
          })
        )
      })
    );
  }
  return children;
}
function buildCoverChildren(manual, config, configDir, primaryHex, reference, landscape = false) {
  if (!reference) return buildOwnCover(manual, config, configDir, primaryHex, landscape);
  const children = [];
  for (let k = 0; k < 3; k++) {
    children.push(new Paragraph({}));
  }
  if (config.brand.logo) {
    const logoPath = path2.resolve(configDir, config.brand.logo);
    if (fs.existsSync(logoPath)) {
      const logoRun = createImageRun(logoPath, (w, h) => ({
        widthCm: COVER_LOGO_WIDTH_CM,
        heightCm: COVER_LOGO_WIDTH_CM * h / w
      }));
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [logoRun]
        })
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
          size: ptToHalfPt(12)
        })
      ]
    })
  );
  for (let k = 0; k < 2; k++) {
    children.push(new Paragraph({}));
  }
  const coverTitleStyleId = reference ? resolveReferenceStyleId(reference, "Title", "Title") : void 0;
  children.push(
    reference ? new Paragraph({
      ...coverTitleStyleId ? { style: coverTitleStyleId } : { alignment: AlignmentType.CENTER },
      children: [
        new TextRun({
          text: manual.cover.title,
          ...coverTitleStyleId ? {} : { bold: true, size: ptToHalfPt(26) }
        })
      ]
    }) : new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: manual.cover.title,
          bold: true,
          size: ptToHalfPt(26),
          color: primaryHex
        })
      ]
    })
  );
  if (manual.cover.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: manual.cover.subtitle,
            size: ptToHalfPt(14)
          })
        ]
      })
    );
  }
  for (let k = 0; k < 4; k++) {
    children.push(new Paragraph({}));
  }
  if (manual.cover.metadata.length > 0) {
    const colWidths = [cmToTwips(4.5), cmToTwips(9)];
    const rows = manual.cover.metadata.map(
      (entry) => new TableRow({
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
                    size: ptToHalfPt(10)
                  })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: colWidths[1], type: WidthType.DXA },
            children: [
              new Paragraph({
                children: renderInlines(entry.inlines, { sizePt: 10, linkColor: primaryHex })
              })
            ]
          })
        ]
      })
    );
    children.push(
      new Table({
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        columnWidths: colWidths,
        width: { size: colWidths[0] + colWidths[1], type: WidthType.DXA },
        borders: TableBorders.NONE,
        rows
      })
    );
  }
  return children;
}
function cellPlainText(cell) {
  if (!cell) return "";
  return cell.inlines.map((n) => n.text).join("");
}
function estimateTableHeightCm(headers, rows, colWidthsTwips) {
  const rowHeight = (cells) => {
    let maxLines = 1;
    colWidthsTwips.forEach((twips, colIdx) => {
      const charsPerLine = Math.max(
        1,
        Math.floor((twips / 567 - TABLE_CELL_SIDE_PADDING_CM) / MIN_COL_CHAR_WIDTH_CM)
      );
      const lines = cellPlainText(cells[colIdx]).split("\n").reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
      if (lines > maxLines) maxLines = lines;
    });
    return maxLines * TABLE_LINE_HEIGHT_CM + TABLE_ROW_PADDING_CM;
  };
  return rowHeight(headers) + rows.reduce((acc, row) => acc + rowHeight(row), 0);
}
function unbreakableWords(text) {
  return allowIdentifierBreaks(text).replace(/([a-záéíóúñ]{3}-)(?=[a-záéíóúñ])/g, "$1 ").split(/[\s\u200B]+/);
}
var BALANCE_STEP_CM = 0.25;
var BALANCE_MAX_MOVES = 60;
var BALANCE_SAMPLE_ROWS = 80;
function balanceWidths(headers, rows, initial) {
  if (initial.length < 2 || rows.length === 0) return initial;
  const sample = [headers, ...rows.slice(0, BALANCE_SAMPLE_ROWS)];
  const lengths = sample.map((row) => initial.map((_, i) => cellPlainText(row[i]).split("\n").map((l) => l.length)));
  const floors = initial.map((width, i) => {
    let longest = 1;
    for (const row of sample) {
      for (const word of unbreakableWords(cellPlainText(row[i]))) {
        if (word.length > longest && word.length * MIN_COL_CHAR_WIDTH_CM + MIN_COL_PADDING_CM <= MIN_COL_MAX_CM) longest = word.length;
      }
    }
    return Math.min(width, longest * MIN_COL_CHAR_WIDTH_CM + MIN_COL_PADDING_CM);
  });
  const linesOf = (i, width) => {
    const perLine = Math.max(1, Math.floor((width - TABLE_CELL_SIDE_PADDING_CM) / MIN_COL_CHAR_WIDTH_CM));
    return lengths.map((row) => row[i].reduce((acc, l) => acc + Math.max(1, Math.ceil(l / perLine)), 0));
  };
  const widths = [...initial];
  const lines = widths.map((w, i) => linesOf(i, w));
  const total = (cols) => lengths.reduce((acc, _, r) => acc + Math.max(...cols.map((c) => c[r])), 0);
  let current = total(lines);
  for (let move = 0; move < BALANCE_MAX_MOVES; move++) {
    let best = null;
    for (let from = 0; from < widths.length; from++) {
      for (const amount of [BALANCE_STEP_CM, BALANCE_STEP_CM * 3]) {
        if (widths[from] - amount < floors[from]) continue;
        const thinner = linesOf(from, widths[from] - amount);
        for (let to = 0; to < widths.length; to++) {
          if (to === from) continue;
          const wider = linesOf(to, widths[to] + amount);
          const height = total(lines.map((c, i) => i === from ? thinner : i === to ? wider : c));
          if (height < current && (!best || height < best.height)) best = { from, to, amount, height };
        }
      }
    }
    if (!best) break;
    widths[best.from] -= best.amount;
    widths[best.to] += best.amount;
    lines[best.from] = linesOf(best.from, widths[best.from]);
    lines[best.to] = linesOf(best.to, widths[best.to]);
    current = best.height;
  }
  return widths;
}
function computeTableColumnWidthsTwips(headers, rows, usableWidthCm = USABLE_WIDTH_CM) {
  const largo = headers.map((header, colIdx) => {
    const maxLen = Math.max(
      ...cellPlainText(header).split("\n").map((l) => l.length),
      ...rows.flatMap((r) => cellPlainText(r[colIdx]).split("\n").map((l) => l.length))
    );
    return Math.min(60, Math.max(8, maxLen));
  });
  const mini = headers.map((header, colIdx) => {
    const texts = [cellPlainText(header), ...rows.map((r) => cellPlainText(r[colIdx]))];
    const maxWordLen = texts.reduce((acc, text) => {
      for (const word of unbreakableWords(text)) {
        if (word.length > acc) acc = word.length;
      }
      return acc;
    }, 1);
    return Math.min(MIN_COL_MAX_CM, maxWordLen * MIN_COL_CHAR_WIDTH_CM + MIN_COL_PADDING_CM);
  });
  const totalLen = largo.reduce((acc, v) => acc + v, 0) || 1;
  let widthsCm = largo.map((l, idx) => Math.max(mini[idx], usableWidthCm * l / totalLen));
  const sumCm = widthsCm.reduce((acc, v) => acc + v, 0);
  const excess = sumCm - usableWidthCm;
  if (excess > 0) {
    const slack = widthsCm.map((w, idx) => Math.max(0, w - mini[idx]));
    const totalSlack = slack.reduce((acc, v) => acc + v, 0);
    if (totalSlack >= excess && totalSlack > 0) {
      widthsCm = widthsCm.map((w, idx) => w - excess * slack[idx] / totalSlack);
    } else {
      let ceiling = usableWidthCm;
      let left = usableWidthCm;
      const ascending = [...mini].sort((a, b) => a - b);
      for (const [i, m] of ascending.entries()) {
        const share = left / (ascending.length - i);
        if (m > share) {
          ceiling = share;
          break;
        }
        left -= m;
      }
      widthsCm = mini.map((m) => Math.min(m, ceiling));
    }
  }
  return balanceWidths(headers, rows, widthsCm).map(cmToTwips);
}
var TABLE_SPACERS = /* @__PURE__ */ new WeakSet();
function tableSpacer() {
  const spacer = new Paragraph({ spacing: { before: 0, after: 0, line: ptToTwips(10), lineRule: LineRuleType.EXACT } });
  TABLE_SPACERS.add(spacer);
  return spacer;
}
function buildTableBlock(node, primaryHex, tableLabel, usableWidthCm = USABLE_WIDTH_CM, captionStyleId = CAPTION_STYLE_ID, headerFillHex = primaryHex) {
  const out = [];
  const headerTextHex = contrastTextHex(headerFillHex);
  if (node.caption && node.captionInlines) {
    out.push(
      new Paragraph({
        style: captionStyleId,
        keepNext: true,
        children: [
          new TextRun({ text: `${tableLabel} ` }),
          new SequentialIdentifier(tableLabel),
          new TextRun({ text: ". " }),
          ...renderInlines(node.captionInlines, { linkColor: primaryHex })
        ]
      })
    );
  }
  const colCount = node.headers.length;
  const colWidthsTwips = computeTableColumnWidthsTwips(node.headers, node.rows, usableWidthCm);
  const totalWidthTwips = colWidthsTwips.reduce((acc, v) => acc + v, 0);
  const keepWholeTable = node.rows.length <= MAX_KEEP_TOGETHER_BODY_ROWS && estimateTableHeightCm(node.headers, node.rows, colWidthsTwips) <= MAX_KEEP_TOGETHER_HEIGHT_CM;
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: node.headers.map(
      (cell, colIdx) => new TableCell({
        width: { size: colWidthsTwips[colIdx], type: WidthType.DXA },
        shading: {
          type: ShadingType.CLEAR,
          color: "auto",
          fill: headerFillHex
        },
        margins: {
          top: 60,
          bottom: 60,
          left: 100,
          right: 100
        },
        children: [
          new Paragraph({
            keepNext: true,
            spacing: { after: ptToTwips(1) },
            children: renderInlines(breakableInlines(cell.inlines), {
              sizePt: 9.5,
              color: headerTextHex,
              bold: true,
              linkColor: headerTextHex
            })
          })
        ]
      })
    )
  });
  const bodyRows = node.rows.map((row, rowIdx) => {
    const keepNext = keepWholeTable && rowIdx < node.rows.length - 1;
    return new TableRow({
      cantSplit: true,
      height: node.rowHeightCm !== void 0 ? { value: cmToTwips(node.rowHeightCm), rule: HeightRule.ATLEAST } : void 0,
      children: Array.from({ length: colCount }, (_, colIdx) => {
        const cell = row[colIdx];
        return new TableCell({
          width: { size: colWidthsTwips[colIdx], type: WidthType.DXA },
          margins: {
            top: 60,
            bottom: 60,
            left: 100,
            right: 100
          },
          children: cell && cell.inlines.length === 1 && cell.inlines[0].type === "text" && cell.inlines[0].text.includes("\n") ? cell.inlines[0].text.split("\n").map(
            (line, lineIdx, arr) => new Paragraph({
              keepNext: keepNext || void 0,
              spacing: { after: lineIdx === arr.length - 1 ? ptToTwips(1) : 0 },
              children: line ? createTextRunsWithSymbolFont({
                text: allowIdentifierBreaks(line),
                size: ptToHalfPt(lineIdx === 0 ? 9.5 : 8),
                color: lineIdx === 0 ? void 0 : "666666"
              }) : []
            })
          ) : [
            new Paragraph({
              keepNext: keepNext || void 0,
              spacing: { after: ptToTwips(1) },
              children: cell ? renderInlines(cell.noBreak ? cell.inlines : breakableInlines(cell.inlines), { sizePt: 9.5, linkColor: primaryHex }) : []
            })
          ]
        });
      })
    });
  });
  const gridBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: TABLE_BORDER_HEX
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
        insideVertical: gridBorder
      },
      rows: [headerRow, ...bodyRows]
    })
  );
  out.push(tableSpacer());
  return out;
}
function buildCalloutBlock(node, label, primaryHex, usableWidthCm = USABLE_WIDTH_CM) {
  const { fill, border } = CALLOUT_COLORS[node.kind];
  const widthTwips = cmToTwips(usableWidthCm);
  const borderSpec = {
    style: BorderStyle.SINGLE,
    size: 6,
    color: border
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
              color: "auto",
              fill
            },
            borders: {
              top: borderSpec,
              bottom: borderSpec,
              left: borderSpec,
              right: borderSpec
            },
            margins: {
              top: 100,
              bottom: 100,
              left: 140,
              right: 140
            },
            children: [
              new Paragraph({
                spacing: { after: ptToTwips(2) },
                children: [
                  new TextRun({ text: `${label}: `, bold: true }),
                  ...renderInlines(node.inlines, { linkColor: primaryHex })
                ]
              })
            ]
          })
        ]
      })
    ]
  });
  return [calloutTable, tableSpacer()];
}
function buildCodeBlock(node) {
  const lines = node.lines.length > 0 ? node.lines : [""];
  const out = lines.map(
    (line, idx) => new Paragraph({
      indent: {
        left: cmToTwips(0.2),
        right: cmToTwips(0.2)
      },
      spacing: {
        before: 0,
        after: 0,
        line: 240,
        lineRule: LineRuleType.AUTO
      },
      keepLines: true,
      keepNext: idx < lines.length - 1 ? true : void 0,
      shading: {
        type: ShadingType.CLEAR,
        color: "auto",
        fill: CODE_BLOCK_FILL_HEX
      },
      children: [
        new TextRun({
          text: line || " ",
          font: {
            ascii: "Consolas",
            hAnsi: "Consolas",
            cs: "Consolas",
            eastAsia: "Consolas"
          },
          size: ptToHalfPt(8.5)
        })
      ]
    })
  );
  out.push(
    new Paragraph({
      spacing: { after: ptToTwips(2), line: ptToTwips(8), lineRule: LineRuleType.EXACT }
    })
  );
  return out;
}
function extractDocumentVersion(manual) {
  for (const entry of manual.cover.metadata) {
    if (/versi[oó]n/i.test(entry.key)) {
      return entry.value;
    }
  }
  return void 0;
}
async function renderDocx(options) {
  const missing = findMissingImages(options);
  if (missing.length > 0) {
    throw new MissingImagesError(missing);
  }
  const { manual, config, manualDir, configDir, chapterPageBreak = true } = options;
  const strings = getStrings(config.locale);
  const primaryHex = normalizeHex(config.brand.primaryColor);
  const font = config.brand.font;
  const reference = config.brand.referenceDoc ? loadReferenceDoc(config.brand.referenceDoc, configDir, config.locale) : void 0;
  const basePage = reference ? reference.pageProps : defaultPageProps();
  const resolvedPage = options.landscape ? toLandscape(basePage) : basePage;
  const variant = options.landscape ? "wide" : "portrait";
  const pageProps = {
    size: resolvedPage.size,
    margin: resolvedPage.margin
  };
  const usableWidthCm = resolvedPage.usableWidthCm;
  const captionStyleId = reference ? resolveReferenceStyleId(reference, CAPTION_STYLE_ID, strings.captionStyleName) ?? CAPTION_STYLE_ID : CAPTION_STYLE_ID;
  const tocHeadingStyleId = reference ? resolveReferenceStyleId(reference, "TOCHeading", "TOC Heading") : void 0;
  const heading1Id = reference ? resolveReferenceStyleId(reference, "Heading1", "heading 1") : void 0;
  const tableHeaderHex = resolveTableHeaderHex(
    config,
    reference ? { stylesXml: reference.stylesXml, heading1Color: readReferenceHeading1Color(reference.stylesXml, heading1Id) } : void 0
  );
  const coverChildren = buildCoverChildren(manual, config, configDir, primaryHex, reference, options.landscape);
  const bodyChildren = [];
  const frontMatterEntries = manual.blocks.filter(
    (b) => b.type === "heading" && b.level <= 3 || b.type === "figure" || b.type === "table"
  ).length;
  const tocGap = frontMatterEntries > 40 ? 0 : ptToTwips(2);
  const tocLine = frontMatterEntries > 40 ? 226 : 240;
  let afterFrontMatter = false;
  const frontMatterTitle = (text, gapBefore) => new Paragraph({
    ...tocHeadingStyleId ? { style: tocHeadingStyleId } : { spacing: { before: gapBefore ? ptToTwips(16) : 0, after: ptToTwips(5) } },
    keepNext: true,
    children: [
      new TextRun({
        text,
        ...tocHeadingStyleId ? {} : { bold: true, size: ptToHalfPt(16) },
        ...reference ? {} : { color: primaryHex }
      })
    ]
  });
  for (const [blockIdx, block] of manual.blocks.entries()) {
    switch (block.type) {
      case "toc": {
        afterFrontMatter = true;
        bodyChildren.push(frontMatterTitle(strings.tocTitle, false));
        bodyChildren.push(
          new TableOfContents(strings.tocTitle, {
            hyperlink: true,
            headingStyleRange: "1-2",
            useAppliedParagraphOutlineLevel: true,
            hideTabAndPageNumbersInWebView: true
          })
        );
        break;
      }
      case "list_of_figures": {
        afterFrontMatter = true;
        bodyChildren.push(
          new TableOfContents(strings.figuresTitle, {
            hyperlink: true,
            captionLabelIncludingNumbers: strings.figureLabel,
            hideTabAndPageNumbersInWebView: true
          })
        );
        break;
      }
      case "list_of_tables": {
        afterFrontMatter = true;
        bodyChildren.push(
          new TableOfContents(strings.tablesTitle, {
            hyperlink: true,
            captionLabelIncludingNumbers: strings.tableLabel,
            hideTabAndPageNumbersInWebView: true
          })
        );
        break;
      }
      case "heading": {
        const headingLevel = block.level === 2 ? HeadingLevel.HEADING_1 : block.level === 3 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
        const headingRuns = createTextRunsWithSymbolFont({ text: block.text });
        const children = block.anchor ? [new Bookmark({ id: toBookmarkName(block.anchor), children: headingRuns })] : headingRuns;
        const following = manual.blocks[blockIdx + 1]?.type;
        if (block.level === 2 && (following === "list_of_figures" || following === "list_of_tables")) {
          bodyChildren.push(frontMatterTitle(block.text, bodyChildren.length > 0));
          break;
        }
        const needsChapterBreak = block.level === 2 && bodyChildren.length > 0 && (chapterPageBreak || afterFrontMatter);
        if (block.level === 2) afterFrontMatter = false;
        if (needsChapterBreak && TABLE_SPACERS.has(bodyChildren[bodyChildren.length - 1])) bodyChildren.pop();
        const paraOpts = {
          heading: headingLevel,
          // Explicit outline level: Word infers it from its built-in heading styles, LibreOffice
          // does not, and without it LibreOffice rebuilds the table of contents empty.
          outlineLevel: block.level - 2,
          keepNext: true,
          // pageBreakBefore on the heading itself (not an empty break paragraph): a break paragraph after a
          // page that ends exactly full would produce a blank page.
          pageBreakBefore: needsChapterBreak,
          children
        };
        bodyChildren.push(new Paragraph(paraOpts));
        break;
      }
      case "paragraph": {
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: renderInlines(block.inlines, { linkColor: primaryHex })
          })
        );
        break;
      }
      case "list_item": {
        const leftCm = 0.9 + 0.8 * block.level;
        const first = block.inlines[0];
        const box = !block.ordered && first?.type === "text" ? /^([\u2610-\u2612])\s+/.exec(first.text) : null;
        const inlines = box ? [{ ...first, text: first.text.slice(box[0].length) }, ...block.inlines.slice(1)] : block.inlines;
        const leadText = box ? box[1] : block.ordered ? `${block.number ?? 1}.` : block.level === 0 ? "\u2022" : "\u2013";
        bodyChildren.push(
          new Paragraph({
            indent: {
              left: cmToTwips(leftCm),
              hanging: cmToTwips(0.6)
            },
            tabStops: [
              {
                type: TabStopType.LEFT,
                position: cmToTwips(leftCm)
              }
            ],
            spacing: { after: ptToTwips(3) },
            children: [
              ...createTextRunsWithSymbolFont({ text: leadText }),
              new TextRun({ children: [new Tab()] }),
              ...renderInlines(inlines, { linkColor: primaryHex })
            ]
          })
        );
        break;
      }
      case "code_block": {
        bodyChildren.push(...buildCodeBlock(block));
        break;
      }
      case "figure": {
        if (block.rowId !== void 0) {
          const prev = manual.blocks[blockIdx - 1];
          if (prev?.type === "figure" && prev.rowId === block.rowId) break;
          const row = [];
          for (let k = blockIdx; k < manual.blocks.length; k++) {
            const candidate = manual.blocks[k];
            if (candidate.type !== "figure" || candidate.rowId !== block.rowId) break;
            row.push(candidate);
          }
          const colTwips = Math.floor(cmToTwips(usableWidthCm) / row.length);
          const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
          const cells = row.map((fig) => {
            const imgRun = createImageRun(
              resolveFigureImagePath(manualDir, fig.images[0].path, variant),
              (w, h) => computeRowSlotSizeCm(w, h, row.length, usableWidthCm),
              { crop: fig.images[0].crop, altDescription: fig.caption }
            );
            return new TableCell({
              width: { size: colTwips, type: WidthType.DXA },
              borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  keepNext: true,
                  spacing: { after: ptToTwips(2) },
                  children: [imgRun]
                }),
                new Paragraph({
                  style: captionStyleId,
                  children: [
                    new TextRun({ text: `${strings.figureLabel} ` }),
                    new SequentialIdentifier(strings.figureLabel),
                    new TextRun({ text: ". " }),
                    ...renderInlines(fig.inlines, { linkColor: primaryHex })
                  ]
                })
              ]
            });
          });
          bodyChildren.push(
            new Table({
              alignment: AlignmentType.CENTER,
              layout: TableLayoutType.FIXED,
              columnWidths: row.map(() => colTwips),
              width: { size: colTwips * row.length, type: WidthType.DXA },
              borders: TableBorders.NONE,
              rows: [new TableRow({ cantSplit: true, children: cells })]
            })
          );
          bodyChildren.push(tableSpacer());
          break;
        }
        const count = block.images.length;
        const imageChildren = [];
        block.images.forEach((img, idx) => {
          if (idx > 0) {
            imageChildren.push(new TextRun({ text: "  " }));
          }
          const imgPath = resolveFigureImagePath(manualDir, img.path, variant);
          const imgRun = createImageRun(
            imgPath,
            count > 1 ? (w, h) => computeCompositeSlotSizeCm(w, h, count, usableWidthCm) : img.path.toLowerCase().endsWith(".flujo.yaml") ? (w, h) => computeFlowSizeCm(w, h, usableWidthCm) : (w, h) => computeFigureSizeCm(w, h, usableWidthCm),
            {
              crop: img.crop,
              altDescription: block.caption
            }
          );
          imageChildren.push(imgRun);
        });
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { after: ptToTwips(2) },
            children: imageChildren
          })
        );
        bodyChildren.push(
          new Paragraph({
            style: captionStyleId,
            children: [
              new TextRun({ text: `${strings.figureLabel} ` }),
              new SequentialIdentifier(strings.figureLabel),
              new TextRun({ text: ". " }),
              ...renderInlines(block.inlines, { linkColor: primaryHex })
            ]
          })
        );
        break;
      }
      case "table": {
        bodyChildren.push(
          ...buildTableBlock(
            block,
            primaryHex,
            strings.tableLabel,
            usableWidthCm,
            captionStyleId,
            tableHeaderHex
          )
        );
        break;
      }
      case "callout": {
        bodyChildren.push(...buildCalloutBlock(block, strings.callouts[block.kind], primaryHex, usableWidthCm));
        break;
      }
      case "page_break": {
        bodyChildren.push(new Paragraph({ children: [new PageBreak()] }));
        break;
      }
    }
  }
  const version = extractDocumentVersion(manual);
  const code = manual.cover.metadata.find((e) => /^(c[oó]digo|(document )?code)\b/i.test(e.key))?.value;
  const controlText = [code, version ? `${strings.versionLabel} ${version}` : ""].filter(Boolean).join(", ");
  const rightTab = [{ type: TabStopType.RIGHT, position: cmToTwips(usableWidthCm) }];
  const hairline = { style: BorderStyle.SINGLE, size: 4, color: TABLE_BORDER_HEX, space: 4 };
  const small = (text) => new TextRun({ text, size: ptToHalfPt(8), color: GRAY_HEX });
  const builtInParagraphStyles = [
    {
      id: CAPTION_STYLE_ID,
      name: strings.captionStyleName,
      basedOn: "Normal",
      next: "Normal",
      run: {
        size: ptToHalfPt(9),
        italics: true,
        color: GRAY_HEX
      },
      paragraph: {
        alignment: AlignmentType.CENTER,
        spacing: { after: ptToTwips(10) }
      }
    },
    {
      id: "TOC1",
      name: "toc 1",
      basedOn: "Normal",
      next: "Normal",
      uiPriority: 39,
      semiHidden: true,
      unhideWhenUsed: true,
      paragraph: {
        spacing: {
          before: 0,
          after: tocGap,
          line: tocLine,
          lineRule: LineRuleType.AUTO
        }
      }
    },
    {
      id: "TOC2",
      name: "toc 2",
      basedOn: "Normal",
      next: "Normal",
      uiPriority: 39,
      semiHidden: true,
      unhideWhenUsed: true,
      paragraph: {
        indent: { left: ptToTwips(10.5) },
        spacing: {
          before: 0,
          after: tocGap,
          line: tocLine,
          lineRule: LineRuleType.AUTO
        }
      }
    },
    {
      id: "TableofFigures",
      name: "table of figures",
      basedOn: "Normal",
      next: "Normal",
      uiPriority: 99,
      semiHidden: true,
      unhideWhenUsed: true,
      paragraph: {
        spacing: { before: 0, after: tocGap, line: tocLine, lineRule: LineRuleType.AUTO }
      }
    }
  ];
  const fallbackParagraphStyles = reference ? builtInParagraphStyles.filter(
    (style) => !reference.existingStyleIds.has(style.id) && !(style.name && reference.existingStyleNames.has(style.name.trim().toLowerCase()))
  ) : builtInParagraphStyles;
  let doc;
  try {
    doc = new Document({
      title: manual.cover.title,
      creator: config.author || void 0,
      features: {
        updateFields: true
      },
      ...reference ? {
        externalStyles: reference.stylesXml,
        ...reference.theme ? { theme: reference.theme } : {},
        ...fallbackParagraphStyles.length > 0 ? { styles: { paragraphStyles: fallbackParagraphStyles } } : {}
      } : {
        styles: {
          default: {
            document: {
              run: {
                font: {
                  ascii: font,
                  hAnsi: font,
                  cs: font,
                  eastAsia: font
                },
                size: ptToHalfPt(10.5),
                language: { value: config.locale === "en" ? "en-US" : "es-ES" }
              },
              paragraph: {
                spacing: {
                  after: ptToTwips(5),
                  line: Math.round(240 * 1.1),
                  lineRule: LineRuleType.AUTO
                }
              }
            },
            heading1: {
              run: {
                font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
                size: ptToHalfPt(16),
                bold: true,
                color: primaryHex
              },
              paragraph: {
                spacing: { before: ptToTwips(14), after: ptToTwips(5) },
                keepNext: true
              }
            },
            heading2: {
              run: {
                font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
                size: ptToHalfPt(13),
                bold: true,
                color: primaryHex
              },
              paragraph: {
                spacing: { before: ptToTwips(10), after: ptToTwips(5) },
                keepNext: true
              }
            },
            heading3: {
              run: {
                font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
                size: ptToHalfPt(11.5),
                bold: true,
                color: DARK_HEX
              },
              paragraph: {
                spacing: { before: ptToTwips(10), after: ptToTwips(5) },
                keepNext: true
              }
            }
          },
          paragraphStyles: fallbackParagraphStyles
        }
      },
      sections: [
        {
          properties: {
            page: pageProps
          },
          children: coverChildren
        },
        {
          properties: {
            type: SectionType.NEXT_PAGE,
            page: pageProps
          },
          headers: {
            default: new Header({
              children: [
                new Paragraph({
                  tabStops: rightTab,
                  border: { bottom: hairline },
                  children: [small(manual.cover.subtitle ?? ""), new TextRun({ children: [new Tab()] }), small(manual.cover.title)]
                })
              ]
            })
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  tabStops: rightTab,
                  children: [
                    small(controlText),
                    new TextRun({ children: [new Tab()] }),
                    new TextRun({
                      children: [`${strings.pageLabel} `, PageNumber.CURRENT, ` ${strings.pageOf} `, PageNumber.TOTAL_PAGES],
                      size: ptToHalfPt(8),
                      color: GRAY_HEX
                    })
                  ]
                })
              ]
            })
          },
          children: bodyChildren
        }
      ]
    });
  } catch (err) {
    if (reference && config.brand.referenceDoc) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ConfigError(
        reference.resolvedPath,
        strings.manifest.referenceDocInvalid(config.brand.referenceDoc, msg)
      );
    }
    throw err;
  }
  const buffer = await Packer.toBuffer(doc);
  if (reference && config.brand.referenceHeaders !== false) {
    let parts;
    try {
      parts = await extractReferenceHeaders(reference.buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ConfigError(
        reference.resolvedPath,
        strings.manifest.referenceDocInvalid(config.brand.referenceDoc ?? "", msg)
      );
    }
    if (parts) return applyReferenceHeaders(buffer, parts);
  }
  return buffer;
}
export {
  MissingImagesError,
  allowIdentifierBreaks,
  computeTableColumnWidthsTwips,
  estimateTableHeightCm,
  findMissingImages,
  readReferenceHeading1Color,
  renderDocx,
  resolveTableHeaderHex,
  toBookmarkName
};
