// Балове по паралелки за град (/7/balove/{град}/). Данните са в js/ruo-{град}.js
// (глобални ruoYears и ruoSchools, зареждат се преди този модул).
// Логиката е пренесена 1:1 от стария шаблон на RuoPage; състоянието е в адреса
// (?school=&profile=). "Моят бал" и "Пол" (core/bal.js) не е в адреса - пази се само в
// localStorage, за да не стига до анализите. Там е и "Моят списък" (core/bal-list.js) - паралелките,
// отбелязани със звездичка.
import { icon } from '../ui/icons.js';
import { esc } from '../ui/dom.js';
import { searchKey, expandAbbreviations } from '../ui/search-text.js';
import { createCombobox } from '../ui/combobox.js';
import { whenHighcharts, lineOptions, createChart, token, onThemeChange } from '../ui/chart-theme.js';
import { rememberCity } from '../core/city-memory.js';
import { readList, saveList, resolveItem } from '../core/bal-list.js';
import { MIN_BAL, MAX_BAL, MAX_NVO, FORMULAS, GRADE_POINTS, GENDERS, parseScore, balFromParts, yearView, reach, readSavedBal, saveBal } from '../core/bal.js';

const YEARS_TO_SHOW = 4;
const OVERVIEW_YEARS_TO_SHOW = 3;
const KLASIRANE_CHARTS = 3;
const KLASS_NAMES = ['1-во', '2-ро', '3-то', '4-то'];
// Под тази ширина (телефон в двата режима, таблет) "Училище" и "Паралелка" са една колона с два
// реда: иначе името на паралелката остава с 90-140 px и се вижда само "Математическ…".
const OVERVIEW_COMPACT = window.matchMedia('(max-width: 1023px)');

/* global ruoYears, ruoSchools */
const years = typeof ruoYears !== 'undefined' ? ruoYears : [];
const schools = typeof ruoSchools !== 'undefined' ? ruoSchools : {};

const firstVisibleYi = Math.max(0, years.length - YEARS_TO_SHOW);
const pageYears = years.slice(firstVisibleYi);
const latestYi = pageYears.length - 1;
const overviewFirstYi = Math.max(0, latestYi - (OVERVIEW_YEARS_TO_SHOW - 1));

const state = {
  school: '',
  profile: '',
  view: '',           // "Пол" в детайлите: '' (всички), 'm' или 'f' - кои редове и серии са откроени
  sortCol: latestYi >= 0 ? 'year-' + latestYi : 'school',
  sortDir: -1,
  filter: '',
  bal: null,          // "Моят бал" (число) или null
  balGender: '',      // "Пол" до "Моят бал": '' (без значение), 'm' или 'f' - по него е "Топ паралелки"
  reachOnly: false,   // само паралелките в обсега на бала
  listOnly: false     // "Моят списък" - само отбелязаните със звездичка
};
let overviewRows = [];
let missingRows = [];   // от списъка, но вече ги няма в данните - виждат се само в "Моят списък"
let trendChart = null;
let klasiraneCharts = [];

const el = {
  schoolInput: document.getElementById('school-input'),
  profile: document.getElementById('profile-select'),
  gender: document.getElementById('detail-gender'),         // само за градове с данни по пол за някоя от годините
  empty: document.getElementById('detail-empty'),
  section: document.getElementById('detail-section'),
  name: document.getElementById('detail-school-name'),
  profileLink: document.getElementById('detail-profile'),
  genderNote: document.getElementById('detail-gender-note'),   // само за градове с данни по пол
  table: document.getElementById('detail-table'),
  thead: document.getElementById('overview-thead'),
  tbody: document.getElementById('overview-tbody'),
  search: document.getElementById('overview-search'),
  listView: document.getElementById('list-view'),
  listCount: document.getElementById('list-count'),
  listClear: document.getElementById('list-clear'),
  listHint: document.querySelector('.ov-bar__hint'),
  balInput: document.getElementById('bal-input'),
  balClear: document.getElementById('bal-clear'),
  balOnly: document.getElementById('bal-only'),
  balGender: document.getElementById('bal-gender'),         // само за градове с данни по пол за последната година
  balHint: document.getElementById('bal-hint'),
  calcToggle: document.getElementById('bal-calc-toggle'),
  calc: document.getElementById('bal-calc'),
  bel: document.getElementById('bal-bel'),
  mat: document.getElementById('bal-mat'),
  formula: document.getElementById('bal-formula'),
  grade1: document.getElementById('bal-grade1'),
  grade2: document.getElementById('bal-grade2'),
  calcResult: document.getElementById('bal-result'),
  calcSchool: document.getElementById('bal-school'),        // само за градове с НВО 7 клас
  calcSchoolNote: document.getElementById('bal-school-note')
};

const isGender = (v) => v === 'm' || v === 'f';

/** Бал с два знака след точката - еднаква ширина, за да са колоните подравнени (490.50, не 490.5). */
function fmt(v) {
  return v !== null && v !== undefined && v !== 0 ? Number(v).toFixed(2) : '-';
}

function visibleData(d) {
  return d.slice(firstVisibleYi);
}

/* ---------------- Адрес ---------------- */

function writeUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('school');
  url.searchParams.delete('profile');
  url.searchParams.delete('gender');
  if (state.school && schools[state.school]) {
    url.searchParams.set('school', state.school);
    if (state.profile && schools[state.school].p[state.profile]) {
      url.searchParams.set('profile', state.profile);
    }
  }
  const query = url.searchParams.toString();
  try {
    history.replaceState(null, '', url.pathname + (query ? '?' + query : '') + url.hash);
  } catch (e) {
    // Safari ограничава replaceState - адресът ще се обнови при следващата промяна.
  }
}

function readUrl() {
  const params = new URLSearchParams(window.location.search);
  const school = params.get('school') || '';
  let profile = params.get('profile') || '';
  // gender=true от по-стари връзки (разбивка по пол) не е нужен - таблицата винаги я показва; избраният
  // пол е личен и не е в адреса - пази се само на устройството (като бала).
  // Само собствени ключове: "?school=constructor" / "&profile=__proto__" иначе минават проверката и чупят init().
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  if (!school || !own(schools, school)) {
    writeUrl();
    return;
  }
  const p = schools[school].p;
  // По-старите връзки може да са с водещи нули в кода на паралелката ("03909" → "3909").
  if (profile && !own(p, profile)) {
    profile = profile.replace(/^0+(?=.)/, '');
  }
  selectSchool(school, profile && own(p, profile) ? profile : '', false);
  writeUrl();
}

/* ---------------- Обобщение за всички паралелки ---------------- */

function minOf(entries, idx) {
  const vals = entries.map((e) => e[idx]).filter((v) => v > 0);
  return vals.length ? Math.min(...vals) : 0;
}

function maxOf(entries, idx) {
  const vals = entries.map((e) => e[idx]).filter((v) => v > 0);
  return vals.length ? Math.max(...vals) : 0;
}

function aggregateAllProfiles(code) {
  const pcodes = Object.keys(schools[code].p);
  const result = [];
  for (let yi = 0; yi < pageYears.length; yi++) {
    const sourceYi = firstVisibleYi + yi;
    const yearData = [];
    for (let ki = 0; ki < 4; ki++) {
      const entries = [];
      pcodes.forEach((pc) => {
        const d = schools[code].p[pc].d;
        const k = d[sourceYi] ? d[sourceYi][ki] : null;
        if (k) {
          entries.push(k);
        }
      });
      yearData.push(entries.length === 0 ? null : [
        minOf(entries, 0), minOf(entries, 1), minOf(entries, 2),
        maxOf(entries, 3), maxOf(entries, 4), maxOf(entries, 5)
      ]);
    }
    result.push(yearData);
  }
  return result;
}

function currentData() {
  return state.profile ? visibleData(schools[state.school].p[state.profile].d) : aggregateAllProfiles(state.school);
}

/* ---------------- Детайли ---------------- */

function populateProfiles() {
  if (!state.school) {
    el.profile.innerHTML = '<option value="">- Изберете паралелка -</option>';
    el.profile.disabled = true;
    return;
  }
  const p = schools[state.school].p;
  el.profile.innerHTML = '<option value="">Всички паралелки</option>'
    + Object.keys(p).map((pc) => '<option value="' + esc(pc) + '">' + esc(p[pc].n) + '</option>').join('');
  el.profile.disabled = false;
  el.profile.value = state.profile;
}

function selectSchool(code, profile, scroll) {
  state.school = code;
  state.profile = profile || '';
  el.schoolInput.value = code ? schools[code].n : '';
  populateProfiles();
  showDetail();
  if (scroll) {
    document.getElementById('detail').scrollIntoView({ block: 'start' });
  }
}

function showDetail() {
  const has = !!state.school;
  el.section.hidden = !has;
  el.empty.hidden = has;
  if (!has) {
    return;
  }
  el.name.textContent = schools[state.school].f;
  // Връзка към профила на училището - само ако има такъв (s; кодовете само от РУО нямат).
  el.profileLink.hidden = !schools[state.school].s;
  el.profileLink.href = '../../../school/' + encodeURIComponent(state.school) + '/#grade-7';
  const d = currentData();
  renderGenderNote(d);
  renderDetailTable(d);
  el.table.dataset.view = state.view;
  renderCharts(d, state.profile ? schools[state.school].p[state.profile].n : 'Всички паралелки');
}

/** Отбелязва балове, които са по общия минимум, защото за избрания пол няма данни. */
function commonTag() {
  return '<span class="common-tag" title="Няма данни за ' + GENDERS[state.balGender].many + ' - показан е общият бал">общ</span>';
}

const G_MIN = { '': 0, m: GENDERS.m.min, f: GENDERS.f.min };
const G_MAX = { '': 3, m: GENDERS.m.max, f: GENDERS.f.max };

const hasScores = (yearData) => !!yearData && yearData.some((k) => k && k.some((v) => v > 0));
const hasGenderScores = (yearData) => !!yearData
  && yearData.some((k) => k && [G_MIN.m, G_MIN.f, G_MAX.m, G_MAX.f].some((i) => k[i] > 0));

/** Показваните години с балове, но без данни по пол. */
function yearsWithoutGender(d) {
  return pageYears.filter((y, yi) => hasScores(d[yi]) && !hasGenderScores(d[yi]));
}

/** За избраното има данни по пол поне за една от показаните години. */
const hasGenderData = (d) => d.some(hasGenderScores);

/** "2023", "2023 и 2024", "2023, 2024 и 2025". */
function listYears(ys) {
  return ys.length < 2 ? ys.join('') : ys.slice(0, -1).join(', ') + ' и ' + ys[ys.length - 1];
}

/**
 * Под името на училището: къде няма данни по пол. Зависи само от данните, не от избрания пол -
 * иначе редът би се появявал и изчезвал и таблицата би подскачала.
 */
function renderGenderNote(d) {
  if (!el.genderNote) {
    return;
  }
  const missing = yearsWithoutGender(d);
  const text = !hasGenderData(d)
    ? 'Няма данни по пол за ' + (state.profile ? 'тази паралелка' : 'това училище') + ' - показани са общите балове.'
    : missing.length ? 'За ' + listYears(missing) + ' няма данни по пол - показани са само общите балове.' : '';
  el.genderNote.hidden = !text;
  el.genderNote.textContent = text;
}

/**
 * Таблицата с детайлите: винаги всички години с по две колони (Мин, Макс). Когато има данни по
 * пол, всяко класиране е на три реда - общо, момчета, момичета - при всеки избор в "Пол": изборът
 * само откроява редове (applyDetailView), затова таблицата не си сменя размера. Класиране без
 * нито един бал през годините е на един ред.
 */
function renderDetailTable(d) {
  const byGender = hasGenderData(d);
  const yis = pageYears.map((y, i) => i).reverse();
  const thead = '<thead><tr><th rowspan="2" class="col-klass">Класиране</th>'
    + yis.map((yi) => '<th colspan="2" class="center group-start">' + pageYears[yi] + '</th>').join('')
    + '</tr><tr>' + yis.map(() => '<th class="num group-start">Мин</th><th class="num">Макс</th>').join('') + '</tr></thead>';
  const cells = (ki, g) => yis.map((yi) => '<td class="num group-start">' + fmt(scoreAt(d, yi, ki, G_MIN[g])) + '</td>'
    + '<td class="num">' + fmt(scoreAt(d, yi, ki, G_MAX[g])) + '</td>').join('');
  const tbody = KLASS_NAMES.map((kname, ki) => {
    if (!byGender) {
      return '<tr><td class="col-klass">' + kname + '</td>' + cells(ki, '') + '</tr>';
    }
    const any = d.some((yearData) => yearData && hasScores([yearData[ki]]));
    return '<tr class="klass-start"><td class="col-klass"><strong>' + kname + '</strong>' + (any ? ' общо' : '') + '</td>' + cells(ki, '') + '</tr>'
      + (any ? ['m', 'f'] : []).map((g) => '<tr class="klass-gender" data-gender="' + g + '"><td class="col-klass"><span class="sr-only">' + kname + ' </span>'
        + '<span class="gender-dot gender-dot--' + g + '" aria-hidden="true"></span>' + GENDERS[g].many + '</td>' + cells(ki, g) + '</tr>').join('');
  }).join('');
  el.table.classList.toggle('balove-detail__table--gender', byGender);
  el.table.innerHTML = thead + '<tbody>' + tbody + '</tbody>';
}

/** Вижда ли се серията при избрания пол (сериите без пол - винаги). */
const inView = (gender) => !gender || !state.view || gender === state.view;

/**
 * Избраният пол в детайлите: откроява редовете му и оставя в графиките само неговите серии. Нищо не
 * се строи наново - редовете, осите и легендата са същите, затова страницата не подскача.
 */
function applyDetailView() {
  el.table.dataset.view = state.view;
  [trendChart, ...klasiraneCharts].filter(Boolean).forEach((chart) => {
    const own = chart.series.filter((x) => x.options.custom && x.options.custom.gender);
    own.forEach((x) => x.setVisible(inView(x.options.custom.gender), false));
    if (own.length) {
      chart.redraw(false);
    }
  });
}

const MIN_PLOT = 140;    // px за самите балове - под толкова графиката не се чете
const LEGEND_ROW = 19;   // px - един ред в легендата

/**
 * Дълго име на паралелката (в заглавието) и легенда на много редове иначе смачкват графиката на
 * телефон - тя расте, докато за баловете останат поне MIN_PLOT px. Редът "Моят бал" в легендата се
 * брои и без бал: полето му е по-надолу в страницата и въвеждането не бива да я мести.
 */
function keepPlotHeight(chart, height) {
  const around = chart.chartHeight - chart.plotHeight + (state.bal === null ? LEGEND_ROW : 0);
  const want = Math.max(height, Math.ceil(around + MIN_PLOT));
  if (want !== chart.chartHeight) {
    chart.setSize(undefined, want, false);
  }
}

function chartBase(title, categories, type) {
  const options = lineOptions({ height: 290, categories });
  options.chart.type = type;
  options.chart.events = { render() { keepPlotHeight(this, options.chart.height); } };
  options.title = { text: title, align: 'left', style: { color: token('--text-2', '#3a465c'), fontSize: '13px', fontWeight: '650' } };
  // Мин. и Макс. са на един ред, "Моят бал" - винаги на следващия (width), без да пренарежда другите.
  options.legend = { enabled: true, align: 'left', alignColumns: false, width: 230, itemStyle: { color: token('--text-2', '#3a465c'), fontWeight: '600', fontSize: '12px' } };
  options.yAxis.title = { text: 'Бал', style: { color: token('--chart-axis', '#5f6b82') } };
  options.yAxis.startOnTick = false;
  options.yAxis.endOnTick = false;
  options.tooltip.useHTML = false;
  options.tooltip.formatter = undefined;
  options.tooltip.valueDecimals = 2; // както в таблиците
  options.plotOptions.column = { borderRadius: 4, borderWidth: 0, groupPadding: 0.18 };
  if (state.bal !== null) {
    // "Моят бал" - пунктирна линия; оста винаги я побира (и когато балът е над или под всички).
    options.yAxis.plotLines = [balPlotLine()];
    options.yAxis.softMin = state.bal;
    options.yAxis.softMax = state.bal;
  }
  return options;
}

const BAL_LINE_ID = 'my-bal';

/** Линията "Моят бал" - без надпис върху графиката (той закрива стълбовете и точките); името е в легендата. */
function balPlotLine() {
  return { id: BAL_LINE_ID, value: state.bal, color: token('--success', '#0f7a43'), width: 2, dashStyle: 'Dash', zIndex: 4 };
}

/** "Моят бал" в легендата до сериите: празна серия със същия цвят и пунктир; клик скрива/показва линията. */
function balLegendSeries() {
  if (state.bal === null) {
    return [];
  }
  return [{
    name: 'Моят бал ' + state.bal.toFixed(2),
    type: 'line',
    data: [],
    color: token('--success', '#0f7a43'),
    dashStyle: 'Dash',
    marker: { enabled: false },
    enableMouseTracking: false,
    // show/hide идват след смяната на видимостта (legendItemClick в Highcharts 11 - вече след нея).
    events: {
      show() {
        this.chart.yAxis[0].removePlotLine(BAL_LINE_ID);
        this.chart.yAxis[0].addPlotLine(balPlotLine());
      },
      hide() {
        this.chart.yAxis[0].removePlotLine(BAL_LINE_ID);
      }
    }
  }];
}

/** Един бал от данните или null (в данните 0 значи, че няма такъв). */
function scoreAt(d, yi, ki, idx) {
  const k = d[yi] ? d[yi][ki] : null;
  return k && k[idx] > 0 ? k[idx] : null;
}

// Цветовете на пола - едни и същи в таблицата (.gender-dot) и в графиките; различни от тези на Мин., Макс. и
// от зелената линия "Моят бал" (затова не --chart-3).
const genderColor = (g) => (g === 'm' ? token('--chart-6', '#0b7fb3') : token('--chart-4', '#c2367a'));

const commonColor = () => token('--text-4', '#8a94a6');
/** Полът на серията - по него applyDetailView я показва или скрива. */
const ofGender = (g) => ({ color: genderColor(g), custom: { gender: g }, visible: inView(g) });
/** Светъл стълб с контур - максимумът. */
const lightColumn = (color) => ({ color: window.Highcharts.color(color).setOpacity(0.3).get(), borderColor: color, borderWidth: 1 });

/**
 * Трендът по пол: цветът (и формата на точката) е полът, плътна линия - минимумът, пунктир -
 * максимумът. Когато за някоя година няма данни по пол, отдолу е и общият бал в сиво - иначе
 * годината би изчезнала от графиката.
 */
function genderLines(values, withCommon) {
  const dash = { dashStyle: 'ShortDash' };
  const f = { marker: { symbol: 'diamond', radius: 5 } };
  return [
    ...(withCommon ? [
      { name: 'Мин. общо', data: values(G_MIN['']), color: commonColor() },
      { name: 'Макс. общо', data: values(G_MAX['']), color: commonColor(), ...dash }
    ] : []),
    { name: 'Мин. момчета', data: values(G_MIN.m), ...ofGender('m') },
    { name: 'Мин. момичета', data: values(G_MIN.f), ...ofGender('f'), ...f },
    { name: 'Макс. момчета', data: values(G_MAX.m), ...ofGender('m'), ...dash },
    { name: 'Макс. момичета', data: values(G_MAX.f), ...ofGender('f'), ...dash, ...f }
  ];
}

/** Стълбовете за една година по пол; година без данни по пол - общите балове в сиво. */
function genderColumns(values, yearHasGender) {
  if (!yearHasGender) {
    return [
      { name: 'Мин. общо', data: values(G_MIN['']), color: commonColor() },
      { name: 'Макс. общо', data: values(G_MAX['']), ...lightColumn(commonColor()) }
    ];
  }
  return [
    { name: 'Мин. момчета', data: values(G_MIN.m), ...ofGender('m') },
    { name: 'Мин. момичета', data: values(G_MIN.f), ...ofGender('f') },
    { name: 'Макс. момчета', data: values(G_MAX.m), ...ofGender('m'), ...lightColumn(genderColor('m')) },
    { name: 'Макс. момичета', data: values(G_MAX.f), ...ofGender('f'), ...lightColumn(genderColor('f')) }
  ];
}

/**
 * Графика по пол: сериите са четири, затова легендата е в две равни колони (минимумите над
 * максимумите), а графиката е по-висока с колкото е вторият ред на легендата. Скритите серии пазят
 * мястото си - осите и стълбовете не мърдат, когато се смени полът.
 */
function genderLayout(options) {
  options.chart.height = 320;
  options.chart.ignoreHiddenSeries = false;
  const line = options.chart.type === 'line';
  // По-дълъг знак при линиите - иначе точката закрива пунктира.
  const legend = (itemWidth, columns, symbolWidth) => Object.assign({ itemDistance: 8, itemWidth, width: itemWidth * columns }, line ? { symbolWidth } : {});
  Object.assign(options.legend, legend(165, 2, 30), { itemHiddenStyle: { color: token('--text-4', '#5c687d') } });
  // На телефон колоните са по-тесни; на най-тесния не се събират две и надписите са един под друг.
  options.responsive = { rules: [
    { condition: { maxWidth: 350 }, chartOptions: { legend: legend(140, 2, 18) } },
    { condition: { maxWidth: 284 }, chartOptions: { legend: legend(200, 1, 30) } }
  ] };
  options.yAxis.tickPixelInterval = 45;
}

/**
 * Началото на оста при стълбовете: кръгло число (през 50) под най-ниския бал в графиката и "Моят
 * бал". От 0 всички стълбове изглеждат еднакви - разликите са 10-30 точки при балове над 400.
 */
function columnAxisMin(series) {
  const vals = series.flatMap((s) => s.data).filter((v) => v !== null);
  if (state.bal !== null) {
    vals.push(state.bal);
  }
  return vals.length ? Math.max(0, Math.floor((Math.min(...vals) - 10) / 50) * 50) : 0;
}

function renderCharts(d, label) {
  if (!window.Highcharts) {
    return;
  }
  const minColor = token('--chart-bel', '#2f54e0');
  const maxColor = token('--chart-mat', '#e8850c');

  const byGender = hasGenderData(d);
  const trendValues = (idx) => pageYears.map((y, yi) => scoreAt(d, yi, 0, idx));
  const trend = chartBase(label + ' - 1-во класиране, тренд по години', pageYears.map(String), 'line');
  trend.series = [
    ...(byGender ? genderLines(trendValues, yearsWithoutGender(d).length > 0) : [
      { name: 'Мин. бал', data: trendValues(G_MIN['']), color: minColor },
      { name: 'Макс. бал', data: trendValues(G_MAX['']), color: maxColor, dashStyle: 'ShortDash' }
    ]),
    ...balLegendSeries()
  ];
  if (byGender) {
    genderLayout(trend);
  }
  if (trendChart) {
    trendChart.destroy();
  }
  trendChart = createChart('trend-chart', trend);

  const avail = [];
  for (let yi = latestYi; yi >= 0 && avail.length < KLASIRANE_CHARTS; yi--) {
    if (d[yi] && d[yi].some((k) => !!k)) {
      avail.push(yi);
    }
  }
  klasiraneCharts.forEach((ch) => ch && ch.destroy());
  klasiraneCharts = [];
  for (let ci = 0; ci < KLASIRANE_CHARTS; ci++) {
    const box = document.getElementById('klasirane-box-' + ci);
    if (ci >= avail.length) {
      box.hidden = true;
      continue;
    }
    box.hidden = false;
    const yi = avail[ci];
    const values = (idx) => KLASS_NAMES.map((k, ki) => scoreAt(d, yi, ki, idx));
    const opts = chartBase('Балове по класирания (' + pageYears[yi] + ')', KLASS_NAMES, 'column');
    opts.series = [
      ...(byGender ? genderColumns(values, hasGenderScores(d[yi])) : [
        { name: 'Мин. бал', data: values(G_MIN['']), color: minColor },
        { name: 'Макс. бал', data: values(G_MAX['']), color: maxColor }
      ]),
      ...balLegendSeries()
    ];
    opts.yAxis.min = columnAxisMin(opts.series);
    if (byGender) {
      genderLayout(opts);
    }
    klasiraneCharts.push(createChart('klasirane-chart-' + ci, opts));
  }
}

/* ---------------- Класация на паралелките ---------------- */

const rowKey = (code, pcode) => code + '/' + pcode;

function buildOverviewRows() {
  const rows = [];
  Object.keys(schools).forEach((code) => {
    const school = schools[code];
    Object.keys(school.p).forEach((pcode) => {
      const d = visibleData(school.p[pcode].d);
      rows.push({ key: rowKey(code, pcode), code, pcode, school: school.n, schoolFull: school.f, profile: school.p[pcode].n, d, views: [], yearMins: [], trend: '', reach: null,
        hay: searchKey(school.n + ' ' + school.f + ' ' + school.p[pcode].n + ' ' + expandAbbreviations(school.n + ' ' + school.f)) });
    });
  });
  return rows;
}

/** Минимумите на 1-во класиране и трендът на всеки ред - според избрания пол. */
function applyGenderToRows() {
  overviewRows.concat(missingRows).forEach((r) => {
    r.views = r.d.map((yearData) => yearView(yearData, state.balGender));
    r.yearMins = r.views.map((v) => (v.k[0] ? v.k[0][0] : null));
    const latest = latestYi >= 0 ? r.yearMins[latestYi] : null;
    const prev = latestYi >= 1 ? r.yearMins[latestYi - 1] : null;
    r.trend = '';
    // Общ минимум срещу минимум за пола не е тренд.
    if (latest !== null && prev !== null && r.views[latestYi].common === r.views[latestYi - 1].common) {
      r.trend = latest > prev + 0.5 ? 'up' : latest < prev - 0.5 ? 'down' : 'same';
    }
  });
}

/** Докъде стига "Моят бал" за всеки ред (null без бал). */
function applyBalToRows() {
  overviewRows.concat(missingRows).forEach((r) => {
    r.reach = state.bal !== null && latestYi >= 0 ? reach(r.views[latestYi], state.bal) : null;
  });
}

/**
 * Подредбата по "Моят бал" (възходящо): паралелките, за които балът стига, по минимума, който
 * балът преминава - на първото класиране, на което стига - най-високият отгоре; така паралелка,
 * в която се влиза чак на 2-ро класиране, е между тези за 1-во с близък минимум. При равен
 * минимум - първо по-ранното класиране. Накрая "Не стига" - най-малко липсващи точки отгоре.
 * Без данни за годината - null (винаги най-отдолу).
 */
function reachSortKey(row) {
  const x = row.reach;
  if (!x || x.lowest < 0) {
    return null;
  }
  if (x.klass < 0) {
    return 10000 + (x.mins[x.lowest] - state.bal);
  }
  return (MAX_BAL - x.mins[x.klass]) + x.klass / 1000;
}

function sortValue(row, col) {
  if (col === 'reach') {
    return reachSortKey(row);
  }
  return col.indexOf('year-') === 0 ? row.yearMins[Number.parseInt(col.substring(5), 10)] : row[col];
}

function sortRows(rows) {
  return rows.slice().sort((a, b) => {
    const va = sortValue(a, state.sortCol);
    const vb = sortValue(b, state.sortCol);
    if (va === null && vb === null) {
      return 0;
    }
    if (va === null) {
      return 1;
    }
    if (vb === null) {
      return -1;
    }
    if (typeof va === 'string') {
      return state.sortDir * va.localeCompare(vb, 'bg');
    }
    return state.sortDir * (va - vb);
  });
}

/** С въведен бал таблицата е само за последната година - колоните на другите години ги няма. */
function overviewFirstShownYi() {
  return state.bal !== null ? latestYi : overviewFirstYi;
}

function renderOverviewHeader() {
  const withBal = state.bal !== null;
  // Подреждане по колона, която в този изглед я няма (по-стара година) - връщаме се към последната.
  if (withBal && state.sortCol.indexOf('year-') === 0 && state.sortCol !== 'year-' + latestYi) {
    state.sortCol = 'year-' + latestYi;
    state.sortDir = -1;
  }
  const dir = (col) => (state.sortCol === col ? (state.sortDir === 1 ? 'ascending' : 'descending') : 'none');
  const sortBtn = (col, label, own) => '<button type="button" class="th-sort'
    + (own && state.sortCol === col ? ' is-sorted' + (state.sortDir === 1 ? ' is-asc' : '') : '')
    + '" data-col="' + col + '">' + label + icon('sort') + '</button>';
  const th = (col, label, cls, title) => '<th class="' + cls + '" aria-sort="' + dir(col) + '"' + (title ? ' title="' + title + '"' : '') + '>'
    + sortBtn(col, label, false) + '</th>';
  const compact = OVERVIEW_COMPACT.matches;
  const g = GENDERS[state.balGender];
  const balLabel = 'Моят бал ' + (withBal ? state.bal.toFixed(2) : '');
  let html = '<tr><th class="num col-num">#</th>';
  if (compact) {
    // Една колона, бутоните един под друг - като редовете в клетката (училище, паралелка и с бал -
    // изводът "Моят бал"); всеки подрежда по своята стойност и сам показва, че е активен.
    const own = withBal ? ['school', 'profile', 'reach'] : ['school', 'profile'];
    const on = own.indexOf(state.sortCol) >= 0 ? state.sortCol : '';
    html += '<th class="col-profile" aria-sort="' + (on ? dir(on) : 'none') + '"><span class="ov-sorts">'
      + sortBtn('school', 'Училище', true) + sortBtn('profile', 'Паралелка', true)
      + (withBal ? sortBtn('reach', 'Моят бал', true) : '') + '</span></th>';   // без числото - тясна колона
  } else {
    html += th('school', 'Училище', 'col-school') + th('profile', 'Паралелка', 'col-profile');
    // С бал изводът е веднага след името - заради него е въведен балът.
    if (withBal) {
      html += th('reach', balLabel, 'col-verdict',
        'Подредба: по минимума, който балът преминава (на първото класиране, на което стига) - най-високият отгоре; "Не стига" накрая; клик обръща подредбата');
    }
  }
  // "Мин. 26" - годината с две цифри, както "БЕЛ 26" в класацията; пълната е за екранните четци и в подсказката.
  for (let yi = latestYi; yi >= overviewFirstShownYi(); yi--) {
    const y = String(pageYears[yi]);
    // Надписът е в един span: .num .th-sort е row-reverse и иначе "26" би излязло пред "Мин.".
    html += th('year-' + yi, '<span>Мин. <span class="th-qual"><span class="sr-only">' + y.slice(0, 2) + '</span>' + y.slice(-2) + '</span>'
      // И без избран пол има втори ред ("общо") - иначе заглавията и редовете под тях се местят при смяната му.
      + (el.balGender ? '<span class="th-gender">' + (g ? g.many : 'общо') + '</span>' : '') + '</span>',
      'num col-score' + (withBal && !compact ? ' group-start' : ''), 'Минимален бал' + (g ? ' за ' + g.many : '') + ' на 1-во класиране, ' + y);
  }
  el.thead.innerHTML = html + (withBal ? '' : '<th class="center col-trend group-start">Тренд</th>') + '</tr>';
}

const TREND = {
  up: '<span class="trend trend--up" title="По-висок бал от предходната година">' + '↑' + '</span>',
  down: '<span class="trend trend--down" title="По-нисък бал от предходната година">' + '↓' + '</span>',
  same: '<span class="trend trend--same" title="Почти без промяна">' + '→' + '</span>'
};

/**
 * Какво значи "Моят бал" за паралелката през последната година - с думи: извод ("Стига за 1-во
 * класиране", "Стига за 3-то класиране", "Не стига") и подробност с точките. С избран пол всичко е по
 * минимума за него; ако такъв няма - по общия, и подробността го казва ("общият минимум на …").
 * HTML без данни от потребителя (само числа и имената на класиранията).
 */
const minimumOf = (r) => (r.views[latestYi].common ? 'общият минимум' : 'минимумът');

function verdict(r) {
  const x = r.reach;
  const k = (ki) => '<span class="verdict__k">' + KLASS_NAMES[ki] + '</span>';
  if (!x || x.lowest < 0) {
    return { kind: 'none', title: 'Няма данни за ' + pageYears[latestYi], detail: '' };
  }
  if (x.klass >= 0) {
    // Минимумът, който балът преминава - по него е подредбата - и с колко е над него.
    const over = Math.round((state.bal - x.mins[x.klass]) * 100) / 100;
    return { kind: x.klass === 0 ? 'in' : 'later', title: 'Стига за ' + k(x.klass) + ' класиране',
      detail: minimumOf(r) + ' на ' + k(x.klass) + ' е ' + x.mins[x.klass].toFixed(2) + ' - '
        + (over === 0 ? 'балът е равен на него' : 'с ' + over.toFixed(2) + ' т. над него') };
  }
  const short = Math.round((x.mins[x.lowest] - state.bal) * 100) / 100;
  return { kind: 'out', title: 'Не стига',
    detail: lacking(short, false) + ' до ' + (r.views[latestYi].common ? 'общия минимум' : 'минимума') + ' на ' + k(x.lowest) + ' класиране' };
}

/** "липсват 3.50 т.", но "липсва 1.00 т." (точно една точка - единствено число). */
function lacking(points, capital) {
  return (capital ? 'Л' : 'л') + (points === 1 ? 'ипсва ' : 'ипсват ') + points.toFixed(2) + ' т.';
}

/**
 * Изводът в секцията "Почти стига за 1-во класиране": колко точки липсват до минимума на 1-во
 * и докъде стига балът иначе (по-късно класиране или никое).
 */
function nearVerdict(r) {
  const x = r.reach;
  const k = (ki) => '<span class="verdict__k">' + KLASS_NAMES[ki] + '</span>';
  const short = Math.round((x.mins[0] - state.bal) * 100) / 100;
  return { kind: 'near', title: lacking(short, true) + ' за ' + k(0) + ' класиране',
    detail: minimumOf(r) + ' на ' + k(0) + ' е ' + x.mins[0].toFixed(2) + ' - '
      + (x.klass > 0 ? 'балът стига за ' + k(x.klass) : 'не стига и за по-късно') };
}

function verdictHtml(r, near) {
  const v = near ? nearVerdict(r) : verdict(r);
  return '<span class="verdict verdict--' + v.kind + '">' + v.title + '</span>'
    + (v.detail ? '<span class="verdict__detail">' + v.detail + '</span>' : '');
}

/** Колко паралелки са в секциите "Почти стига за 1-во" и "Стига за 1-во" при подредбата по подразбиране с бал. */
const NEAR_FIRST = 5;
const TOP_FIRST = 5;

function renderOverview() {
  const compact = OVERVIEW_COMPACT.matches;
  const withBal = state.bal !== null;
  const table = el.thead.parentElement;
  table.classList.toggle('balove-overview__table--compact', compact);
  table.classList.toggle('balove-overview__table--bal', withBal);
  const terms = searchKey(state.filter).split(' ').filter(Boolean);
  let rows = state.listOnly ? listRows() : overviewRows;
  if (terms.length) {
    rows = rows.filter((r) => terms.every((t) => r.hay.includes(t)));
  }
  let hidden = 0;   // паралелки от списъка, скрити от "Само паралелките, за които балът стига"
  if (withBal && state.listOnly) {
    // В списъка остават и паралелките без данни за годината - посетителят сам ги е избрал.
    const shown = rows.filter((r) => !state.reachOnly || r.reach.klass >= 0 || r.reach.lowest < 0);
    hidden = rows.length - shown.length;
    rows = shown;
  } else if (withBal) {
    // С бал таблицата е за последната година - паралелките без класиране тогава ги няма (числата в
    // обобщението са само за тези с данни); "Само паралелките, за които балът стига" скрива и "Не стига".
    rows = rows.filter((r) => r.reach && r.reach.lowest >= 0 && (!state.reachOnly || r.reach.klass >= 0));
  }
  rows = sortRows(rows);
  // Подредбата по подразбиране с бал ("Моят бал" от 1-во класиране) е на до четири секции, всяка със
  // заглавен ред и плътна черта отгоре: 1) "Почти стига за 1-во класиране" - 5-те паралелки, за които
  // до минимума на 1-во липсват най-малко точки (и когато балът стига на по-късно класиране); 2) "Стига
  // за 1-во класиране" - 5-те с най-висок минимум; 3) останалите, за които балът стига (на 1-во или по-късно);
  // 4) останалите, за които не стига за нито едно класиране. В 3) и 4) - същият ред, без повторения;
  // "Не стига" винаги е накрая (reachSortKey), затова границата между тях е една.
  // При подредба по друга колона и в "Моят списък" (няколко реда) - обикновен списък.
  let near = [];
  let top = [];
  if (withBal && !state.listOnly && state.sortCol === 'reach' && state.sortDir === 1) {
    near = rows.filter((r) => r.reach.mins[0] !== null && r.reach.mins[0] > state.bal)
      .sort((a, b) => a.reach.mins[0] - b.reach.mins[0])   // стабилно: равните - в сегашния ред
      .slice(0, NEAR_FIRST);
    top = rows.filter((r) => r.reach.klass === 0).slice(0, TOP_FIRST);
    if (near.length || top.length) {
      rows = near.concat(top, rows.filter((r) => near.indexOf(r) < 0 && top.indexOf(r) < 0));
    }
  }
  const firstYi = overviewFirstShownYi();
  const cols = (compact ? 2 : 3) + latestYi - firstYi + 1 + (withBal && compact ? 0 : 1);
  const messageRow = (html) => '<tr><td colspan="' + cols + '" class="muted ov-message"><div>' + html + '</div></td></tr>';
  const hiddenRow = hidden ? messageRow((hidden === 1 ? '1 паралелка от списъка е скрита, защото балът не стига за нея.' : hidden + ' паралелки от списъка са скрити, защото балът не стига за тях.')
    + ' <button type="button" class="btn btn--sm" data-action="bal-all">Покажете всички</button>') : '';
  if (!rows.length && state.listOnly) {
    el.tbody.innerHTML = hiddenRow || messageRow(emptyListHtml(terms.length > 0));
    return;
  }
  if (!rows.length) {
    el.tbody.innerHTML = '<tr><td colspan="' + cols + '" class="muted">'
      + (withBal && state.reachOnly
        ? 'Бал ' + state.bal.toFixed(2) + ' не стига за нито една паралелка' + (terms.length ? ' за "' + esc(state.filter) + '"' : '')
          + ' през ' + pageYears[latestYi] + '. <button type="button" class="btn btn--sm bal__all" data-action="bal-all">Покажете всички</button>'
        : 'Няма паралелки за "' + esc(state.filter) + '".')
      + '</td></tr>';
    return;
  }
  const some = (n) => (n === 1 ? 'паралелката' : n + '-те паралелки');
  // Началото на всяка секция (индекс в rows) и заглавният ѝ ред; плътна черта - пред всяка без първата.
  const sections = [];
  if (near.length) {
    sections.push({ at: 0, title: 'Почти стига за 1-во класиране - ' + some(near.length) + ', за които липсват най-малко точки' });
  }
  if (top.length) {
    sections.push({ at: near.length, title: 'Стига за 1-во класиране - ' + some(top.length) + ' с най-висок минимум' });
  }
  if (sections.length) {
    const from = near.length + top.length;
    const rest = rows.slice(from);
    const out = rest.filter((r) => r.reach.klass < 0).length;
    const others = (n, order) => (n === 1 ? 'останалата паралелка' : 'останалите, ' + order);
    if (rest.length > out) {
      sections.push({ at: from, title: 'Стига за 1-во или по-късно класиране - ' + others(rest.length - out, 'по минимума, който балът преминава') });
    }
    if (out) {
      sections.push({ at: rows.length - out, title: 'Не стига за нито едно класиране - ' + others(out, 'по точките, които липсват') });
    }
  }
  const groupRow = (s, n) => '<tr class="ov-group' + (n ? ' ov-group--sep' : '') + '"><th colspan="' + cols + '">' + s.title + '</th></tr>';
  el.tbody.innerHTML = rows.map((r, i) => {
    const inNear = i < near.length;
    let html = sections.map((s, n) => (s.at === i ? groupRow(s, n) : '')).join('')
      + '<tr data-key="' + esc(r.key) + '"' + (r.missing ? '' : ' tabindex="0" data-code="' + esc(r.code) + '" data-pcode="' + esc(r.pcode) + '"') + '>'
      + '<td class="num muted col-num">' + (i + 1) + starHtml(r) + '</td>'
      + (compact
        ? '<td class="col-profile"><span class="ov-school" title="' + esc(r.schoolFull) + '">' + esc(r.school) + '</span>'
          + '<span class="ov-profile">' + esc(r.profile) + '</span>' + listNoteHtml(r)
          + (withBal ? '<span class="ov-verdict">' + verdictHtml(r, inNear) + '</span>' : '') + '</td>'
        : '<td class="col-school"><span class="clip" title="' + esc(r.schoolFull) + '">' + esc(r.school) + '</span></td>'
          + '<td class="col-profile"><span class="clip" title="' + esc(r.profile) + '">' + esc(r.profile) + '</span>' + listNoteHtml(r) + '</td>'
          + (withBal ? '<td class="col-verdict">' + verdictHtml(r, inNear) + '</td>' : ''));
    for (let yi = latestYi; yi >= firstYi; yi--) {
      const v = r.yearMins[yi];
      html += '<td class="num' + (withBal && !compact ? ' group-start' : '') + '">' + fmt(v) + (v !== null && r.views[yi].common ? commonTag() : '') + '</td>';
    }
    return html + (withBal ? '' : '<td class="center group-start">' + (TREND[r.trend] || '') + '</td>') + '</tr>';
  }).join('') + hiddenRow;
}

/* ---------------- Моят списък ---------------- */

let listItems = [];         // както са запазени (core/bal-list.js), в реда на добавяне
let listed = new Map();     // ключ на реда → { item, was } - was е старото име, ако под кода вече има друго
let clearedItems = null;    // последно изчистеният списък - за "Върнете списъка"
const unlistedMissing = new Map();   // махнати редове, които ги няма в данните - за да може да се върнат

/** Свързва запазените паралелки с редовете на таблицата; тези, които ги няма в данните, стават missingRows. */
function setListItems(items) {
  listItems = items;
  listed = new Map();
  missingRows = [];
  items.forEach((item) => {
    const found = resolveItem(item, schools);
    const key = rowKey(item.s, found ? found.pcode : item.p);
    if (listed.has(key)) {
      return;
    }
    listed.set(key, { item, was: found && found.was ? found.was : '' });
    if (!found) {
      missingRows.push({ key, code: item.s, pcode: item.p, school: item.school, schoolFull: item.school, profile: item.name,
        d: pageYears.map(() => null), views: [], yearMins: [], trend: '', reach: null, missing: true,
        hay: searchKey(item.school + ' ' + item.name + ' ' + expandAbbreviations(item.school)) });
    }
  });
  if (missingRows.length) {
    applyGenderToRows();
    applyBalToRows();
  }
}

const listRows = () => overviewRows.filter((r) => listed.has(r.key)).concat(missingRows);

const starTitle = (on) => (on ? 'Махнете от списъка' : 'Добавете в списъка');

function starHtml(r) {
  const on = listed.has(r.key);
  return '<button type="button" class="star-toggle ci" aria-pressed="' + on + '" title="' + starTitle(on) + '"'
    + ' aria-label="В моя списък: ' + esc(r.school + ', ' + r.profile) + '"></button>';
}

/** Бележка под името: паралелката вече я няма в данните или под кода ѝ има друго име. */
function listNoteHtml(r) {
  const x = listed.get(r.key);
  const text = r.missing ? 'Вече я няма в данните.'
    : x && x.was ? 'Добавена е като "' + x.was + '". Под същия код вече е това име - проверете дали е същата паралелка.' : '';
  return text ? '<span class="ov-note">' + esc(text) + '</span>' : '';
}

/** Празен изглед "Моят списък": защо е празен и какво може да се направи. */
function emptyListHtml(filtered) {
  const all = (label) => ' <button type="button" class="btn btn--sm" data-action="list-all">' + label + '</button>';
  if (listed.size && filtered) {
    return 'В списъка няма паралелки за "' + esc(state.filter) + '".' + all('Търсете във всички');
  }
  return clearedItems
    ? 'Списъкът е изчистен. <button type="button" class="btn btn--sm" data-action="list-undo">Върнете списъка</button>'
    : 'Списъкът е празен. Отворете всички паралелки и натиснете звездичката до тези, които искате да следите.' + all('Всички паралелки');
}

/** Лентата над таблицата: изгледът, броят и на едно и също място - подсказката или "Изчистете списъка". */
function renderListBar() {
  el.listView.querySelectorAll('[data-list]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.list === '1') === state.listOnly)));
  el.listCount.textContent = listed.size ? ' (' + listed.size + ')' : '';
  const canClear = state.listOnly && listed.size > 0;
  el.listClear.classList.toggle('is-off', !canClear);
  el.listHint.classList.toggle('is-off', canClear);
}

const persistList = () => saveList(CITY, { items: listItems, open: state.listOnly });

function setListView(on) {
  state.listOnly = on;
  renderListBar();
  renderOverview();
  el.tbody.closest('.table-wrap').scrollTop = 0;
  persistList();
}

/**
 * Звездичката на един ред. Таблицата не се прерисува: в "Моят списък" махнатият ред остава зачертан на
 * мястото си до следващото показване - погрешно натискане се поправя със същата звездичка.
 */
function toggleListed(tr) {
  const key = tr.dataset.key;
  const row = overviewRows.concat(missingRows).find((r) => r.key === key) || unlistedMissing.get(key);
  const on = !listed.has(key);
  if (!row) {
    return;
  }
  // Списъкът може да е сменен в друг таб - променяме запазения, не този отпреди.
  const saved = readList(CITY);
  const items = saved ? saved.items : listItems;
  if (on) {
    setListItems(items.concat({ s: row.code, p: row.pcode, school: row.school, name: row.profile }));
  } else {
    const gone = listed.get(key).item;
    if (row.missing) {
      unlistedMissing.set(key, row);
    }
    setListItems(items.filter((x) => x.s !== gone.s || x.p !== gone.p));
  }
  clearedItems = null;
  persistList();
  renderListBar();
  const star = tr.querySelector('.star-toggle');
  star.setAttribute('aria-pressed', String(on));
  star.title = starTitle(on);
  tr.classList.toggle('is-unlisted', state.listOnly && !on);
}

function setupList() {
  const saved = readList(CITY);
  if (saved) {
    setListItems(saved.items);
    state.listOnly = saved.open;
  }
  renderListBar();
  el.listView.addEventListener('click', (e) => {
    const b = e.target.closest('[data-list]');
    if (b && (b.dataset.list === '1') !== state.listOnly) {
      setListView(b.dataset.list === '1');
    }
  });
  el.listClear.addEventListener('click', () => {
    clearedItems = listItems;
    setListItems([]);
    renderListBar();
    renderOverview();
    persistList();
    el.tbody.querySelector('[data-action="list-undo"]').focus({ preventScroll: true });
  });
}

/** Бутоните в съобщенията на "Моят списък"; true - кликът е бил за тях. */
function handleListAction(target) {
  if (target.closest('[data-action="list-all"]')) {
    setListView(false);
    el.listView.querySelector('[data-list=""]').focus({ preventScroll: true });
    return true;
  }
  if (target.closest('[data-action="list-undo"]')) {
    setListItems(clearedItems || []);
    clearedItems = null;
    renderListBar();
    renderOverview();
    persistList();
    el.listClear.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/* ---------------- Моят бал ---------------- */

const BAL_HINT = el.balHint ? el.balHint.querySelector('.bal__note').innerHTML : '';
let reachOnlyPref = false;  // "Само паралелките, за които балът стига" - по подразбиране изключено ("Не стига" се вижда)
let balTimer = 0;

const pl = (n) => (n === 1 ? 'паралелка' : 'паралелки');

/** За колко паралелки стига балът - по минимумите за дадения пол ('' - общите). */
function balCounts(gender) {
  const n = { first: 0, later: 0, out: 0, common: 0, commonOnly: 0 };
  overviewRows.forEach((r) => {
    const view = yearView(r.d[latestYi], gender);
    const { klass, lowest } = reach(view, state.bal);
    if (lowest < 0) {
      return;   // без класиране през последната година
    }
    n[klass === 0 ? 'first' : klass > 0 ? 'later' : 'out']++;
    if (view.common) {
      n.common++;       // по общия минимум - без данни за този пол
    } else if (klass < 0 && reach(yearView(r.d[latestYi], ''), state.bal).klass >= 0) {
      n.commonOnly++;   // не стига за този пол, но стига по общия минимум
    }
  });
  return n;
}

/**
 * Текст, който зависи от "Пол": трите варианта са един върху друг и се вижда само избраният, а мястото
 * е за най-дългия - таблицата отдолу не мърда, когато се смени полът.
 */
function byGenderHtml(textOf) {
  return '<span class="bal__by-gender">' + (el.balGender ? ['', 'm', 'f'] : ['']).map((g) => '<span'
    + (g === state.balGender ? '' : ' class="is-off"') + '>' + textOf(g) + '</span>').join('') + '</span>';
}

const bold = (n) => '<strong>' + n + '</strong>';

/** Резултатът за въведения бал: за колко паралелки стига и за колко не. */
function balSummary(gender, n) {
  const parts = [];
  if (n.first) {
    parts.push('за ' + bold(n.first) + ' ' + pl(n.first) + ' на 1-во класиране');
  }
  if (n.later) {
    parts.push((n.first ? 'за още ' + bold(n.later) : 'за ' + bold(n.later) + ' ' + pl(n.later)) + ' на по-късно класиране');
  }
  return 'Бал ' + bold(state.bal.toFixed(2)) + ' спрямо минималните балове ' + (gender ? 'за ' + GENDERS[gender].many + ' ' : '') + 'от ' + pageYears[latestYi] + ': '
    + (parts.length ? 'стига ' + parts.join(' и ') + (n.out ? ', за ' + bold(n.out) + ' не стига' : '') : 'не стига за нито една паралелка') + '.'
    // Скритите редове се казват направо - иначе числото "не стига" няма с какво да се сравни в таблицата.
    + (state.reachOnly && n.out ? ' Паралелките, за които не стига, са скрити - изключете "Само паралелките, за които балът стига", за да ги видите.' : '');
}

/** Чии са минималните балове и къде няма данни за избрания пол - последният ред под полетата. */
function balGenderNote(gender, n) {
  const g = GENDERS[gender];
  if (!g) {
    return 'Минималните балове са общи за момчета и момичета - '
      + (el.balGender ? 'изберете пол, за да видите баловете само за момчета или само за момичета.'
        : 'за този град няма данни по пол за ' + pageYears[latestYi] + '.');
  }
  let text = '';
  if (!n) {
    text = 'Таблицата показва минималните балове за ' + g.many + ' - балът на ' + g.last + '. Където няма данни за ' + g.many
      + ', е общият минимум - отбелязан с "общ".';
  } else {
    if (n.common) {
      text += 'За ' + bold(n.common) + ' ' + pl(n.common) + ' няма данни за ' + g.many + ' - сравнението е с общия минимум (отбелязан с "общ").';
    }
    if (n.commonOnly) {
      text += ' За ' + bold(n.commonOnly) + ' от тези, за които не стига, балът стига по общия минимум.';
    }
  }
  return text || 'За всички паралелки сравнението е с минималните балове за ' + g.many + '.';
}

/** Пояснението под полетата: резултатът (с бал), постоянният текст и накрая - редът за пола. */
function renderBalHint() {
  el.balHint.classList.remove('is-error');
  if (state.bal === null) {
    el.balHint.innerHTML = '<span class="bal__note">' + BAL_HINT + '</span>' + byGenderHtml((g) => balGenderNote(g, null));
    return;
  }
  const counts = { '': balCounts('') };
  if (el.balGender) {
    counts.m = balCounts('m');
    counts.f = balCounts('f');
  }
  el.balHint.innerHTML = '<span class="bal__summary">' + byGenderHtml((g) => balSummary(g, counts[g])) + '</span>'
    // Смисълът на подредбата - ориентир за собствена преценка, не препоръка. Казано за подредбата по
    // "Моят бал", за да е вярно и когато таблицата е подредена по друга колона.
    + '<span class="bal__note">Подредбата по "Моят бал" е ориентир, а не препоръка: най-отгоре са паралелките с минимум малко'
    + ' над и малко под вашия бал, после всички останали. Оценката и изборът къде да кандидатствате остават ваши.'
    + ' Минималният бал е балът на последния приет на съответното класиране'
    + (el.balGender ? ' (с избран пол - на последното прието момче или момиче). Данните не показват дали паралелката приема момчета и момичета поотделно - ако ги класира заедно, важи общият минимум ("Без значение")' : '') + '. Сравнението е по крайния'
    + ' резултат, а не по формулата на всяка паралелка. ' + (el.balGender ? 'Балът и полът се пазят' : 'Балът се пази') + ' само на това устройство.</span>'
    + byGenderHtml((g) => balGenderNote(g, counts[g]));
}

/** "Пол" в детайлите: отбелязва избора и откроява редовете и сериите за него. Не засяга "Топ паралелки". */
function setView(view) {
  state.view = isGender(view) ? view : '';
  if (el.gender) {
    el.gender.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  }
  if (state.school) {
    applyDetailView();
  }
}

/**
 * "Пол" до "Моят бал": само таблицата "Топ паралелки" и пояснението над нея. Не пипа детайлите и
 * графиките по-горе - настройка не променя секция, която е над нея (те имат свой избор "Пол").
 */
function setBalGender(value) {
  state.balGender = isGender(value) ? value : '';
  applyGenderToRows();
  applyBalToRows();
  renderOverviewHeader();
  renderOverview();
  if (el.balInput.getAttribute('aria-invalid') !== 'true') {
    renderBalHint();
  }
}

function setBal(value) {
  // Щом се въведе бал, таблицата се подрежда по "Моят бал" (от 1-во класиране); без бал тази
  // колона я няма - връщаме подредбата по последната година.
  if (value !== null && state.bal === null) {
    state.sortCol = 'reach';
    state.sortDir = 1;
  } else if (value === null && state.sortCol === 'reach') {
    state.sortCol = latestYi >= 0 ? 'year-' + latestYi : 'school';
    state.sortDir = -1;
  }
  state.bal = value;
  state.reachOnly = value !== null && reachOnlyPref;
  el.balOnly.disabled = value === null;
  el.balOnly.checked = state.reachOnly;
  applyBalToRows();
  renderOverviewHeader();
  renderOverview();
  renderBalHint();
  if (state.school && window.Highcharts) {
    showDetail();   // линията "Моят бал" в графиките на избраната паралелка
  }
  renderCalcResult();   // сметката казва дали нейният бал е този в таблицата
}

function persistBal() {
  const prev = readSavedBal();
  // Двата избора "Пол" се пазят отделно; в град, в който единия го няма, запазеният от друг град остава.
  const kept = (control, value, key) => (control ? value : prev && isGender(prev[key]) ? prev[key] : '');
  const v = {
    bal: el.balInput.value.trim(), bel: el.bel.value.trim(), mat: el.mat.value.trim(),
    formula: el.formula.value, grade1: el.grade1.value, grade2: el.grade2.value,
    school: calcSchool ? calcSchool.code : '', schoolCity: calcSchool ? CITY : '',
    gender: kept(el.balGender, state.balGender, 'gender'),
    detailGender: kept(el.gender, state.view, 'detailGender')
  };
  // Училище, избрано на страницата на друг град, остава запазено, докато точките са все още неговите.
  if (!calcSchool && prev && prev.school && prev.schoolCity && prev.schoolCity !== CITY && prev.bel === v.bel && prev.mat === v.mat) {
    v.school = prev.school;
    v.schoolCity = prev.schoolCity;
  }
  const empty = !v.bal && !v.bel && !v.mat && !v.gender && !v.detailGender && v.formula === FORMULAS[0].key
    && v.grade1 === DEFAULT_GRADE && v.grade2 === DEFAULT_GRADE;
  saveBal(empty ? null : v);
}

/** Полето "Моят бал": празно - без бал; невалидно - съобщение, таблицата остава с последния бал. */
function readBalInput(immediate) {
  clearTimeout(balTimer);
  el.balClear.hidden = !el.balInput.value;
  const v = parseScore(el.balInput.value, MAX_BAL, MIN_BAL);
  const invalid = Number.isNaN(v);
  // Докато се пише, "4" е началото на "412" - за число под минимума казваме чак при Enter или
  // напускане на полето; таблицата остава с последния бал.
  if (invalid && !immediate && Number.isFinite(parseScore(el.balInput.value, MAX_BAL))) {
    return;
  }
  el.balInput.setAttribute('aria-invalid', invalid ? 'true' : 'false');
  if (invalid) {
    el.balHint.textContent = 'Балът е число от ' + MIN_BAL + ' до ' + MAX_BAL + ' - например 412.5 или 412,5.';
    el.balHint.classList.add('is-error');
    return;
  }
  const apply = () => {
    setBal(v);
    persistBal();
  };
  if (immediate) {
    apply();
  } else {
    balTimer = setTimeout(apply, 250);
  }
}

function fmtPoints(v) {
  return String(Math.round(v * 100) / 100);
}

const CALC_EMPTY = 'Попълнете точките от НВО по БЕЛ и по математика.';
/** Оценките от свидетелството по подразбиране - отличен (6); посетителят може да ги смени. */
const DEFAULT_GRADE = '6';

/** Сметнатият бал ({ bal, expr }) или null, докато сметката не е пълна. */
let calcState = null;

/**
 * Редът с резултата на сметката - винаги казва дали този бал е в таблицата. Еднаква структура във
 * всички състояния (иначе панелът подскача при "Използвайте"): първи ред "Бал по тази сметка: …",
 * под него кратък текст какво е в таблицата и едно поле с височината на бутона - "✓ Използва се"
 * или бутон "Използвайте X".
 */
function renderCalcResult() {
  if (!calcState) {
    return;
  }
  const b = calcState.bal.toFixed(2);
  const used = state.bal !== null && Math.abs(state.bal - calcState.bal) < 0.005;
  const now = state.bal === null ? 'Полето "Моят бал" е празно.' : 'В таблицата: ' + state.bal.toFixed(2) + ' от "Моят бал".';
  el.calcResult.innerHTML = 'Бал по тази сметка: <strong>' + b + '</strong> = ' + calcState.expr
    + '<span class="bal__status"><span class="bal__status-text">' + esc(now) + '</span>'
    + (used
      ? '<span class="bal__status-used">' + icon('check') + 'Използва се</span>'
      : '<button type="button" class="btn btn--sm bal__use" data-action="bal-use">Използвайте ' + b + '</button>')
    + '</span>';
}

/** × до "Моят бал": отначало - без бал и без сметка (училище, точки; формулата и оценките - по подразбиране). */
function clearBalAll() {
  el.balInput.value = '';
  el.bel.value = '';
  el.mat.value = '';
  el.bel.setAttribute('aria-invalid', 'false');
  el.mat.setAttribute('aria-invalid', 'false');
  el.formula.value = FORMULAS[0].key;
  el.grade1.value = DEFAULT_GRADE;
  el.grade2.value = DEFAULT_GRADE;
  setCalcSchool(null);
  calcState = null;
  el.calcResult.classList.remove('is-error');
  el.calcResult.textContent = CALC_EMPTY;
  readBalInput(true);   // таблицата - без бал; запазеното се изтрива
}

/** "Изчислете бала": от точките от НВО, избраната формула и двете оценки попълва "Моят бал"
 * (fill = false - само сметката). */
function readCalc(fill) {
  const bel = parseScore(el.bel.value, MAX_NVO);
  const mat = parseScore(el.mat.value, MAX_NVO);
  el.bel.setAttribute('aria-invalid', Number.isNaN(bel) ? 'true' : 'false');
  el.mat.setAttribute('aria-invalid', Number.isNaN(mat) ? 'true' : 'false');
  if (Number.isNaN(bel) || Number.isNaN(mat)) {
    calcState = null;
    el.calcResult.textContent = 'Точките от НВО са от 0 до ' + MAX_NVO + '.';
    el.calcResult.classList.add('is-error');
    persistBal();
    return;
  }
  el.calcResult.classList.remove('is-error');
  const grade1 = Number(el.grade1.value) || 0;
  const grade2 = Number(el.grade2.value) || 0;
  const bal = balFromParts({ bel, mat, formula: el.formula.value, grade1, grade2 });
  if (bal === null) {
    calcState = null;
    el.calcResult.textContent = CALC_EMPTY;
    persistBal();
    return;
  }
  const f = FORMULAS.find((x) => x.key === el.formula.value);
  const pts = (g) => GRADE_POINTS.find((x) => x.grade === g).points;
  calcState = { bal, expr: f.bel + ' × ' + fmtPoints(bel) + ' + ' + f.mat + ' × ' + fmtPoints(mat) + ' + ' + pts(grade1) + ' + ' + pts(grade2) };
  renderCalcResult();
  if (fill) {
    el.balInput.value = fmtPoints(bal);
    readBalInput(true);
  }
}

/* ---------- "Средни резултати на училище" в "Изчислете бала" ---------- */
// Търсачка с училищата от града, които имат резултати от НВО 7 клас и по двата предмета за
// последната година; изборът попълва НВО БЕЛ и МАТ със средните им точки. Данните са публичният
// api/v1/7/{град}/data.json - зарежда се при първото отваряне на "Изчислете бала". Полето го има
// само в градовете със страница за НВО 7 клас (шаблонът, hasNvo).
const CITY = document.body.dataset.city;
let calcSchools = null;       // [{ code, name, full, bel, mat, belN, matN, hay }]
let calcSchoolYear = null;
let calcSchool = null;        // избраното училище - докато НВО БЕЛ и МАТ са неговите средни
let calcSchoolsLoading = null;
const CALC_SCHOOL_HINT = el.calcSchoolNote ? el.calcSchoolNote.textContent : '';

function loadCalcSchools() {
  if (!el.calcSchool) {
    return Promise.resolve(null);
  }
  if (!calcSchoolsLoading) {
    calcSchoolsLoading = fetch('../../../api/v1/7/' + encodeURIComponent(CITY) + '/data.json')
      .then((r) => {
        if (!r.ok) {
          throw new Error('HTTP ' + r.status);
        }
        return r.json();
      })
      .then((d) => {
        const yi = (d.yearsRange || []).length - 1;
        calcSchoolYear = d.yearsRange[yi];
        const city = d.cities && d.cities[CITY];
        const list = [];
        Object.keys(city ? city.schools : {}).forEach((code) => {
          const x = city.schools[code];
          const bel = x.belScore ? x.belScore[yi] : null;
          const mat = x.matScore ? x.matScore[yi] : null;
          if (bel === null || bel === undefined || mat === null || mat === undefined) {
            return;
          }
          list.push({ code, name: x.shortName, full: x.fullName, bel, mat,
            belN: x.belStudents ? x.belStudents[yi] : null, matN: x.matStudents ? x.matStudents[yi] : null,
            hay: searchKey(x.shortName + ' ' + x.fullName + ' ' + code + ' ' + expandAbbreviations(x.shortName + ' ' + x.fullName)) });
        });
        calcSchools = list.sort(bySchoolName);
        if (document.activeElement === el.calcSchool) {
          el.calcSchool.dispatchEvent(new Event('input'));   // списъкът - веднага щом дойдат данните
        }
        return calcSchools;
      })
      .catch(() => {
        calcSchoolsLoading = null;   // следващото отваряне опитва отново
        el.calcSchoolNote.textContent = 'Средните резултати на училищата не можаха да се заредят. Опитайте отново.';
        return null;
      });
  }
  return calcSchoolsLoading;
}

const pupils = (n) => n + (n === 1 ? ' ученик' : ' ученици');

/** Избира училище (или null - без училище) и показва под полето откъде са числата. */
function setCalcSchool(x) {
  calcSchool = x;
  if (!el.calcSchool) {
    return;
  }
  el.calcSchool.value = x ? x.name : '';
  if (!x) {
    el.calcSchoolNote.textContent = CALC_SCHOOL_HINT;
    return;
  }
  const n = x.belN === x.matN ? (x.belN ? ' (' + pupils(x.belN) + ')' : '')
    : ' (БЕЛ - ' + pupils(x.belN || 0) + ', МАТ - ' + pupils(x.matN || 0) + ')';
  el.calcSchoolNote.textContent = 'Средни резултати от НВО 7 клас на ' + x.full + ' за ' + calcSchoolYear + n
    + ': БЕЛ ' + x.bel.toFixed(2) + ', МАТ ' + x.mat.toFixed(2)
    + '. Това е средното на училището, а не резултат на конкретен ученик.';
}

function setupCalcSchool() {
  if (!el.calcSchool) {
    return;
  }
  createCombobox({
    input: el.calcSchool,
    host: el.calcSchool.closest('.combo'),
    minChars: 0,
    hint: '',
    emptyText: () => (calcSchools ? 'Няма такова училище' : 'Зареждане…'),
    search(q) {
      if (!calcSchools) {
        return [{ label: '', items: [] }];
      }
      const terms = searchKey(q).split(' ').filter(Boolean);
      const items = calcSchools.filter((x) => terms.every((t) => x.hay.includes(t)))
        .map((x) => ({ id: x.code, title: x.name, meta: x.full !== x.name ? x.full : '', checked: !!calcSchool && x.code === calcSchool.code }));
      return [{ label: '', items }];
    },
    onSelect(item) {
      const x = calcSchools.find((y) => y.code === item.id);
      el.bel.value = fmtPoints(x.bel);
      el.mat.value = fmtPoints(x.mat);
      setCalcSchool(x);
      readCalc(true);   // балът по избраната формула и оценки
      el.calcSchool.blur();
      // Комбобоксът изчиства полето след избора - името на училището се връща веднага след това.
      setTimeout(() => {
        el.calcSchool.value = calcSchool ? calcSchool.name : '';
      }, 0);
    }
  });
  // При фокус - целият списък (както при избора на училище по-горе); след това - името на избраното.
  el.calcSchool.addEventListener('focus', () => {
    loadCalcSchools();
    el.calcSchool.value = '';
    el.calcSchool.dispatchEvent(new Event('input'));
  });
  el.calcSchool.addEventListener('blur', () => {
    setTimeout(() => {
      el.calcSchool.value = calcSchool ? calcSchool.name : '';
    }, 150);
  });
}

function setupBal() {
  setupCalcSchool();
  el.formula.innerHTML = FORMULAS.map((f) => '<option value="' + f.key + '">' + esc(f.label) + '</option>').join('');
  // Кратко ("6 (50 т.)"), за да се събира в две колони и на 320 px; името на оценката е за екранните четци.
  // Без празен избор: по подразбиране и двете са 6 - посетителят ги сменя, ако е нужно.
  const gradeOptions = GRADE_POINTS.map((g) => '<option value="' + g.grade + '" aria-label="' + esc(g.name) + ' ' + g.grade + ', ' + g.points + ' точки">'
      + g.grade + ' (' + g.points + ' т.)</option>').join('');
  el.grade1.innerHTML = gradeOptions;
  el.grade2.innerHTML = gradeOptions;
  el.grade1.value = DEFAULT_GRADE;
  el.grade2.value = DEFAULT_GRADE;

  const saved = readSavedBal();
  if (saved) {
    const str = (v) => (typeof v === 'string' ? v : '');
    el.balInput.value = str(saved.bal);
    if (el.balGender && isGender(saved.gender)) {
      el.balGender.value = saved.gender;
      setBalGender(saved.gender);
    }
    if (el.gender && isGender(saved.detailGender)) {
      setView(saved.detailGender);
    }
    el.bel.value = str(saved.bel);
    el.mat.value = str(saved.mat);
    if (FORMULAS.some((f) => f.key === saved.formula)) {
      el.formula.value = saved.formula;
    }
    [[el.grade1, saved.grade1], [el.grade2, saved.grade2]].forEach(([sel, v]) => {
      if (GRADE_POINTS.some((g) => String(g.grade) === v)) {
        sel.value = v;
      }
    });
    if (el.bel.value || el.mat.value) {
      readCalc(false);   // само сметката - балът е запазеният (може да е въведен на ръка)
    }
    // Запазеното училище - само на страницата на същия град и докато точките са все още неговите.
    if (saved.school && saved.schoolCity === CITY && el.calcSchool) {
      loadCalcSchools().then((list) => {
        const s = list && list.find((x) => x.code === saved.school);
        if (s && el.bel.value === fmtPoints(s.bel) && el.mat.value === fmtPoints(s.mat)) {
          setCalcSchool(s);
        }
      });
    }
    readBalInput(true);
  } else {
    renderBalHint();   // мястото за вариантите по пол - още преди първата смяна
  }
  if (!el.calcResult.textContent) {
    el.calcResult.textContent = CALC_EMPTY;
  }

  el.balInput.addEventListener('input', () => readBalInput(false));
  el.balInput.addEventListener('change', () => readBalInput(true));
  el.balInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      readBalInput(true);
    }
  });
  el.balClear.addEventListener('click', () => {
    clearBalAll();
    el.balInput.focus();
  });
  el.calcResult.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="bal-use"]') && calcState) {
      el.balInput.value = fmtPoints(calcState.bal);
      readBalInput(true);
    }
  });
  if (el.balGender) {
    el.balGender.addEventListener('change', () => {
      setBalGender(el.balGender.value);
      persistBal();
    });
  }
  el.balOnly.addEventListener('change', () => {
    reachOnlyPref = el.balOnly.checked;
    state.reachOnly = state.bal !== null && reachOnlyPref;
    renderOverview();
    if (state.bal !== null) {
      renderBalHint();
    }
  });
  el.calcToggle.addEventListener('click', () => {
    const open = el.calc.hidden;
    el.calc.hidden = !open;
    el.calcToggle.setAttribute('aria-expanded', String(open));
    // С мишка/клавиатура - направо в първото поле; на телефон не: клавиатурата би изскочила
    // и страницата би подскочила само от отварянето на панела.
    if (open && window.matchMedia('(pointer: fine)').matches) {
      el.bel.focus();
    }
    if (open) {
      loadCalcSchools();
    }
  });
  [el.bel, el.mat].forEach((inp) => inp.addEventListener('input', () => {
    // Ръчно сменени точки вече не са средните на училището.
    if (calcSchool && (el.bel.value !== fmtPoints(calcSchool.bel) || el.mat.value !== fmtPoints(calcSchool.mat))) {
      setCalcSchool(null);
    }
    readCalc(true);
  }));
  [el.formula, el.grade1, el.grade2].forEach((sel) => sel.addEventListener('change', () => readCalc(true)));
}

/* ---------------- Старт ---------------- */

/** Подредба на училища по кратко име: първо номерираните ("1 СУ", "2 ОУ"…) по номер, после по азбучен ред. */
function bySchoolName(a, b) {
  const an = /^\d/.test(a.name);
  const bn = /^\d/.test(b.name);
  if (an && bn) {
    return Number.parseInt(a.name, 10) - Number.parseInt(b.name, 10);
  }
  if (an) {
    return -1;
  }
  if (bn) {
    return 1;
  }
  return a.name.localeCompare(b.name, 'bg');
}

function setupSchoolCombobox() {
  const list = Object.keys(schools).map((code) => ({ code, name: schools[code].n, full: schools[code].f }))
    .sort(bySchoolName)
    .map((s) => Object.assign(s, { hay: searchKey(s.name + ' ' + s.full + ' ' + s.code + ' ' + expandAbbreviations(s.name + ' ' + s.full)) }));
  createCombobox({
    input: el.schoolInput,
    host: el.schoolInput.closest('.combo'),
    minChars: 0,
    hint: '',
    emptyText: 'Няма такова училище',
    search(q) {
      const terms = searchKey(q).split(' ').filter(Boolean);
      const items = list.filter((s) => terms.every((t) => s.hay.includes(t)))
        .map((s) => ({ id: s.code, title: s.name, meta: s.full !== s.name ? s.full : '', checked: s.code === state.school }));
      return [{ label: '', items }];
    },
    onSelect(item) {
      selectSchool(item.id, '', false);
      writeUrl();
      el.schoolInput.blur();
    }
  });
  // При фокус показваме целия списък (както падащото меню преди).
  el.schoolInput.addEventListener('focus', () => {
    el.schoolInput.value = '';
    el.schoolInput.dispatchEvent(new Event('input'));
  });
  el.schoolInput.addEventListener('blur', () => {
    setTimeout(() => {
      el.schoolInput.value = state.school ? schools[state.school].n : '';
    }, 150);
  });
}

function init() {
  // Баловете на град → този град се показва и на страниците 4/7/10/12.
  rememberCity(document.body.dataset.city);
  if (!years.length) {
    // js/ruo-{град}.js не се е заредил (мрежа, блокиране) - казваме го, вместо празна страница.
    const head = document.querySelector('#main .page-head');
    const html = '<div class="banner" role="alert">' + icon('info')
      + '<span>Данните за баловете не можаха да се заредят. Опитайте да презаредите страницата.</span></div>';
    if (head) {
      head.insertAdjacentHTML('afterend', html);
    }
    return;
  }
  overviewRows = buildOverviewRows();
  applyGenderToRows();
  setupList();
  renderOverviewHeader();
  renderOverview();
  setupSchoolCombobox();
  setupBal();

  el.thead.addEventListener('click', (e) => {
    const b = e.target.closest('[data-col]');
    if (!b) {
      return;
    }
    const col = b.dataset.col;
    // "Моят бал" започва от 1-во класиране (възходящо), останалите колони - низходящо.
    state.sortDir = state.sortCol === col ? -state.sortDir : (col === 'reach' ? 1 : -1);
    state.sortCol = col;
    renderOverviewHeader();
    renderOverview();
  });
  el.search.addEventListener('input', () => {
    state.filter = el.search.value;
    renderOverview();
  });
  // Завъртане на телефона или смяна на ширината - другият изглед, със същото подреждане и търсене.
  OVERVIEW_COMPACT.addEventListener('change', () => {
    renderOverviewHeader();
    renderOverview();
  });
  const openRow = (tr) => {
    selectSchool(tr.dataset.code, tr.dataset.pcode, true);
    writeUrl();
  };
  el.tbody.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="bal-all"]')) {
      reachOnlyPref = false;
      state.reachOnly = false;
      el.balOnly.checked = false;
      renderOverview();
      renderBalHint();
      return;
    }
    if (handleListAction(e.target)) {
      return;
    }
    if (e.target.closest('.star-toggle')) {
      toggleListed(e.target.closest('tr[data-key]'));
      return;
    }
    const tr = e.target.closest('tr[data-code]');
    if (tr) {
      openRow(tr);
    }
  });
  el.tbody.addEventListener('keydown', (e) => {
    if (e.target.closest('button')) {
      return;   // Enter и интервал върху звездичката или бутон в съобщение са за него, не за реда
    }
    const tr = e.target.closest('tr[data-code]');
    if (tr && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openRow(tr);
    }
  });
  el.profile.addEventListener('change', () => {
    state.profile = el.profile.value;
    showDetail();
    writeUrl();
  });
  if (el.gender) {
    el.gender.addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]');
      if (b && b.dataset.view !== state.view) {
        setView(b.dataset.view);
        persistBal();
      }
    });
  }

  readUrl();
  whenHighcharts().then(() => {
    if (state.school) {
      showDetail();
    }
  }).catch((err) => console.error(err));
  onThemeChange(() => {
    if (state.school) {
      showDetail();
    }
  });
}

init();

// Менюто "Изтеглете ▾" (CSV, PDF; JSON е линк) - модулът се зарежда при първото изтегляне.
document.addEventListener('click', (e) => {
  const item = e.target.closest('[data-action^="balove-"]');
  if (item) {
    import('../core/balove-export.js').then((m) => m.runBaloveExport(item, document.body.dataset.city));
  }
});
