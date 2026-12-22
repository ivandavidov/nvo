// Обща визия за всички Highcharts графики: цветовете идват от CSS токените,
// така че светлата и тъмната тема се сменят без отделни настройки.

import { isNoExamYear, noExamSource } from '../core/config.js';

export function token(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name);
  return v && v.trim() ? v.trim() : fallback;
}

export const PALETTE_SIZE = 10;

/** Цветът на серия по пореден номер в палитрата (1..10). */
export function seriesColor(slot) {
  return token('--chart-' + (((slot - 1) % PALETTE_SIZE) + 1), '#2f54e0');
}

export function whenHighcharts() {
  if (window.Highcharts) {
    return Promise.resolve(window.Highcharts);
  }
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (window.Highcharts) {
        clearInterval(timer);
        resolve(window.Highcharts);
      } else if (Date.now() - started > 15000) {
        clearInterval(timer);
        reject(new Error('Highcharts did not load'));
      }
    }, 30);
  });
}

let configured = false;

function configureOnce(H) {
  if (configured) {
    return;
  }
  configured = true;
  H.setOptions({
    accessibility: { enabled: false },
    lang: {
      decimalPoint: '.',
      thousandsSep: ' ',
      loading: 'Зареждане…',
      noData: 'Няма данни'
    }
  });
}

/**
 * Лист от тетрадка под линиите: 'lines' - широки редове (БЕЛ), 'squares' - квадратчета (МАТ).
 * Редовете делят на равно разстоянието между стойностите на оста, а отвесните линии - между
 * годините, така че всяка стойност и всяка година са точно на линия.
 */
function drawPaper(chart, paper) {
  if (chart.nvPaper) {
    chart.nvPaper.destroy();
    chart.nvPaper = null;
  }
  const { plotLeft: x0, plotTop: y0, plotWidth: w, plotHeight: h } = chart;
  const ticks = (chart.yAxis[0].tickPositions || []).map((v) => chart.yAxis[0].toPixels(v)).sort((a, b) => a - b);
  if (ticks.length < 2 || w <= 0 || h <= 0) {
    return;
  }
  const years = chart.xAxis[0].categories || [];
  const yearStep = years.length > 1 ? chart.xAxis[0].toPixels(1) - chart.xAxis[0].toPixels(0) : w;
  const cell = paper === 'squares' ? 20 : 30;
  const tickStep = ticks[1] - ticks[0];
  // На 1, 2, 4, 5 или 10 части - редовете да са на кръгли стойности (не на 3,33 точки).
  const row = tickStep / [1, 2, 4, 5, 10].reduce((a, n) => (Math.abs(tickStep / n - cell) < Math.abs(tickStep / a - cell) ? n : a));
  const path = [];
  const crisp = (v) => Math.round(v) + 0.5;
  for (let y = ticks[0]; y <= y0 + h + 0.5; y += row) {
    path.push(['M', x0, crisp(y)], ['L', x0 + w, crisp(y)]);
  }
  if (paper === 'squares') {
    const col = yearStep / Math.max(1, Math.round(yearStep / row));
    const first = chart.xAxis[0].toPixels(0);
    for (let x = first - Math.floor((first - x0) / col) * col; x <= x0 + w + 0.5; x += col) {
      path.push(['M', crisp(x), y0], ['L', crisp(x), y0 + h]);
    }
  }
  chart.nvPaper = chart.renderer.path(path)
    .attr({ stroke: token('--chart-grid', '#cfd9ec'), 'stroke-width': 1, zIndex: 0 })
    .add();
}

/** Базовите опции (без серии) за линейна графика по години; paper - вж. drawPaper. */
export function lineOptions({ height = 380, min, max, categories = [], paper } = {}) {
  const text = token('--text', '#0d1424');
  const muted = token('--chart-axis', '#5f6b82');
  const grid = token('--chart-grid', '#e8ecf2');
  const surface = token('--surface', '#ffffff');
  const border = token('--border', '#e1e6ee');
  const font = token('--font-sans', 'Inter, system-ui, sans-serif');
  return {
    chart: {
      type: 'line',
      height,
      backgroundColor: 'transparent',
      animation: false,
      spacing: [8, 4, 4, 0],
      style: { fontFamily: font },
      events: paper ? { render() { drawPaper(this, paper); } } : {}
    },
    title: { text: null },
    credits: { enabled: false },
    exporting: { enabled: false },
    legend: { enabled: false },
    xAxis: {
      categories,
      lineColor: border,
      tickColor: border,
      tickLength: 0,
      labels: { style: { color: muted, fontSize: '12px' } },
      crosshair: { color: grid, width: 1 }
    },
    yAxis: {
      title: { text: null },
      floor: min,
      ceiling: max,
      gridLineColor: grid,
      gridLineWidth: paper ? 0 : 1,
      tickPixelInterval: 71.5, // под 72: полето е с 1px по-ниско от преди и иначе стъпката прескача от 5 на 10 точки
      labels: { style: { color: muted, fontSize: '12px' } }
    },
    tooltip: {
      shared: true,
      useHTML: true,
      animation: false,
      backgroundColor: surface,
      borderColor: border,
      borderRadius: 3,
      shadow: { color: 'rgba(20,24,58,0.12)', offsetX: 0, offsetY: 6, opacity: 1, width: 18 },
      padding: 10,
      style: { color: text, fontSize: '13px' }
    },
    plotOptions: {
      series: {
        animation: false,
        lineWidth: 2.75,
        connectNulls: false,
        marker: { enabled: true, radius: 3.5, symbol: 'circle', lineWidth: 0 },
        states: { hover: { lineWidthPlus: 1 }, inactive: { opacity: 0.25 } }
      }
    }
  };
}

/**
 * Години без изпит (isNoExamYear) в графика по години: стойността там е копие на съседна година,
 * затова точката не се рисува, съседните години се свързват с пунктир, а над годината има сива
 * ивица "Няма изпит". При колоните само се маха колоната. Данните и средните не се променят.
 * Връща options (променени на място).
 */
export function markNoExamYears(options, grade) {
  if (!options.xAxis || !options.xAxis.categories) {
    return options;
  }
  // Промени по години ("2019→2020"): промяната към година без изпит се маха, а промяната от нея
  // всъщност е спрямо годината, която тя повтаря ("2020→2021" е "2019→2021").
  const categories = options.xAxis.categories.map((c) => {
    const pair = /^(\d{4})→(\d{4})$/.exec(String(c));
    const source = pair && noExamSource(grade, pair[1]);
    return source ? source + '→' + pair[2] : c;
  });
  options.xAxis.categories = categories;
  const runs = [];
  categories.forEach((c, k) => {
    const pair = /^(\d{4})→(\d{4})$/.exec(String(c));
    if (!isNoExamYear(grade, pair ? pair[2] : c)) {
      return;
    }
    const last = runs[runs.length - 1];
    if (last && last.to === k - 1) {
      last.to = k;
    } else {
      runs.push({ from: k, to: k });
    }
  });
  if (!runs.length) {
    return options;
  }
  const inRun = (k) => runs.some((r) => k >= r.from && k <= r.to);
  const value = (v) => (v != null && typeof v === 'object' ? v.y : v);
  const chartType = (options.chart && options.chart.type) || 'line';
  // Пунктирът е отделна серия - цветът ѝ трябва да е известен предварително, затова сериите без цвят
  // получават същия цвят от палитрата, какъвто Highcharts би им дал.
  const palette = options.colors || window.Highcharts.getOptions().colors;
  let paletteIdx = 0;
  const series = [];
  (options.series || []).forEach((s, i) => {
    const own = Object.assign({}, s, { data: (s.data || []).map((v, k) => (inRun(k) ? null : v)) });
    if (own.color == null) {
      own.color = palette[paletteIdx++ % palette.length];
    }
    if (own.id == null) {
      own.id = 'no-exam-' + i;
    }
    series.push(own);
    const type = s.type || chartType;
    if (type !== 'line' && type !== 'spline') {
      return;
    }
    runs.forEach((r) => {
      const a = value(own.data[r.from - 1]);
      const b = value(own.data[r.to + 1]);
      if (!a || !b) {
        return;
      }
      const link = {
        type,
        data: [[r.from - 1, a], [r.to + 1, b]],
        linkedTo: own.id,
        color: own.color,
        dashStyle: 'ShortDot',
        marker: { enabled: false },
        enableMouseTracking: false,
        showInLegend: false
      };
      // Само зададените - undefined би покрил стойностите от plotOptions.
      ['yAxis', 'lineWidth', 'visible'].forEach((key) => {
        if (s[key] !== undefined) {
          link[key] = s[key];
        }
      });
      series.push(link);
    });
  });
  options.series = series;
  const bands = runs.map((r) => ({
    from: r.from - 0.5,
    to: r.to + 0.5,
    color: token('--surface-2', 'rgba(127,127,127,0.08)'),
    // HTML надпис (стил .chart-no-exam в site.css) - стои над линиите и ги покрива.
    label: {
      text: '<span class="chart-no-exam">Няма изпит</span>',
      useHTML: true,
      align: 'center',
      verticalAlign: 'middle',
      textAlign: 'center'
    }
  }));
  options.xAxis.plotBands = (options.xAxis.plotBands || []).concat(bands);
  return options;
}

export function createChart(container, options) {
  const H = window.Highcharts;
  configureOnce(H);
  const chart = H.chart(container, options);
  labelChart(chart);
  return chart;
}

/** Име за екранните четци на SVG-то на графиката - по заглавието на картата/секцията. */
export function labelChart(chart) {
  const box = chart.renderTo;
  const scope = box.closest('figure, .chart-card, .stat-section, .card, section');
  const heading = scope && scope.querySelector('figcaption, .chart-title, .chart-frame__title, h2, h3');
  const title = (heading && heading.textContent.trim()) || (chart.options.title && chart.options.title.text) || '';
  const svg = box.querySelector('svg');
  if (svg) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Графика' + (title ? ': ' + title : ''));
  }
}

/** Извиква fn при смяна на темата (за прерисуване на графиките). */
export function onThemeChange(fn) {
  document.addEventListener('nvo:themechange', fn);
}
