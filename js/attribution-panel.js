// ============================================================
// ATTRIBUTION PANEL — Calendar UI + Report Renderer
// ============================================================

// State
let attributionCalYear          = null;
let attributionCalMonth         = null; // 0-indexed
let attributionSelectedDate     = null;
let attributionCurrentStation   = 'WTLA';

// View settings — kept when another date is picked
let attributionWindow           = 1;          // hours compared before and after each airing
let attributionMetric           = 'sessions';
let attributionExcludePaid      = true;       // leave out visits that came from clicking an online ad

// The last report loaded: { station, date, spots, rows, exact, hasDetail }
let attributionReport           = null;

// Column = position in each traffic row from n8n: [minute, paid, sessions, new users, engaged sessions]
const ATTRIBUTION_METRICS = {
    sessions: { label: 'Sessions',         column: 2, words: ['session', 'sessions'],
        about: 'One visit to the website. The same person can have more than one session in a day.' },
    newUsers: { label: 'New Users',        column: 3, words: ['new user', 'new users'],
        about: 'People visiting the website for the first time.' },
    engaged:  { label: 'Engaged Sessions', column: 4, words: ['engaged session', 'engaged sessions'],
        about: 'Visits where the person showed real interest: they stayed longer than 10 seconds, viewed at least 2 pages, or completed a key action.' }
};

// ============================================================
// AIR DATE INDEX
// Builds { "YYYY-MM-DD": count } from already-loaded station data
// ============================================================
function buildAirDateIndex(station) {
    const key  = station.toLowerCase();
    const data = syracuseStationData[key];
    const index = {};

    if (!data || !data.orders) return index;

    data.orders.forEach(order => {
        if (!order.dailyBreakdown) return;
        order.dailyBreakdown.forEach(day => {
            if (!day.date || day.adCount === 0) return;

            // day.date is MM/DD/YY — convert to YYYY-MM-DD
            const parts = day.date.split('/');
            if (parts.length !== 3) return;

            const month    = parts[0].padStart(2, '0');
            const d        = parts[1].padStart(2, '0');
            const yr       = parseInt(parts[2]);
            const fullYear = yr < 100 ? (yr >= 50 ? 1900 + yr : 2000 + yr) : yr;
            const key      = `${fullYear}-${month}-${d}`;

            index[key] = (index[key] || 0) + day.adCount;
        });
    });

    return index;
}

// ============================================================
// STATION DATE RANGE BOUNDS
// Returns { earliest: Date, latest: Date } or null
// ============================================================
function getStationDateBounds(station) {
    const key  = station.toLowerCase();
    const data = syracuseStationData[key];

    if (!data || !data.summary || !data.summary.dateRange) return null;

    const range = data.summary.dateRange;
    if (!range.start || !range.end) return null;

    // dateRange.start/end are MM/DD/YY
    function parseMMDDYY(str) {
        const parts = str.split('/');
        if (parts.length !== 3) return null;
        const yr       = parseInt(parts[2]);
        const fullYear = yr < 100 ? (yr >= 50 ? 1900 + yr : 2000 + yr) : yr;
        return new Date(fullYear, parseInt(parts[0]) - 1, parseInt(parts[1]));
    }

    return {
        earliest: parseMMDDYY(range.start),
        latest:   parseMMDDYY(range.end)
    };
}

// ============================================================
// CALENDAR HEATMAP TIERS
// ============================================================
const ATTR_TIERS = [
    [7, 'attr-tier-4'],
    [4, 'attr-tier-3'],
    [2, 'attr-tier-2'],
    [1, 'attr-tier-1'],
    [0, 'attr-tier-0']
];

function getAttrTier(spotCount) {
    for (const [min, cls] of ATTR_TIERS) {
        if (spotCount >= min) return cls;
    }
    return 'attr-tier-0';
}

// ============================================================
// CALENDAR RENDERER
// ============================================================
function renderAttributionCalendar(station, year, month) {
    const container = document.getElementById('attributionCalendar');
    if (!container) return;

    attributionCalYear  = year;
    attributionCalMonth = month;

    const airIndex = buildAirDateIndex(station);
    const bounds   = getStationDateBounds(station);

    const monthNames = ['January','February','March','April','May','June',
                        'July','August','September','October','November','December'];
    const dayNames   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

    const firstDay  = new Date(year, month, 1);
    const lastDay   = new Date(year, month + 1, 0);
    const startDow  = firstDay.getDay();

    const prevMonthDate = new Date(year, month - 1, 1);
    const nextMonthDate = new Date(year, month + 1, 1);
    const canGoPrev = bounds ? prevMonthDate >= new Date(bounds.earliest.getFullYear(), bounds.earliest.getMonth(), 1) : true;
    const canGoNext = bounds ? nextMonthDate <= new Date(bounds.latest.getFullYear(), bounds.latest.getMonth(), 1) : true;

    let html = `
        <div class="attribution-cal-header">
            <button class="attribution-cal-nav ${!canGoPrev ? 'disabled' : ''}"
                onclick="${canGoPrev ? 'prevAttributionMonth()' : ''}"
                ${!canGoPrev ? 'disabled' : ''}>&#8249;</button>
            <span class="attribution-cal-month-label">${monthNames[month]} ${year}</span>
            <button class="attribution-cal-nav ${!canGoNext ? 'disabled' : ''}"
                onclick="${canGoNext ? 'nextAttributionMonth()' : ''}"
                ${!canGoNext ? 'disabled' : ''}>&#8250;</button>
        </div>
        <div class="attribution-cal-grid">
    `;

    dayNames.forEach(name => {
        html += `<div class="attribution-cal-dow">${name}</div>`;
    });

    for (let i = 0; i < startDow; i++) {
        html += `<div class="attribution-cal-day attr-tier-0 empty"></div>`;
    }

    for (let day = 1; day <= lastDay.getDate(); day++) {
        const mm       = String(month + 1).padStart(2, '0');
        const dd       = String(day).padStart(2, '0');
        const dateKey  = `${year}-${mm}-${dd}`;
        const thisDate = new Date(year, month, day);

        const isSelected = dateKey === attributionSelectedDate;
        const spotCount  = airIndex[dateKey] || 0;
        const hasSpots   = spotCount > 0;
        const inRange    = bounds
            ? (thisDate >= new Date(bounds.earliest.getFullYear(), bounds.earliest.getMonth(), bounds.earliest.getDate())
            && thisDate <= new Date(bounds.latest.getFullYear(),   bounds.latest.getMonth(),   bounds.latest.getDate()))
            : true;

        const tier      = (inRange && hasSpots) ? getAttrTier(spotCount) : 'attr-tier-0';
        const clickable = inRange && hasSpots;

        let classes = `attribution-cal-day ${tier}`;
        if (isSelected) classes += ' selected';
        if (!inRange)   classes += ' out-of-range';

        const onclick = clickable ? `onclick="selectAttributionDate('${dateKey}')"` : '';

        let inner = `<span class="attribution-cal-day-num">${day}</span>`;
        if (hasSpots && inRange) {
            inner += `<span class="attribution-cal-spot-count">${spotCount} aired</span>`;
        }

        html += `<div class="${classes}" ${onclick}>${inner}</div>`;
    }

    html += `</div>`;

    html += `
        <div class="attribution-cal-legend">
            <span class="attr-legend-label">Spots aired:</span>
            <span class="attr-legend-swatch attr-tier-0"></span><span class="attr-legend-label">0</span>
            <span class="attr-legend-swatch attr-tier-1"></span><span class="attr-legend-label">1</span>
            <span class="attr-legend-swatch attr-tier-2"></span><span class="attr-legend-label">2–3</span>
            <span class="attr-legend-swatch attr-tier-3"></span><span class="attr-legend-label">4–6</span>
            <span class="attr-legend-swatch attr-tier-4"></span><span class="attr-legend-label">7+</span>
        </div>
    `;

    container.innerHTML = html;
}

// ============================================================
// NAVIGATION
// ============================================================
function prevAttributionMonth() {
    let m = attributionCalMonth - 1;
    let y = attributionCalYear;
    if (m < 0) { m = 11; y--; }
    renderAttributionCalendar(attributionCurrentStation, y, m);
}

function nextAttributionMonth() {
    let m = attributionCalMonth + 1;
    let y = attributionCalYear;
    if (m > 11) { m = 0; y++; }
    renderAttributionCalendar(attributionCurrentStation, y, m);
}

// ============================================================
// DATE SELECTION
// ============================================================
function selectAttributionDate(dateKey) {
    attributionSelectedDate = dateKey;

    // Re-render calendar to update selected highlight
    renderAttributionCalendar(attributionCurrentStation, attributionCalYear, attributionCalMonth);

    // Trigger the report
    loadAttributionData(dateKey);
}

// ============================================================
// STATION CHANGE HANDLER
// ============================================================
function onAttributionStationChange() {
    const station = document.getElementById('attributionStation').value;
    attributionCurrentStation = station;
    attributionSelectedDate   = null;

    // Hide any previously displayed results
    document.getElementById('attributionChartCard').style.display  = 'none';
    document.getElementById('attributionTableCard').style.display  = 'none';
    document.getElementById('attributionLoading').style.display    = 'none';

    // Reset chart label placeholder
    document.getElementById('attributionChartLabel').textContent = 'Select a date to view results';

    // Navigate calendar to the latest month with data for this station
    initCalendarToLatestMonth(station);
}

// ============================================================
// INIT CALENDAR TO LATEST MONTH WITH DATA
// ============================================================
function initCalendarToLatestMonth(station) {
    const bounds = getStationDateBounds(station);

    if (bounds && bounds.latest) {
        renderAttributionCalendar(station, bounds.latest.getFullYear(), bounds.latest.getMonth());
    } else {
        // Fallback to current month if data not loaded yet
        const now = new Date();
        renderAttributionCalendar(station, now.getFullYear(), now.getMonth());
    }
}

// ============================================================
// PANEL ENTRY POINT
// ============================================================
function showAttributionPanel() {
    navigateToSlide('attribution');
    updateAttributionAvailability();

    // Use the station currently selected in the dropdown
    attributionCurrentStation = document.getElementById('attributionStation').value;
    attributionSelectedDate   = null;

    initCalendarToLatestMonth(attributionCurrentStation);
}

// ============================================================
// AVAILABILITY BLOCK (below station dropdown)
// ============================================================
function updateAttributionAvailability() {
    const el = document.getElementById('attributionStationAvailability');
    if (!el) return;

    const stationLabels = {
        wtla: 'WTLA',
        wkrl: 'WKRL',
        wktw: 'WKTW',
        wzun: 'WZUN'
    };

    const lines = [];

    Object.entries(stationLabels).forEach(([key, label]) => {
        const stationData = syracuseStationData?.[key];
        const range       = stationData?.summary?.dateRange;

        if (range?.start && range?.end) {
            const start = formatDate(range.start);
            const end   = formatDate(range.end);
            lines.push(`<span class="attribution-availability-item"><strong>${label}:</strong> ${start} – ${end}</span>`);
        } else {
            lines.push(`<span class="attribution-availability-item attribution-availability-loading"><strong>${label}:</strong> Loading…</span>`);
        }
    });

    el.innerHTML = lines.join('');
}

// ============================================================
// REPORT LOADER
// ============================================================
function loadAttributionData(dateKey) {
    const station = attributionCurrentStation;
    const date    = dateKey || attributionSelectedDate;

    if (!date) return;

    document.getElementById('attributionTableCard').style.display  = 'none';
    document.getElementById('attributionWindowControls').innerHTML = '';

    // Show spinner inside the chart card so it renders in position above the calendar
    const chartCard = document.getElementById('attributionChartCard');
    chartCard.style.display = 'block';
    chartCard.innerHTML = `
        <div class="attribution-spinner-wrap">
            <div class="attribution-spinner"></div>
            <p class="attribution-spinner-label">Loading attribution data\u2026</p>
        </div>
    `;

    // Scroll to spinner so user sees loading state
    chartCard.scrollIntoView({ behavior: 'smooth', block: 'start' });

    jQuery.ajax({
        url:  dashboardConfig.ajaxUrl,
        type: 'POST',
        data: {
            action:  'fetch_commercial_attribution',
            nonce:   dashboardConfig.nonce,
            date:    date,
            station: station
        },
        timeout: 60000,
        success: function(response) {
            if (response.success) {
                // Restore chart card structure (spinner replaced it) then render
                const chartCard = document.getElementById('attributionChartCard');
                chartCard.innerHTML = `
                    <div id="attributionViewControls"></div>
                    <p class="attribution-card-label" id="attributionChartLabel"></p>
                    <div id="attributionChartContainer" style="display:none;">
                        <div id="attributionChart" style="height:220px;"></div>
                        <div class="attribution-legend">
                            <span class="attribution-legend-sessions"></span> <span><span id="attributionLegendLabel">Sessions</span> per hour</span>
                            <span class="attribution-legend-spot"></span> Commercial aired
                        </div>
                    </div>
                `;
                renderAttributionData(response.data, station, date);
            } else {
                const chartCard = document.getElementById('attributionChartCard');
                chartCard.innerHTML = `<p class="attribution-card-label" id="attributionChartLabel">Error loading data: ${response.data?.message || 'Unknown error'}</p>`;
            }
        },
        error: function() {
            const chartCard = document.getElementById('attributionChartCard');
            chartCard.innerHTML = `<p class="attribution-card-label" id="attributionChartLabel">Request failed. Please try again.</p>`;
        }
    });
}

// ============================================================
// AIR TIME — minutes from midnight. "2:15 PM" → 855
// ============================================================
function airTimeToMinutes(airTime) {
    const match = (airTime || '').match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return null;
    const hour = (parseInt(match[1], 10) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
    return hour * 60 + parseInt(match[2], 10);
}

// ============================================================
// TRAFFIC — adds up the selected metric between two times
// (minutes from midnight; the end is not included)
// ============================================================
function sumAttributionTraffic(from, to) {
    const column = ATTRIBUTION_METRICS[attributionMetric].column;
    return attributionReport.rows.reduce((sum, row) => {
        if (row[0] < from || row[0] >= to) return sum;
        if (attributionExcludePaid && row[1]) return sum;
        return sum + row[column];
    }, 0);
}

// ============================================================
// LIFT — traffic after an airing compared with before it
// Exact dates split at the minute the ad aired. Older dates only have hourly
// traffic, so they split at the nearest full hour.
// ============================================================
function getSpotLift(spot) {
    const aired = airTimeToMinutes(spot.airTime);
    if (aired === null) return { before: null, after: null, lift: null, liftPct: null };

    const split  = attributionReport.exact ? aired : Math.round(aired / 60) * 60;
    const size   = attributionWindow * 60;
    const before = sumAttributionTraffic(split - size, split);
    const after  = sumAttributionTraffic(split, split + size);
    const lift   = after - before;
    return { before, after, lift, liftPct: before > 0 ? parseFloat(((lift / before) * 100).toFixed(1)) : null };
}

// ============================================================
// REPORT RENDERER
// ============================================================
function renderAttributionData(data, station, date) {
    const spots = (data.spots || []).slice()
        .sort((a, b) => (airTimeToMinutes(a.airTime) || 0) - (airTimeToMinutes(b.airTime) || 0));

    const traffic = data.traffic;
    attributionReport = {
        station, date, spots,
        hasDetail: !!traffic,
        exact:     !!(traffic && traffic.exact),
        // Without the newer n8n data there are only total sessions per hour
        rows:      traffic ? traffic.rows : (data.hourlySessions || []).map(h => [h.hour * 60, 0, h.sessions, 0, 0])
    };
    if (!traffic) attributionMetric = 'sessions';

    document.getElementById('attributionChartContainer').style.display = 'block';
    renderLiftWindowControls();
    renderAttributionReport();
}

// Redraws everything from the loaded report. Used after each setting change.
function renderAttributionReport() {
    if (!attributionReport) return;
    renderAttributionViewControls();
    renderAttributionChart();
    renderLiftTable();
}

// ============================================================
// METRIC AND TRAFFIC BUTTONS
// ============================================================
function renderAttributionViewControls() {
    const container = document.getElementById('attributionViewControls');
    if (!container || !attributionReport.hasDetail) return;

    const button = (setting, value, label, on) =>
        `<button type="button" class="rk-chart-views__btn${on ? ' rk-chart-views__btn--active' : ''}" aria-pressed="${on}" data-${setting}="${value}">${label}</button>`;

    container.innerHTML = `
        <div class="rk-chart-controls">
            <div class="rk-chart-controls__group" role="group" aria-label="Measure">
                <span class="rk-chart-controls__label">Measure</span>
                <div class="rk-chart-views">
                    ${Object.keys(ATTRIBUTION_METRICS).map(m => button('metric', m, ATTRIBUTION_METRICS[m].label, m === attributionMetric)).join('')}
                </div>
            </div>
            <div class="rk-chart-controls__group" role="group" aria-label="Traffic">
                <span class="rk-chart-controls__label">Traffic</span>
                <div class="rk-chart-views">
                    ${button('traffic', 'unpaid', 'Exclude paid ad clicks', attributionExcludePaid)}
                    ${button('traffic', 'all', 'All traffic', !attributionExcludePaid)}
                </div>
            </div>
        </div>
        <p class="attribution-metric-about"><strong>${ATTRIBUTION_METRICS[attributionMetric].label}:</strong> ${ATTRIBUTION_METRICS[attributionMetric].about}</p>`;

    container.onclick = e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.metric)  attributionMetric      = btn.dataset.metric;
        if (btn.dataset.traffic) attributionExcludePaid = btn.dataset.traffic === 'unpaid';
        const same = btn.dataset.metric ? `[data-metric="${btn.dataset.metric}"]` : `[data-traffic="${btn.dataset.traffic}"]`;
        renderAttributionReport();
        container.querySelector(same).focus(); // the buttons were redrawn
    };
}

function formatAttributionDate(date) {
    return new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
}

// ============================================================
// CHART — selected metric by hour, with a line for each airing
// ============================================================
function renderAttributionChart() {
    const { spots, station, date } = attributionReport;
    const metric = ATTRIBUTION_METRICS[attributionMetric];

    document.getElementById('attributionChartLabel').textContent =
        `${metric.label} by hour — ${station}, ${formatAttributionDate(date)}`;
    document.getElementById('attributionLegendLabel').textContent = metric.label;

    const hours  = Array.from({ length: 24 }, (_, h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`);
    const values = hours.map((_, h) => sumAttributionTraffic(h * 60, (h + 1) * 60));
    const spotHour = spot => Math.floor((airTimeToMinutes(spot.airTime) || 0) / 60);

    if (window.attributionChartInstance) window.attributionChartInstance.destroy();

    window.attributionChartInstance = new ApexCharts(document.getElementById('attributionChart'), {
        chart:   { type: 'area', height: 220, toolbar: { show: false }, zoom: { enabled: false } },
        series:  [{ name: metric.label, data: values }],
        xaxis:   { categories: hours, labels: { style: { fontSize: '11px' } } },
        yaxis:   { min: 0, forceNiceScale: true, labels: { style: { fontSize: '11px' }, formatter: v => Math.round(v) } },
        dataLabels: { enabled: false },
        stroke:  { curve: 'smooth', width: 2 },
        colors:  ['#2a78d6'],
        fill:    { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.3, opacityTo: 0.02, stops: [0, 100] } },
        markers: { size: 3 },
        annotations: {
            xaxis: spots.map(spot => ({
                x: hours[spotHour(spot)], borderColor: '#e34948', borderWidth: 1.5, strokeDashArray: 4, label: { show: false }
            }))
        },
        grid:    { borderColor: '#f0f0f0' },
        tooltip: {
            custom: ({ dataPointIndex }) => {
                const airTimes = spots.filter(spot => spotHour(spot) === dataPointIndex)
                    .map(spot => `<div style="color:#e34948;font-size:0.85rem;margin-top:4px;">Air Time: ${spot.airTime}</div>`).join('');
                return `<div style="padding:8px 12px;font-size:0.9rem;">
                    <div style="font-weight:600;margin-bottom:4px;padding-bottom:4px;border-bottom:1px solid #e0e0e0;">${hours[dataPointIndex]}</div>
                    <div><strong>${metric.label}:</strong> ${values[dataPointIndex]}</div>
                    ${airTimes}
                </div>`;
            }
        }
    });
    window.attributionChartInstance.render();
}

// ============================================================
// LIFT WINDOW — one dropdown sets both sides, so comparisons
// are always like for like
// ============================================================
function renderLiftWindowControls() {
    const container = document.getElementById('attributionWindowControls');
    if (!container) return;

    container.innerHTML = `
        <div class="lift-window-controls">
            <span class="lift-window-label">Comparison window</span>
            <select id="liftWindowSize" class="lift-window-select" onchange="onLiftWindowChange()">
                ${[1, 2, 3].map(n => `<option value="${n}" ${n === attributionWindow ? 'selected' : ''}>${n} hour${n > 1 ? 's' : ''}</option>`).join('')}
            </select>
            <span class="lift-window-hint">${attributionReport.exact
                ? 'Measured from the minute each ad aired'
                : 'Air times are rounded to the nearest hour, because Google Analytics only has hourly detail for this date'}</span>
        </div>`;
}

function onLiftWindowChange() {
    const el = document.getElementById('liftWindowSize');
    if (!el) return;
    attributionWindow = parseInt(el.value, 10);
    renderLiftTable();
}

// ============================================================
// LIFT TABLE RENDERER
// ============================================================
function renderLiftTable() {
    if (!attributionReport) return;
    const { spots, station, date } = attributionReport;
    const words = ATTRIBUTION_METRICS[attributionMetric].words;

    document.getElementById('attributionTableTitle').textContent =
        `Spot-by-spot lift — ${station}, ${formatAttributionDate(date)}`;
    document.getElementById('attributionTableCard').style.display = 'block';

    const beforeHeader = document.getElementById('attributionColBefore');
    const afterHeader  = document.getElementById('attributionColAfter');
    if (beforeHeader) beforeHeader.textContent = `Before (${attributionWindow}hr)`;
    if (afterHeader)  afterHeader.textContent  = `After (${attributionWindow}hr)`;

    const tbody = document.getElementById('attributionTableBody');
    tbody.innerHTML = '';
    document.getElementById('attributionNoSpots').style.display = spots.length ? 'none' : 'block';

    spots.forEach(spot => {
        const { before, after, lift, liftPct } = getSpotLift(spot);

        let liftClass = 'lift-neutral';
        let liftText  = 'N/A';
        if (lift !== null) {
            const sign = lift > 0 ? '+' : '';
            if (lift > 0) liftClass = 'lift-positive';
            if (lift < 0) liftClass = 'lift-negative';
            liftText = `${sign}${lift} ${Math.abs(lift) === 1 ? words[0] : words[1]}`
                + (liftPct !== null ? ` (${sign}${liftPct}%)` : '');
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${spot.airTime || '—'}</td>
            <td>${spot.station || station}</td>
            <td>${before !== null ? before : '—'}</td>
            <td>${after  !== null ? after  : '—'}</td>
            <td class="${liftClass}">${liftText}</td>
        `;
        tbody.appendChild(tr);
    });
}