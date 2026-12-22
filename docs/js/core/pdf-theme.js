// Общият вид на PDF-ите - светлата тема на сайта (училищна тетрадка): шрифт Sofia Sans, мастилени
// линии над секциите и числото на класа в полето, вляво от червената линия.
// Цветовете са като токените в css/site.css (jsPDF не чете CSS) - при промяна там се сменят и тук.
export const FONT = 'SofiaSans';
// Статични TTF от вариативния шрифт на сайта: латиница и кирилица, цифри с еднаква ширина.
const FONTS = [['SofiaSans-Regular.ttf', 'normal'], ['SofiaSans-Medium.ttf', 'medium'], ['SofiaSans-Bold.ttf', 'bold']];
// Буквите на Sofia Sans са по-дребни от обичайното - размерите в кода са номинални.
const SCALE = 1.08;

export const C = {
  ink: [20, 24, 58],
  text2: [52, 58, 94],
  muted: [75, 82, 117],
  faint: [125, 136, 168],
  line: [207, 217, 236],
  surface: [241, 244, 250],
  primary: [34, 48, 143],
  primarySoft: [233, 237, 249],
  primarySoft2: [211, 219, 243],
  margin: [216, 87, 74],
  bel: [34, 48, 143],
  mat: [200, 64, 31],
  city: [15, 143, 134],
  nation: [75, 82, 117],
  up: [11, 112, 105],
  down: [198, 47, 47],
  closed: [198, 47, 47],
  closedSoft: [253, 236, 236],
  white: [255, 255, 255]
};
// [текст, фон] на значката за вида - като .type-badge--{key} на сайта
export const TYPE_COLORS = {
  s: [[11, 112, 105], [226, 243, 241]],
  m: [[52, 58, 94], [226, 232, 244]],
  p: [[168, 52, 15], [251, 235, 229]],
  r: [[122, 79, 214], [241, 235, 253]]
};

/** Размер в точки за номиналния размер (за AutoTable, който не минава през font()). */
export const pt = (size) => size * SCALE;

/** Зарежда шрифта в документа; load(path) връща файл от сайта като base64. */
export async function addFonts(doc, load) {
  const files = await Promise.all(FONTS.map(([f]) => load('fonts/sofia-sans-pdf/' + f)));
  FONTS.forEach(([f, style], k) => {
    doc.addFileToVFS(f, files[k]);
    doc.addFont(f, FONT, style);
  });
  doc.setFont(FONT, 'normal');
}

export function font(doc, style, size, color = C.ink) {
  doc.setFont(FONT, style);
  doc.setFontSize(pt(size));
  doc.setTextColor(color[0], color[1], color[2]);
}

export function fill(doc, c) {
  doc.setFillColor(c[0], c[1], c[2]);
}

export function stroke(doc, c, w) {
  doc.setDrawColor(c[0], c[1], c[2]);
  doc.setLineWidth(w);
}

export function hline(doc, x1, x2, y, c = C.line, w = 0.6) {
  stroke(doc, c, w);
  doc.line(x1, y, x2, y);
}

export function vline(doc, x, y1, y2, c = C.line, w = 0.6) {
  stroke(doc, c, w);
  doc.line(x, y1, x, y2);
}

/** Числото на класа в полето (ширина width от x) и червената линия вдясно от него, y1 - y2. */
export function fieldNumber(doc, num, x, width, y1, y2, size) {
  font(doc, 'bold', size, C.primary);
  // височината на цифрите е около 0.7 от размера
  doc.text(String(num), x + (width - 6) / 2, (y1 + y2) / 2 + pt(size) * 0.35, { align: 'center' });
  vline(doc, x + width, y1, y2, C.margin, 1.1);
}

/** Знакът на сайта: 4, 7, 10 и 12 в четири квадратчета. */
export function logo(doc, x, y, size) {
  const gap = size * 0.05;
  const cell = (size - gap) / 2;
  ['4', '7', '10', '12'].forEach((t, k) => {
    const cx = x + (k % 2) * (cell + gap);
    const cy = y + Math.floor(k / 2) * (cell + gap);
    fill(doc, C.primary);
    doc.rect(cx, cy, cell, cell, 'F');
    font(doc, 'bold', cell * 0.72, C.white);
    doc.text(t, cx + cell / 2, cy + cell / 2 + pt(cell * 0.72) * 0.35, { align: 'center' });
  });
}
