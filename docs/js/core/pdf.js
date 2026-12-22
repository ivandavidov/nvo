// PDF на класацията на град (и на всички градове) + общите части на PDF-ите (jsPDF, шрифт, долен колонтитул).
// jsPDF и AutoTable се зареждат едва при първото генериране (по-лека страница).
// Брошурата за училище е в brochure.js.
import { formatRankValue, rankFor, renderableCities, cityRanking, sortRanking } from './model.js';
import { noExamSource } from './config.js';
import { SCHOOL_TYPES, schoolType, joinTypes } from './school-types.js';
import { C, FONT, pt, addFonts, font, hline, fieldNumber, logo } from './pdf-theme.js';

const PAGE_MARGIN_PT = 30;

const ASSETS = new URL('../../', import.meta.url); // коренът на сайта
const scripts = {};
const files = {};

export function loadScript(path) {
  if (!scripts[path]) {
    scripts[path] = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = new URL(path, ASSETS).toString();
      el.onload = resolve;
      el.onerror = () => {
        delete scripts[path];
        reject(new Error('Failed to load ' + path));
      };
      document.head.appendChild(el);
    });
  }
  return scripts[path];
}

export async function ensurePdfLibs() {
  await loadScript('js/jspdf.umd.min.js');
  await loadScript('js/jspdf.plugin.autotable.min.js');
  const ns = window.jspdf;
  if (!ns || !ns.jsPDF || !ns.jsPDF.API || typeof ns.jsPDF.API.autoTable !== 'function') {
    throw new Error('jsPDF is not available');
  }
  return ns;
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return window.btoa(binary);
}

/** Файл от сайта (шрифт) като base64 - веднъж за страницата. */
export function fetchBase64(path) {
  if (!files[path]) {
    files[path] = fetch(new URL(path, ASSETS).toString()).then((r) => {
      if (!r.ok) {
        throw new Error('Download failed: ' + path + ' ' + r.status);
      }
      return r.arrayBuffer();
    }).then(toBase64).catch((e) => {
      delete files[path];
      throw e;
    });
  }
  return files[path];
}

export async function newDoc(ns, orientation) {
  const doc = new ns.jsPDF({ orientation, unit: 'pt', format: 'a4', compress: true });
  await addFonts(doc, fetchBase64);
  return doc;
}

/** Адресът на сайта и "стр. / общо" в долния край на всяка страница. */
export function addPageFooters(doc, margin = PAGE_MARGIN_PT) {
  const pageW = doc.internal.pageSize.getWidth();
  const y = doc.internal.pageSize.getHeight() - 15;
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    hline(doc, margin, pageW - margin, y - 12);
    font(doc, 'normal', 7.5, C.muted);
    doc.text('ivandavidov.github.io/nvo', margin, y);
    font(doc, 'medium', 7.5, C.text2);
    doc.text(p + ' / ' + pages, pageW - margin, y, { align: 'right' });
  }
}

/** Отстъпът на таблиците в PDF-ите (за модула на баловете). */
export const PDF_MARGIN = PAGE_MARGIN_PT;

/**
 * Заглавието на раздел: числото на класа в полето, червената линия, заглавие и редове с пояснения,
 * вдясно - знакът на сайта. Връща y, от което започва съдържанието.
 */
export function sectionHead(doc, grade, title, notes) {
  const right = doc.internal.pageSize.getWidth() - PAGE_MARGIN_PT;
  const x = PAGE_MARGIN_PT + 44 + 12;
  const bottom = 40 + notes.length * 12;
  fieldNumber(doc, grade, PAGE_MARGIN_PT, 44, 20, bottom, 26);
  logo(doc, right - 24, 21, 24);
  font(doc, 'bold', 14, C.ink);
  doc.text(title, x, 32);
  notes.forEach((t, k) => {
    font(doc, 'normal', 8, C.muted);
    doc.text(t, x, 47 + k * 12);
  });
  return bottom + 12;
}

/**
 * Общите опции на таблиците (AutoTable): редове с тънки линии, мастилена линия под заглавията;
 * running - заглавието на раздела, повторено на страниците, на които таблицата продължава.
 */
export function tableStyle(running) {
  return {
    margin: { left: PAGE_MARGIN_PT, right: PAGE_MARGIN_PT, top: 36, bottom: 36 },
    theme: 'plain',
    styles: { font: FONT, fontStyle: 'normal', fontSize: pt(8), textColor: C.ink, lineColor: C.line, lineWidth: { bottom: 0.4 }, cellPadding: 3, overflow: 'linebreak' },
    headStyles: { fontStyle: 'medium', textColor: C.text2, fillColor: C.surface, lineColor: C.ink, lineWidth: { bottom: 0.9 } },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) {
        font(d.doc, 'medium', 8, C.muted);
        d.doc.text(running, PAGE_MARGIN_PT, 26);
      }
    }
  };
}

/** Колоните на класацията (същите заглавия като в таблицата на сайта). */
export function rankingHeaders(model) {
  const { cfg, firstYear, totalYears } = model;
  const headers = ['№', 'Училище', 'Ранг', 'Тип / №'];
  for (let k = 0; k < 3; k++) {
    const yy = firstYear - 2001 + totalYears - k;
    const mark = noExamSource(model.grade, 2000 + yy) ? '*' : '';
    headers.push(yy + mark + ' ' + cfg.csvHeaderB + ' / уч.');
    headers.push(yy + mark + ' ' + cfg.csvHeaderM + ' / уч.');
  }
  return headers;
}

/** Бележка за година без изпит сред колоните (исторически изглед) - в данните повтаря съседна година. */
function noExamNote(model) {
  const { cfg, firstYear, totalYears } = model;
  const notes = [];
  for (let k = 2; k >= 0; k--) {
    const year = firstYear - 1 + totalYears - k;
    const source = noExamSource(model.grade, year);
    if (source) {
      notes.push('* ' + year + ' г.: ' + cfg.tableTitleType + ' не е провеждано - в колоните за ' + year
        + ' са повторени резултатите от ' + source + ' г.');
    }
  }
  return notes.join(' ');
}

/** Текстът на клетките за един ред (както се вижда в таблицата). */
export function rankingCells(model, row, position) {
  const { s } = model;
  const o = s[row.i];
  const cells = [String(position), o.l, formatRankValue(rankFor(row)), schoolType(row.type).letter + ' / ' + row.typeNo];
  row.years.forEach((y) => {
    cells.push(y.b ? y.b + ' / ' + y.bu : '');
    cells.push(y.m ? y.m + ' / ' + y.mu : '');
  });
  return cells;
}

/** Числото с два знака след запетаята, както в таблицата на сайта. */
function twoDecimals(text) {
  return text !== '' && Number.isFinite(Number(text)) ? Number(text).toFixed(2) : text;
}

/** Заглавието (с показаните видове) и таблицата на класацията на един град, от текущата страница на doc. */
function addRankingTable(doc, model, city, rows, types) {
  const { cfg } = model;
  const title = cfg.tableTitleName + ' - ' + city.name + (types ? ' - ' + joinTypes(types) + ' училища' : '') + ' - ' + cfg.tableTitleType;
  const startY = sectionHead(doc, model.grade, title, [
    // Легендата на колоната "Тип / №".
    'Тип: ' + SCHOOL_TYPES.map((t) => t.letter + ' - ' + t.lower).join(', '),
    noExamNote(model)
  ].filter(Boolean));
  // "95.08 / 158" е в две колони: резултатът е подравнен вдясно, а броят ученици - до него.
  const split = (cells) => cells.flatMap((c, i) => {
    if (i < 4) {
      return [i === 2 ? twoDecimals(c) : c];
    }
    const [score, count] = c ? c.split(' / ') : ['', ''];
    return [twoDecimals(score), count ? '/ ' + count : ''];
  });
  const columnStyles = { 0: { halign: 'right', cellWidth: 26 }, 1: { cellWidth: 'auto' }, 2: { halign: 'right', cellWidth: 46, fontStyle: 'medium' }, 3: { halign: 'center', cellWidth: 48 } };
  for (let i = 4; i < 16; i += 2) {
    columnStyles[i] = { halign: 'right', cellWidth: 40, cellPadding: { top: 3, bottom: 3, left: 3, right: 1 } };
    columnStyles[i + 1] = { textColor: C.muted, cellWidth: 36, cellPadding: { top: 3, bottom: 3, left: 1.5, right: 3 } };
  }
  doc.autoTable(Object.assign(tableStyle(title), {
    head: [rankingHeaders(model).map((h, i) => (i < 4
      ? { content: h, styles: { halign: ['right', 'left', 'right', 'center'][i] } }
      : { content: h, colSpan: 2, styles: { halign: 'center' } }))],
    body: rows.map((row, k) => split(rankingCells(model, row, k + 1))),
    startY,
    columnStyles,
    didParseCell: (d) => {
      // Отвесна линия пред всяка година.
      if (d.section === 'body' && [4, 8, 12].includes(d.column.index)) {
        d.cell.styles.lineWidth = Object.assign({ left: 0.4 }, d.cell.styles.lineWidth);
      }
    }
  }));
}

/** PDF на класацията на град - видимите редове в текущата подредба и с показаните видове (null = всички). */
export async function rankingPdf(model, city, rows, types) {
  const ns = await ensurePdfLibs();
  if (!rows.length) {
    return;
  }
  const doc = await newDoc(ns, 'landscape');
  addRankingTable(doc, model, city, rows, types);
  addPageFooters(doc);
  doc.save(model.cfg.exportPrefix + '-ranking-' + city.slug + '.pdf');
}

/**
 * PDF с класациите на всички градове: раздел (от нова страница, с отметка в съдържанието)
 * на град в реда на чиповете, всеки като PDF-а за един град в изгледа по подразбиране.
 */
export async function allRankingsPdf(model) {
  const ns = await ensurePdfLibs();
  const doc = await newDoc(ns, 'landscape');
  let first = true;
  for (const city of renderableCities(model)) {
    // като таблицата на сайта по подразбиране (колона "Ранг" низходящо, всички видове)
    const rows = sortRanking(model, cityRanking(model, city), 'rank', 'desc', null);
    if (!rows.length) {
      continue;
    }
    if (!first) {
      doc.addPage();
    }
    first = false;
    doc.outline.add(null, city.name, { pageNumber: doc.internal.getNumberOfPages() });
    addRankingTable(doc, model, city, rows, null);
    await new Promise((r) => setTimeout(r, 0)); // страницата да не замръзва
  }
  addPageFooters(doc);
  doc.save(model.cfg.exportPrefix + '-ranking-all.pdf');
}
