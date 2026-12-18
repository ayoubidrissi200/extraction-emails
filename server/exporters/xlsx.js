import { strToU8, zipSync } from 'fflate';

const sheetNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function xml(value) {
  return String(value).slice(0, 32767).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function column(n) {
  let result = '';
  while (n > 0) {
    n--;
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}

// Un classeur Open XML à une feuille. Les chaînes restent du texte même si elles
// commencent par un signe égal. Les références et les téléphones gardent leurs zéros.
export function xlsx(headers, data) {
  const files = {};
  const put = (name, content) => { files[name] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + content); };
  put('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  function relation(type, target) {
    return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="' + relNS + '/' + type + '" Target="' + target + '"/></Relationships>';
  }
  put('_rels/.rels', relation('officeDocument', 'xl/workbook.xml'));
  put('xl/workbook.xml', '<workbook xmlns="' + sheetNS + '" xmlns:r="' + relNS
    + '"><sheets><sheet name="Offres" sheetId="1" r:id="rId1"/></sheets></workbook>');
  put('xl/_rels/workbook.xml.rels', relation('worksheet', 'worksheets/sheet1.xml'));
  const widths = headers.map((h, i) => '<col min="' + (i + 1) + '" max="' + (i + 1)
    + '" width="' + (['email', 'metier', 'titre', 'entreprise', 'description'].includes(h) ? 44 : 23) + '" customWidth="1"/>');
  const lines = [headers, ...data].map((row, i) => '<row r="' + (i + 1) + '">'
    + row.map((value, j) => {
      const ref = column(j + 1) + (i + 1);
      if (typeof value === 'number') return '<c r="' + ref + '"><v>' + value + '</v></c>';
      return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>';
    }).join('') + '</row>');
  put('xl/worksheets/sheet1.xml', '<worksheet xmlns="' + sheetNS + '">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews>'
    + '<cols>' + widths.join('') + '</cols><sheetData>' + lines.join('') + '</sheetData>'
    + '<autoFilter ref="A1:' + column(headers.length) + lines.length + '"/></worksheet>');
  return Buffer.from(zipSync(files, { level: 3 }));
}
