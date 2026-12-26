// "Моят списък" на страниците с балове: паралелките, които посетителят е отбелязал със звездичка.
// Пази се само на това устройство (localStorage nvo-bal-list), отделно за всеки град, никога в
// адреса - като бала. Без DOM.
//
// Кодовете на паралелките не са трайни: от 2025 към 2026 около 3/4 от тях са сменили кода или името
// си, а понякога стар код е даден на друга паралелка. Затова до кода се пази и името от деня на
// добавянето, и resolveItem() сравнява първо по име - иначе след нов прием звездичката би сочила
// друга паралелка, без да личи.

const KEY = 'nvo-bal-list';
const MAX_ITEMS = 200;     // на град - предпазва от повредено или чуждо съдържание в хранилището
const MAX_TEXT = 300;

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isText = (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_TEXT;

function readAll() {
  const v = JSON.parse(localStorage.getItem(KEY) || 'null');
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

/**
 * Запазеният списък за град: { items, open }.
 *  - items: [{ s: код на училището, p: код на паралелката, school: краткото име, name: паралелката }];
 *  - open: последно е бил отворен "Моят списък", а не всички паралелки.
 * null - няма достъп до хранилището (частен прозорец): списъкът важи до затварянето на страницата.
 */
export function readList(city) {
  let all;
  try {
    all = readAll();
  } catch (e) {
    return null;
  }
  const v = own(all, city) && all[city] && typeof all[city] === 'object' ? all[city] : {};
  const items = (Array.isArray(v.items) ? v.items : [])
    .filter((x) => x && isText(x.s) && isText(x.p) && isText(x.school) && isText(x.name))
    .slice(0, MAX_ITEMS)
    .map(({ s, p, school, name }) => ({ s, p, school, name }));
  return { items, open: v.open === true && items.length > 0 };
}

/** Записва списъка за град; празен списък се маха, а без нито един град се маха и ключът. */
export function saveList(city, { items, open }) {
  try {
    const all = readAll();
    if (items.length) {
      all[city] = { items, open: !!open };
    } else {
      delete all[city];
    }
    if (Object.keys(all).length) {
      localStorage.setItem(KEY, JSON.stringify(all));
    } else {
      localStorage.removeItem(KEY);
    }
  } catch (e) {
    // няма хранилище - списъкът важи до затварянето на страницата
  }
}

/** Имената се сравняват без разлика в регистър, интервали и препинателни знаци. */
const nameKey = (name) => String(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Коя паралелка от данните (ruoSchools) е запазеният елемент:
 *  - { pcode } - същата: същото име под същия код, или под нов код в същото училище;
 *  - { pcode, was } - кодът е същият, но името е друго: was е името, с което е добавена;
 *  - null - вече я няма в данните.
 */
export function resolveItem(item, schools) {
  if (!own(schools, item.s)) {
    return null;
  }
  const p = schools[item.s].p;
  const name = nameKey(item.name);
  if (own(p, item.p) && nameKey(p[item.p].n) === name) {
    return { pcode: item.p };
  }
  const renumbered = Object.keys(p).filter((pc) => nameKey(p[pc].n) === name);
  if (renumbered.length === 1) {
    return { pcode: renumbered[0] };
  }
  return own(p, item.p) ? { pcode: item.p, was: item.name } : null;
}
