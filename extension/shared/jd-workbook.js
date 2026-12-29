function xmlEscape(value) {
  return String(value || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function displayWidth(value) {
  return [...String(value || "")].reduce(
    (width, character) => width + (character.charCodeAt(0) > 255 ? 2 : 1),
    0
  );
}

function wrappedLineCount(value, width) {
  return String(value || "")
    .split(/\r?\n/)
    .reduce(
      (count, line) => count + Math.max(1, Math.ceil(displayWidth(line) / width)),
      0
    );
}

const EXCEL_MAX_COLUMN_WIDTH = 255;
const EXCEL_MAX_ROW_HEIGHT = 409;
const EXCEL_ROW_LINE_HEIGHT = 14;
const EXCEL_ROW_PADDING = 4;
const EXCEL_MAX_AUTOFIT_LINES = Math.floor(
  (EXCEL_MAX_ROW_HEIGHT - EXCEL_ROW_PADDING) / EXCEL_ROW_LINE_HEIGHT
);
const JD_MIN_COLUMN_WIDTH = 80;

function adaptiveJdWidth(rows) {
  if (!rows.length) {
    return JD_MIN_COLUMN_WIDTH;
  }

  const hasEnoughLines = (width) =>
    rows.every(
      (row) => wrappedLineCount(row[2], width) <= EXCEL_MAX_AUTOFIT_LINES
    );
  let low = JD_MIN_COLUMN_WIDTH;
  let high = EXCEL_MAX_COLUMN_WIDTH;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (hasEnoughLines(middle)) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return low;
}

function uint16(value) {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function uint32(value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return bytes;
}

function concatBytes(parts) {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStoredFiles(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = typeof file.content === "string"
      ? encoder.encode(file.content)
      : file.content;
    const checksum = crc32(data);
    const localHeader = concatBytes([
      uint32(0x04034b50),
      uint16(20),
      uint16(0x0800),
      uint16(0),
      uint16(0),
      uint16(0x0021),
      uint32(checksum),
      uint32(data.length),
      uint32(data.length),
      uint16(name.length),
      uint16(0),
      name
    ]);
    localParts.push(localHeader, data);

    centralParts.push(
      concatBytes([
        uint32(0x02014b50),
        uint16(20),
        uint16(20),
        uint16(0x0800),
        uint16(0),
        uint16(0),
        uint16(0x0021),
        uint32(checksum),
        uint32(data.length),
        uint32(data.length),
        uint16(name.length),
        uint16(0),
        uint16(0),
        uint16(0),
        uint16(0),
        uint32(0),
        uint32(localOffset),
        name
      ])
    );
    localOffset += localHeader.length + data.length;
  }

  const centralDirectory = concatBytes(centralParts);
  const end = concatBytes([
    uint32(0x06054b50),
    uint16(0),
    uint16(0),
    uint16(files.length),
    uint16(files.length),
    uint32(centralDirectory.length),
    uint32(localOffset),
    uint16(0)
  ]);
  return concatBytes([...localParts, centralDirectory, end]);
}

function excelColumnName(index) {
  let value = index + 1;
  let name = "";
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function excelCell(reference, value, styleIndex) {
  if (Number.isFinite(value)) return `<c r="${reference}" s="${styleIndex}"><v>${value}</v></c>`;
  return (
    `<c r="${reference}" s="${styleIndex}" t="inlineStr">` +
    `<is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`
  );
}

export function exportExcelWorkbook(headers, rows) {
  const linkColumnIndex = headers.indexOf('BOSS链接');
  const jdWidth = adaptiveJdWidth(rows);
  const columnWidths = headers.map((column, index) => {
    if (column === "JD") {
      return jdWidth;
    }
    const maxWidth = Math.max(
      displayWidth(column),
      ...rows.map((row) => displayWidth(row[index]))
    );
    return Math.min(45, Math.max(13, maxWidth + 5));
  });
  const headerCells = headers.map((header, index) =>
    excelCell(`${excelColumnName(index)}1`, header, 1)
  ).join("");
  const dataRows = rows.map((row, rowIndex) => {
    const height = Math.min(
      409,
      Math.max(
        24,
        Math.max(
          ...row.map((value, index) =>
            wrappedLineCount(value, columnWidths[index])
          )
        ) * EXCEL_ROW_LINE_HEIGHT + EXCEL_ROW_PADDING
      )
    );
    const cells = row.map((value, columnIndex) =>
      excelCell(
        `${excelColumnName(columnIndex)}${rowIndex + 2}`,
        value,
        columnIndex === linkColumnIndex && value ? 3 : 2
      )
    ).join("");
    return `<row r="${rowIndex + 2}" ht="${height}" customHeight="1">${cells}</row>`;
  }).join("");
  const lastColumn = excelColumnName(headers.length - 1);
  const lastRow = rows.length + 1;
  const links = rows.flatMap((row, index) => {
    const url = row[linkColumnIndex];
    return url ? [{ ref: `${excelColumnName(linkColumnIndex)}${index + 2}`, id: `rId${index + 1}`, url }] : [];
  });
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${lastColumn}${lastRow}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${columnWidths.map((width, index) =>
`<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
).join("")}</cols>
<sheetData>
<row r="1" ht="24" customHeight="1">${headerCells}</row>
${dataRows}
</sheetData>
<autoFilter ref="A1:${lastColumn}${lastRow}"/>
${links.length ? `<hyperlinks>${links.map(({ ref, id }) =>
`<hyperlink ref="${ref}" r:id="${id}"/>`
).join("")}</hyperlinks>` : ""}
</worksheet>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border>
<left style="thin"><color rgb="FFCBD5E1"/></left>
<right style="thin"><color rgb="FFCBD5E1"/></right>
<top style="thin"><color rgb="FFCBD5E1"/></top>
<bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
<diagonal/>
</border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  return zipStoredFiles([
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="岗位" sheetId="1" r:id="rId1"/></sheets>
</workbook>`
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    },
    { name: "xl/styles.xml", content: stylesXml },
    { name: "xl/worksheets/sheet1.xml", content: sheetXml },
    ...(links.length ? [{
      name: "xl/worksheets/_rels/sheet1.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${links.map(({ id, url }) =>
`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xmlEscape(url)}" TargetMode="External"/>`
).join("")}
</Relationships>`
    }] : [])
  ]);
}
