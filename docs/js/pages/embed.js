// Вградими графики (/{клас}/embed.html) - за iframe на други сайтове.
// Параметри: s=кодове (стабилни) или i{клас}=индекси, avg=градове (средният резултат за града),
// chart=b|m, theme=dark|light (обработва се от theme.js), year=година. Височината се съобщава на родителя
// с postMessage({ type: 'nvo-embed-resize', height }).
import { fetchGradeData, buildModel, chartSeries, findSchoolIndexByCode, defaultSelection, defaultAverages, renderableCities } from '../core/model.js';
import { whenHighcharts, lineOptions, createChart, seriesColor, onThemeChange, markNoExamYears } from '../ui/chart-theme.js';

const grade = Number(document.body.dataset.grade);
const params = new URL(window.location.href).searchParams;
const only = params.get('chart') === 'b' || params.get('chart') === 'm' ? params.get('chart') : null;
const charts = { b: null, m: null };
let model = null;
let selection = [];
let cities = [];      // градовете със среден резултат в графиката (avg=)

function readSelection() {
  const out = [];
  const add = (i) => {
    if (Number.isInteger(i) && i >= 0 && model.s[i] && !out.includes(i)) {
      out.push(i);
    }
  };
  const codes = params.get('s');
  if (codes) {
    codes.split(',').forEach((c) => add(findSchoolIndexByCode(model, c.trim())));
  }
  const ids = params.get(model.cfg.cookieName);
  if (!out.length && ids) {
    ids.split(',').filter((x) => x !== '').forEach((x) => add(Number(x)));
  }
  return out;
}

function readCities(all) {
  const bySlug = new Map(all.map((c) => [c.slug, c]));
  const out = [];
  (params.get('avg') || '').split(',').forEach((slug) => {
    const c = bySlug.get(slug.trim());
    if (c && !out.includes(c)) {
      out.push(c);
    }
  });
  return out;
}

function chartHeight() {
  // Графиките запълват точно височината на iframe-а: мерим всичко останало (заглавия, отстъпи,
  // футър) като разликата между цялото съдържание и сегашните графики. Така докладваната височина
  // (nvo-embed-resize) е равна на тази на iframe-а и сайт, който го оразмерява автоматично,
  // не влиза в безкраен цикъл на растеж.
  const boxes = [...document.querySelectorAll('.embed__frame:not([hidden]) .chart')];
  const chartsNow = boxes.reduce((sum, c) => sum + c.offsetHeight, 0);
  const overhead = document.body.scrollHeight - chartsNow;
  const available = window.innerHeight - overhead;
  return only ? Math.max(available, 250) : Math.max(Math.floor(available / 2), 200);
}

function postHeight() {
  const height = document.body.scrollHeight;
  if (height > 0 && window.parent !== window) {
    window.parent.postMessage({ type: 'nvo-embed-resize', height }, '*');
  }
}

function render() {
  ['b', 'm'].forEach((subj) => {
    if (only && only !== subj) {
      return;
    }
    const { categories, series } = chartSeries(model, selection, subj, cities);
    const options = lineOptions({ height: chartHeight(), min: model.cfg.chartFloor, max: model.cfg.chartCeiling, categories, paper: subj === 'm' ? 'squares' : 'lines' });
    options.legend = {
      enabled: true,
      align: 'left',
      itemStyle: { color: getComputedStyle(document.documentElement).getPropertyValue('--text').trim(), fontWeight: '500', fontSize: '12px' }
    };
    options.tooltip.shared = false;
    options.tooltip.useHTML = false;
    options.tooltip.formatter = function() {
      const idx = this.series.userOptions.schoolIndex;
      const yIdx = Number.parseInt(this.x, 10) - model.firstYear;
      const counts = idx === undefined ? this.series.userOptions.students : (subj === 'b' ? model.s[idx].bu : model.s[idx].mu);
      const students = counts && yIdx >= 0 ? counts[yIdx] : null;
      return '<b>' + this.series.name + '</b><br/>Година: <b>' + this.x + '</b><br/>Резултат: <b>'
        + window.Highcharts.numberFormat(this.y, 2, '.', '') + '</b>' + (students ? '<br/>Ученици: <b>' + students + '</b>' : '');
    };
    // Цветовете - по реда в адреса: първо училищата, после градовете; средното за град е с пунктир.
    options.series = series.map((x) => (x.city
      ? { name: x.name, data: x.data, color: seriesColor(selection.length + cities.indexOf(x.city) + 1), dashStyle: 'Dash', students: x.students }
      : { name: x.name, data: x.data, color: seriesColor(selection.indexOf(x.index) + 1), schoolIndex: x.index }));
    markNoExamYears(options, model.grade);
    if (charts[subj]) {
      charts[subj].destroy();
    }
    charts[subj] = createChart(document.getElementById('chart-' + subj), options);
  });
  postHeight();
}

async function init() {
  if (only) {
    document.querySelector('.embed__frame[data-subject="' + (only === 'b' ? 'm' : 'b') + '"]').hidden = true;
  }
  const raw = await fetchGradeData(grade, new URL('../../data/grade-' + grade + '.json', import.meta.url).toString());
  model = buildModel(grade, raw, { year: params.get('year') });
  const all = renderableCities(model);
  cities = readCities(all);
  selection = readSelection();
  if (!selection.length && !cities.length) {
    // Без (валиден) избор - графиката по подразбиране от config.js, както на страницата по клас.
    selection = defaultSelection(model);
    cities = defaultAverages(model, all).map((slug) => all.find((c) => c.slug === slug));
  }
  await whenHighcharts();
  render();
  let timer = null;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      ['b', 'm'].forEach((subj) => {
        if (charts[subj]) {
          charts[subj].setSize(null, chartHeight(), false);
        }
      });
      postHeight();
    }, 150);
  });
  onThemeChange(render);
}

init().catch((err) => {
  console.error(err);
  const box = document.getElementById('charts');
  if (box) {
    box.innerHTML = '<p class="embed__error">Данните не можаха да се заредят. Опитайте да презаредите страницата.</p>';
  }
  postHeight();
});
