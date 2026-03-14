const AI_BASE = 'http://localhost:5000/ai';
const ROUTES_BASE = 'http://localhost:5000/routes';

Chart.defaults.font.family = "'DM Mono', monospace";
Chart.defaults.color       = '#8A8A86';
Chart.defaults.borderColor = '#E0DDD7';

let mainChartInstance  = null;
let currentData        = null;

document.addEventListener('DOMContentLoaded', () => {
  const params   = new URLSearchParams(window.location.search);
  const urlQuery = params.get('query');
  if (urlQuery) {
    setAIInsight(`Running: "<strong>${urlQuery}</strong>"…`);
    askAI(urlQuery);
  } else {
    loadChartData();
  }
});

function loadChartData() {
  const sectorEl = document.getElementById('sectorFilter');
  const yearEl   = document.getElementById('yearFilter');
  const stateEl  = document.getElementById('stateFilter');

  const sector = sectorEl?.options[sectorEl.selectedIndex]?.text || '';
  const year   = yearEl?.value || '2024';
  const state  = stateEl?.options[stateEl.selectedIndex]?.text  || '';

  let query = '';
  if (state && state !== 'All states' && sector && sector !== 'All sectors') {
    query = `${sector} spending in ${state} ${year}`;
  } else if (state && state !== 'All states') {
    query = `budget for ${state} ${year}`;
  } else if (sector && sector !== 'All sectors') {
    query = `${sector} spending across all states ${year}`;
  } else {
    query = `all budget estimates ${year}`;
  }

  askAI(query);
}

async function askAI(query) {
  showLoading(true);
  try {
    const res = await fetch(`${AI_BASE}/ask-ai`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ query }),
    });

    if (!res.ok) throw new Error(`Server ${res.status}`);

    const result = await res.json();
    currentData  = result;
    renderFromAgentResult(result);

  } catch (err) {
    console.error('ask-ai failed:', err);
    showError(`Cannot reach backend. Is your server running? (node server.js in backend folder)`);
  } finally {
    showLoading(false);
  }
}

function processNLQuery(query) { return askAI(query); }

function renderFromAgentResult(result) {
  const { comparison, insight, sector, year } = result;

  const sectorLabel = sector ? cleanSectorLabel(sector) : 'Budget';
  setEl('chartTitle',    sectorLabel);
  setEl('chartSubtitle', `${sectorLabel} — ${year || 'All years'}`);
  setEl('yearBadge',     year || '—');
  setEl('unitBadge',     'INR · ×100,000');

  setAIInsight(insight || 'Data loaded.');

  if (!comparison || Object.keys(comparison).length === 0) {
    showError('No data matched your query. Try different keywords or filters.');
    return;
  }

  const labels  = Object.keys(comparison);
  const values  = Object.values(comparison).map(v => Number(v) || 0);

  const palette = ['#E8A020','#00B4B4','#E85A20','#7B61FF','#22863A',
                   '#E8204A','#0084FF','#FF6B35','#9B59B6','#1ABC9C'];
  const bgColors = labels.map((_, i) => palette[i % palette.length]);

  updateChartLegend(labels.map((label, i) => ({ label, backgroundColor: bgColors[i] })));

  renderMainChart({
    labels,
    datasets: [{
      label:           sectorLabel,
      data:            values,
      backgroundColor: bgColors,
      borderColor:     bgColors,
      borderRadius:    4,
      borderSkipped:   false,
    }],
  });
}

function renderMainChart(chartData) {
  const ctx = document.getElementById('mainChart');
  if (!ctx) return;
  if (mainChartInstance) { mainChartInstance.destroy(); mainChartInstance = null; }

  mainChartInstance = new Chart(ctx, {
    type: 'bar',
    data: chartData,
    options: {
      indexAxis:           'y',
      responsive:          true,
      maintainAspectRatio: false,
      hover:               { mode: null },
      animation: {
        duration: 800,
        easing:   'easeOutQuart',
        delay:    (ctx) => ctx.dataIndex * 80,
      },
      animations: {
        x: { duration: 0 },
        y: { duration: 0 },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1A1A18',
          titleColor:      '#F5F2ED',
          bodyColor:       '#9A9A96',
          padding:         12,
          cornerRadius:    8,
          titleFont: { family: "'Inter', sans-serif", weight: '600', size: 13 },
          bodyFont:  { family: "'DM Mono', monospace", size: 12 },
          callbacks: { label: (ctx) => ` ₹${formatNumber(ctx.parsed.x)} (×1,00,000)` },
        },
      },
      scales: {
        x: {
          grid:   { color: 'rgba(224,221,215,0.6)' },
          border: { display: false },
          ticks:  { callback: (v) => formatNumber(v), maxTicksLimit: 6, font: { size: 11 } },
        },
        y: {
          grid:   { display: false },
          border: { display: false },
          ticks:  { font: { size: 12, weight: '500' }, color: '#4A4A48' },
        },
      },
    },
  });
}

async function fetchAIInsight() {
  if (!currentData) return;
  const insightEl = document.getElementById('aiInsightText');
  insightEl.innerHTML = '<span style="opacity:0.6;">Re-running analysis…</span>';
  try {
    const res    = await fetch(`${AI_BASE}/ask-ai`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ query: currentData.query || 'all budget estimates' }),
    });
    const result = await res.json();
    setAIInsight(result.insight || 'Analysis complete.');
  } catch (err) {
    document.getElementById('aiInsightText').textContent = 'Could not generate insight. Please try again.';
  }
}

function updateChartLegend(items) {
  const legend = document.getElementById('chartLegend');
  if (!legend) return;
  legend.innerHTML = items.map(item => `
    <div class="legend-item">
      <div class="legend-dot" style="background:${item.backgroundColor};"></div>
      <span>${item.label}</span>
    </div>`).join('');
}

function setAIInsight(html) {
  const el = document.getElementById('aiInsightText');
  if (el) el.innerHTML = String(html).replace(/\n/g, '<br/>');
}

function showLoading(show) {
  const loader = document.getElementById('loadingState');
  const card   = document.getElementById('chartCard');
  if (loader) loader.style.display = show ? 'block' : 'none';
  if (card)   card.style.display   = show ? 'none'  : 'block';
}

function showError(msg) {
  showLoading(false);
  const el = document.getElementById('aiInsightText');
  if (el) el.innerHTML = `<span style="color:#c0392b;">⚠ ${msg}</span>`;
}

function setEl(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function formatNumber(n) {
  n = Number(n);
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)     return (n / 1_000).toFixed(1)     + 'K';
  return String(Math.round(n));
}

function cleanSectorLabel(col) { return col.split('(')[0].trim(); }

function applyFilters() {
  if (typeof updateSelectionSummary === 'function') updateSelectionSummary();
  loadChartData();
}