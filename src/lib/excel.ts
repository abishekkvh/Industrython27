/**
 * Zero-dependency OOXML (.xlsx) workbook builder and browser downloader.
 * Uses ZIP_STORED (uncompressed) entries with CRC-32 so generated files are
 * valid native Excel workbooks without introducing vulnerable dependencies.
 * All string values are written as inline strings (`t="inlineStr"`) so Excel
 * treats user-supplied text literally and never evaluates formulas.
 */

export type ExcelCell = string | number | null | undefined;

export type ExcelCellStyle =
  | 'default'
  | 'header'
  | 'bannerTitle'
  | 'bannerSubtitle'
  | 'sectionHeader'
  | 'bandAlt'
  | 'mergedGroup'
  | 'mergedGroupAlt'
  | 'badgeBold'
  | 'badgeBoldAlt'
  | 'totalRow'
  | 'center'
  | 'centerAlt';

export interface ExcelDataMerge {
  /** 0-based start row index inside `sheet.rows` */
  startRow: number;
  /** 0-based inclusive end row index inside `sheet.rows` */
  endRow: number;
  /** 0-based start column index */
  startCol: number;
  /** 0-based inclusive end column index */
  endCol: number;
}

export interface ExcelSheet {
  name: string;
  title?: string;
  subtitle?: string;
  headers: string[];
  rows: ExcelCell[][];
  merges?: ExcelDataMerge[];
  autoFilter?: boolean;
  rowStyles?: Record<number, ExcelCellStyle>;
  cellStyles?: Record<string, ExcelCellStyle>;
  wrapColumns?: number[];
}

const STYLE_ID: Record<ExcelCellStyle, number> = {
  default: 0,
  header: 1,
  bannerTitle: 2,
  bannerSubtitle: 3,
  sectionHeader: 4,
  bandAlt: 5,
  mergedGroup: 6,
  mergedGroupAlt: 7,
  badgeBold: 8,
  badgeBoldAlt: 9,
  totalRow: 10,
  center: 11,
  centerAlt: 12,
};

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  // Strip XML 1.0 illegal control characters (keep tab, LF, CR)
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(raw: string): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || 'Sheet1').slice(0, 31);
}

function columnLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function buildWorksheetXml(sheet: ExcelSheet): string {
  const colCount = sheet.headers.length;
  const horizontalMergeSet = new Set<string>();
  for (const merge of sheet.merges ?? []) {
    if (merge.endCol > merge.startCol) {
      for (let r = merge.startRow; r <= merge.endRow; r++) {
        horizontalMergeSet.add(`${r}:${merge.startCol}`);
      }
    }
  }

  const colWidths = sheet.headers.map((h, colIdx) => {
    let maxLen = h.length;
    sheet.rows.forEach((row, rowIdx) => {
      if (horizontalMergeSet.has(`${rowIdx}:${colIdx}`)) return;
      const val = row[colIdx];
      if (val !== null && val !== undefined) {
        const len = String(val).length;
        if (len > maxLen) maxLen = len;
      }
    });
    const maxCap = sheet.wrapColumns?.includes(colIdx) ? 42 : 50;
    return Math.min(Math.max(maxLen + 3, 9), maxCap);
  });

  const colsXml =
    colCount > 0
      ? `<cols>${colWidths
          .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
          .join('')}</cols>`
      : '';

  const renderCell = (
    val: ExcelCell,
    colIdx: number,
    rowNumber: number,
    styleId: number
  ): string => {
    const ref = `${columnLetter(colIdx)}${rowNumber}`;
    if (typeof val === 'number' && Number.isFinite(val)) {
      return `<c r="${ref}" s="${styleId}"><v>${val}</v></c>`;
    }
    if (val === null || val === undefined || val === '') {
      return `<c r="${ref}" s="${styleId}"/>`;
    }
    return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${escapeXml(String(val))}</t></is></c>`;
  };

  const rowsXml: string[] = [];
  const mergeRefs: string[] = [];
  let currentRowNum = 1;
  const lastColLetter = colCount > 0 ? columnLetter(colCount - 1) : 'A';

  const renderBannerRow = (text: string, style: ExcelCellStyle, height: number) => {
    const rowNum = currentRowNum++;
    const styleId = STYLE_ID[style];
    const cells = Array.from({ length: Math.max(colCount, 1) }, (_, colIdx) =>
      renderCell(colIdx === 0 ? text : null, colIdx, rowNum, styleId)
    ).join('');
    rowsXml.push(`<row r="${rowNum}" ht="${height}" customHeight="1">${cells}</row>`);
    if (colCount > 1) {
      mergeRefs.push(`A${rowNum}:${lastColLetter}${rowNum}`);
    }
  };

  if (sheet.title) {
    renderBannerRow(sheet.title, 'bannerTitle', 28);
  }
  if (sheet.subtitle) {
    renderBannerRow(sheet.subtitle, 'bannerSubtitle', 20);
  }

  const headerRowNum = currentRowNum++;
  if (colCount > 0) {
    const headerCells = sheet.headers
      .map((h, i) => renderCell(h, i, headerRowNum, STYLE_ID.header))
      .join('');
    rowsXml.push(`<row r="${headerRowNum}" ht="26" customHeight="1">${headerCells}</row>`);
  }

  const dataStartRowNum = headerRowNum + 1;
  sheet.rows.forEach((row, rowIdx) => {
    const rowNum = dataStartRowNum + rowIdx;
    const rowStyleName = sheet.rowStyles?.[rowIdx] ?? 'default';
    const rowHeight =
      rowStyleName === 'sectionHeader' ? 24 : rowStyleName === 'totalRow' ? 22 : 20;
    const cells = Array.from({ length: colCount }, (_, colIdx) => {
      const explicitStyle = sheet.cellStyles?.[`${rowIdx}:${colIdx}`];
      const resolvedStyleName = explicitStyle ?? rowStyleName;
      return renderCell(row[colIdx], colIdx, rowNum, STYLE_ID[resolvedStyleName]);
    }).join('');
    rowsXml.push(`<row r="${rowNum}" ht="${rowHeight}" customHeight="1">${cells}</row>`);
  });

  for (const merge of sheet.merges ?? []) {
    if (
      merge.startRow < 0 ||
      merge.startCol < 0 ||
      merge.endRow < merge.startRow ||
      merge.endCol < merge.startCol ||
      (merge.startRow === merge.endRow && merge.startCol === merge.endCol)
    ) {
      continue;
    }
    const r1 = dataStartRowNum + merge.startRow;
    const r2 = dataStartRowNum + merge.endRow;
    const c1 = columnLetter(merge.startCol);
    const c2 = columnLetter(merge.endCol);
    mergeRefs.push(`${c1}${r1}:${c2}${r2}`);
  }

  const autoFilterXml =
    sheet.autoFilter && colCount > 0
      ? `<autoFilter ref="A${headerRowNum}:${lastColLetter}${headerRowNum + sheet.rows.length}"/>`
      : '';

  const mergeCellsXml =
    mergeRefs.length > 0
      ? `<mergeCells count="${mergeRefs.length}">${mergeRefs
          .map((ref) => `<mergeCell ref="${ref}"/>`)
          .join('')}</mergeCells>`
      : '';

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetViews><sheetView workbookViewId="0">',
    `<pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/>`,
    '</sheetView></sheetViews>',
    colsXml,
    `<sheetData>${rowsXml.join('')}</sheetData>`,
    autoFilterXml,
    mergeCellsXml,
    '</worksheet>',
  ].join('');
}

function buildStylesXml(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<fonts count="5">',
    '<font><sz val="11"/><color rgb="FF1E293B"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><sz val="10"/><color rgb="FF334155"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF0F295C"/><name val="Calibri"/></font>',
    '</fonts>',
    '<fills count="7">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1E56C5"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF103783"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEDF3FE"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD8E6FD"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF5F8FF"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    '<borders count="3">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FF94A3B8"/></top><bottom style="medium"><color rgb="FF1E56C5"/></bottom><diagonal/></border>',
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="13">',
    // 0: default
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    // 1: header
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    // 2: bannerTitle
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>',
    // 3: bannerSubtitle
    '<xf numFmtId="0" fontId="3" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>',
    // 4: sectionHeader
    '<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>',
    // 5: bandAlt
    '<xf numFmtId="0" fontId="0" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    // 6: mergedGroup
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    // 7: mergedGroupAlt
    '<xf numFmtId="0" fontId="0" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    // 8: badgeBold
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    // 9: badgeBoldAlt
    '<xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    // 10: totalRow
    '<xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    // 11: center
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    // 12: centerAlt
    '<xf numFmtId="0" fontId="0" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
    '</cellXfs>',
    '</styleSheet>',
  ].join('');
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function createStoredZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + filename)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x0021, true); // mod date (1980-01-01)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); // compressed size
    lv.setUint32(22, data.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra field length
    local.set(nameBytes, 30);

    localParts.push(local, data);

    // Central directory header (46 bytes + filename)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // compression: STORE
    cv.setUint16(12, 0, true); // mod time
    cv.setUint16(14, 0x0021, true); // mod date
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra length
    cv.setUint16(32, 0, true); // comment length
    cv.setUint16(34, 0, true); // disk start
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // relative offset of local header
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, pos);
    pos += part.length;
  }
  return output;
}

export function buildXlsxBytes(sheets: ExcelSheet[]): Uint8Array {
  if (sheets.length === 0) {
    throw new Error('At least one sheet is required to generate an Excel workbook.');
  }
  const encoder = new TextEncoder();
  const safeSheets = sheets.map((s) => ({ ...s, name: sanitizeSheetName(s.name) }));

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ...safeSheets.map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    ),
    '</Types>',
  ].join('');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>',
  ].join('');

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',
    ...safeSheets.map(
      (s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    ),
    '</sheets>',
    '</workbook>',
  ].join('');

  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...safeSheets.map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    ),
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    '</Relationships>',
  ].join('');

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(buildStylesXml()) },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(s)),
    })),
  ];

  return createStoredZip(entries);
}

export function downloadExcel(filename: string, sheets: ExcelSheet[]): void {
  const bytes = buildXlsxBytes(sheets);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
