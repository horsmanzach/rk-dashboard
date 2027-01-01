/**
 * Dashboard Charts - Marketing Performance Overview
 *
 * One chart with three views (Daily, Weekly, Monthly) and three measures
 * (Ad spend, Impressions, Clicks).
 * - The measure only changes the Google and Meta lines. Radio, website sessions
 *   and leads stay the same.
 * - All sources are stored as daily values and grouped in the browser.
 * - Only the dates being viewed are given to ApexCharts.
 * - History starts on the 1st of the month, 24 months back, and ends yesterday
 *   (today is left out because its numbers are still changing).
 *
 * Contents
 *   1. Settings
 *   2. Start-up and cache status label
 *   3. Data fetching
 *   4. Date helpers
 *   5. Data processing (builds overviewSeries)
 *   6. View state (which dates are showing)
 *   7. Drawing the chart
 *   8. Controls above and below the chart
 *   9. Toggle panel
 *  10. Loading and error states
 */

// ============================================================
// 1. SETTINGS
// ============================================================

const GOOGLE_COLOR  = '#34a853'; // Bright green - total
const GOOGLE_MUTED  = '#8fc9a3'; // Muted green - individual campaigns
const META_COLOR    = '#1877f2'; // Bright blue - total
const META_MUTED    = '#80b3f8'; // Muted blue - individual campaigns
const RADIO_COLOR   = '#ff6b6b'; // Red - TV/Radio total
const RADIO_MUTED   = '#cf6f6f'; // Muted red - radio stations
const TV_MUTED      = '#8661c5'; // Purple - TV stations
const PATIENT_COLOR = '#c9a84c'; // Muted gold - leads
const WEB_COLOR     = '#0b7f8c'; // Teal - website sessions total
const WEB_MUTED     = '#6cbabb'; // Muted teal - individual websites

const HISTORY_MONTHS = 24;

// spans = zoom levels (number of days / weeks / months showing)
// small / big = how far the back and forward buttons move
const CHART_VIEWS = {
    daily:   { label: 'Daily',   unit: 'day',   spans: [7, 14, 30, 60, 90], defaultLevel: 2, small: 7, smallLabel: '1 Week',  big: 30, bigLabel: '1 Month' },
    weekly:  { label: 'Weekly',  unit: 'week',  spans: [12, 26, 52, 104],   defaultLevel: 1, small: 1, smallLabel: '1 Week',  big: 4,  bigLabel: '4 Weeks' },
    monthly: { label: 'Monthly', unit: 'month', spans: [6, 12, 24],         defaultLevel: 1, small: 1, smallLabel: '1 Month', big: 3,  bigLabel: '3 Months' }
};

// What the Google and Meta lines show. Only numbers that can be added up belong here.
const CHART_MEASURES = {
    spend:       { label: 'Ad Spend',    title: 'Ad Spend ($)', axisLabel: v => '$' + Math.round(v).toLocaleString('en-US') },
    impressions: { label: 'Impressions', title: 'Impressions',  axisLabel: v => Math.round(v).toLocaleString('en-US') },
    clicks:      { label: 'Clicks',      title: 'Clicks',       axisLabel: v => Math.round(v).toLocaleString('en-US') }
};

// Add new stations here. type is 'radio' or 'tv' and sets the line colour.
const CHART_STATIONS = [
    { id: 'wtla', name: 'WTLA', type: 'radio' },
    { id: 'wkrl', name: 'WKRL', type: 'radio' },
    { id: 'wktw', name: 'WTKW', type: 'radio' },
    { id: 'wzun', name: 'WZUN', type: 'radio' }
];

// The four vertical axes. Each one only shows while one of its lines is on.
// The 'paid' axis takes its title and number format from the selected measure.
const CHART_AXES = {
    paid:     { color: '#4285f4', opposite: false },
    ads:      { title: 'TV / Radio Ads Played', color: RADIO_COLOR,   opposite: true, label: v => Math.round(v).toLocaleString('en-US') },
    sessions: { title: 'Website Sessions',      color: WEB_COLOR,     opposite: true, label: v => Math.round(v).toLocaleString('en-US') },
    leads:    { title: 'New Patient Leads',     color: PATIENT_COLOR, opposite: true, label: v => Math.round(v).toLocaleString('en-US') }
};

const CHART_MONTHS   = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const CHART_WEEKDAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const CHART_DAY_MS   = 24 * 60 * 60 * 1000;

let welcomeChart     = null;
let chartInitialized = false;
let patientData      = null; // also used by leads-panel.js

let overviewSeries  = [];                                // every line and bar, on or off
let overviewBuckets = { daily: [], weekly: [], monthly: [] };
let overviewMissing = [];                                // sources that did not load

const overviewVisible = {};                              // { seriesKey: true / false }
let overviewReady     = null; // set when new data is waiting to be drawn
const overviewState   = { view: 'daily', measure: 'spend', level: CHART_VIEWS.daily.defaultLevel, end: 0 };

// ============================================================
// 2. START-UP AND CACHE STATUS LABEL
// ============================================================

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChart);
} else {
    initChart();
}
window.addEventListener('load', initChart);

function initChart() {
    if (chartInitialized) return;
    if (!document.querySelector('#welcomeUnifiedChart')) {
        console.error('❌ Chart container not found!');
        return;
    }
    chartInitialized = true;
    setTimeout(() => fetchWelcomeChartData(), 100);
}

function renderCacheStatus(cacheStatus) {
    const timestamps = Object.values(cacheStatus || {}).map(s => s.cached_at).filter(Boolean);
    if (timestamps.length === 0) return;

    // Format: "2026-07-14 02:03:41"
    const mostRecent = new Date(Math.max(...timestamps.map(t => new Date(t.replace(' ', 'T')))));
    const diffMins   = Math.floor((new Date() - mostRecent) / 60000);
    const diffHours  = Math.floor(diffMins / 60);
    const diffDays   = Math.floor(diffHours / 24);

    let label;
    if (diffMins < 2)        label = 'Data refreshed just now';
    else if (diffMins < 60)  label = `Data refreshed ${diffMins} minutes ago`;
    else if (diffHours < 24) label = `Data refreshed ${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
    else                     label = `Data refreshed ${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;

    let el = document.getElementById('cacheStatusLabel');
    if (!el) {
        el = document.createElement('div');
        el.id = 'cacheStatusLabel';
        el.style.cssText = 'text-align:center; font-size:11px; color:#aaa; margin-top:4px; letter-spacing:0.02em;';
        const container = document.querySelector('#welcomeUnifiedChart');
        if (container && container.parentNode) {
            container.parentNode.insertBefore(el, container.nextSibling);
        }
    }
    el.textContent = label;
}

// ============================================================
// 3. DATA FETCHING
// ============================================================

function postDashboardAction(action) {
    const body = new FormData();
    body.append('action', action);
    body.append('nonce', dashboardConfig.nonce);
    return fetch(dashboardConfig.ajaxUrl, { method: 'POST', body }).then(r => r.json());
}

// Returns the data, or null if this source fails, so one failure doesn't stop the others
async function fetchChartSource(name, action) {
    try {
        const result = await postDashboardAction(action);
        if (result.success && result.data) return result.data;
        console.warn(`⚠️ ${name} fetch failed:`, result);
    } catch (error) {
        console.warn(`⚠️ ${name} fetch error:`, error);
    }
    return null;
}

async function fetchAllTVRadioData() {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const stations = {};

    // One at a time: keeps Google Sheets under its limit if the cache is empty
    stations.wtla = await fetchChartSource('WTLA', 'fetch_wtla_ads');
    await sleep(100);
    stations.wkrl = await fetchChartSource('WKRL', 'fetch_tvradio_ads');
    await sleep(100);
    stations.wktw = await fetchChartSource('WTKW', 'fetch_wktw_ads');
    await sleep(100);
    stations.wzun = await fetchChartSource('WZUN', 'fetch_wzun_ads');

    return stations;
}

async function fetchWelcomeChartData() {
    try {
        showChartLoading();

        const [googleData, metaData, stationData, leadsData, sessionsData, cacheStatus] = await Promise.all([
            fetchChartSource('Google Ads', 'fetch_google_ads_summary'),
            fetchChartSource('Meta Ads', 'fetch_facebook_ads_summary'),
            fetchAllTVRadioData(),
            fetchChartSource('New Patient Leads', 'fetch_new_patients'),
            fetchChartSource('Website Sessions', 'fetch_website_sessions'),
            fetchChartSource('Data status', 'rk_get_cache_status')
        ]);

        patientData = leadsData || { patients: [] };
        window.patientData = patientData;

        buildOverviewData(googleData, metaData, stationData, leadsData, sessionsData, cacheStatus);

        if (welcomeChart) {
            welcomeChart.destroy();
            welcomeChart = null;
        }
        // The data is ready for the other tools. Draw now if this page is showing, otherwise when it's opened.
        overviewReady = { cacheStatus };
        await showOverviewChart();
    } catch (error) {
        console.error('❌ Error building the overview chart:', error);
        welcomeChart = null;
        showChartError();
    }
}

// Draws the chart if there is new data and its page is showing. A hidden chart has no width to measure.
// Also called by navigateToSlide() in dashboard-script.js when the page is opened.
async function showOverviewChart() {
    const container = document.querySelector('#welcomeUnifiedChart');
    if (!overviewReady || !container || !container.offsetParent) return;

    const { cacheStatus } = overviewReady;
    overviewReady = null;
    try {
        container.innerHTML = '';
        renderCampaignTogglePanel();
        await renderOverview();
        renderCacheStatus(cacheStatus);
    } catch (error) {
        console.error('❌ Error drawing the overview chart:', error);
        welcomeChart = null;
        showChartError();
    }
}

// ============================================================
// 4. DATE HELPERS
// All dates are "YYYY-MM-DD" text. The maths is done in UTC so daylight
// saving changes can never move a day.
// ============================================================

function chartDateToMs(dateStr) { return Date.parse(dateStr + 'T00:00:00Z'); }
function chartMsToDate(ms)      { return new Date(ms).toISOString().slice(0, 10); }
function chartAddDays(dateStr, days) { return chartMsToDate(chartDateToMs(dateStr) + days * CHART_DAY_MS); }

function chartDateParts(dateStr) {
    const [year, month, day] = dateStr.split('-').map(Number);
    return { year, month, day, weekday: new Date(chartDateToMs(dateStr)).getUTCDay() };
}

function chartShortDate(dateStr) {
    const p = chartDateParts(dateStr);
    return `${CHART_MONTHS[p.month - 1]} ${p.day}`;
}

function chartFullDate(dateStr) {
    return `${chartShortDate(dateStr)}, ${chartDateParts(dateStr).year}`;
}

function chartYesterday() {
    const d = new Date();
    return chartMsToDate(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - 1));
}

// "3/9/25" or "03/09/2025" -> "2025-03-09" (station sheets)
function parseRadioDate(dateStr) {
    const match = String(dateStr || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
    if (!match) return null;
    const year = Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
    const date = `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`;
    const ms = chartDateToMs(date);
    return !isNaN(ms) && chartMsToDate(ms) === date ? date : null;
}

// Lists every day, week and month in the history. Each has a first and last date.
function buildOverviewBuckets(lastDate) {
    const last  = chartDateParts(lastDate);
    const first = chartMsToDate(Date.UTC(last.year, last.month - 1 - HISTORY_MONTHS, 1));
    const cap   = date => (date > lastDate ? lastDate : date);

    const daily = [];
    for (let d = first; d <= lastDate; d = chartAddDays(d, 1)) {
        daily.push({ start: d, end: d, complete: true });
    }

    // Weeks run Monday to Sunday and start at the first full week
    const weekly = [];
    const toMonday = (8 - chartDateParts(first).weekday) % 7;
    for (let d = chartAddDays(first, toMonday); d <= lastDate; d = chartAddDays(d, 7)) {
        const end = chartAddDays(d, 6);
        weekly.push({ start: d, end: cap(end), complete: end <= lastDate });
    }

    const monthly = [];
    for (let i = 0; ; i++) {
        const start = chartMsToDate(Date.UTC(last.year, last.month - 1 - HISTORY_MONTHS + i, 1));
        if (start > lastDate) break;
        const end = chartMsToDate(Date.UTC(last.year, last.month - HISTORY_MONTHS + i, 0));
        monthly.push({ start, end: cap(end), complete: end <= lastDate });
    }

    return { daily, weekly, monthly };
}

// ============================================================
// 5. DATA PROCESSING
// ============================================================

/**
 * Builds overviewSeries. Each entry:
 *   key    unique ID            name   shown in the tooltip
 *   group  total / google / meta / station / web (which toggle column)
 *   axis   paid / ads / sessions / leads    type   line / bar
 *   days   { "YYYY-MM-DD": number }
 *          Google and Meta have one of these per measure, in paidDays instead.
 */
function buildOverviewData(googleData, metaData, stationData, leadsData, sessionsData, cacheStatus) {
    const lastDate = chartYesterday();
    overviewBuckets = buildOverviewBuckets(lastDate);
    overviewSeries  = [];
    overviewMissing = [];

    const firstDate = overviewBuckets.daily[0].start;
    const inHistory = date => date >= firstDate && date <= lastDate;
    const addTo     = (days, date, value) => { days[date] = (days[date] || 0) + value; };

    // The day the data was saved is only part of a day, so ads stop at the day before
    const savedOn = key => {
        const saved = cacheStatus && cacheStatus[key] && cacheStatus[key].cached_at;
        return saved ? saved.slice(0, 10) : '9999-12-31';
    };

    // ---- Google and Meta ----
    const addPlatform = (group, title, prefix, data, savedDate, totalColor, mutedColor) => {
        const activeIds = new Set(splitCampaigns(data).active.map(c => String(c.id))); // in dashboard-script.js
        const campaigns = (data && data.chartData && data.chartData.campaigns) || [];
        const hasDaily  = campaigns.some(c => c.dailyBreakdown && c.dailyBreakdown.length);
        if (!hasDaily) overviewMissing.push(title);

        const perMeasure = () => ({ spend: {}, impressions: {}, clicks: {} });
        const addDay = (target, day) => {
            Object.keys(CHART_MEASURES).forEach(m => addTo(target[m], day.date, Number(day[m]) || 0));
        };
        const total    = perMeasure();
        const inactive = perMeasure();
        const active   = [];

        campaigns.forEach(campaign => {
            const isActive = activeIds.has(String(campaign.id));
            const own = perMeasure();
            (campaign.dailyBreakdown || []).forEach(day => {
                if (!inHistory(day.date) || day.date >= savedDate) return;
                addDay(total, day);
                addDay(isActive ? own : inactive, day);
            });
            if (isActive) active.push({ campaign, own });
        });

        const base = { group, platform: group, axis: 'paid', type: 'line', color: mutedColor };
        overviewSeries.push({ ...base, key: `total-${group}`, group: 'total', name: `Total ${title}`, color: totalColor, paidDays: total });
        active.forEach(({ campaign, own }) => {
            overviewSeries.push({ ...base, key: `${group}-${campaign.id}`, name: `${prefix}: ${campaign.name}`, label: campaign.name, paidDays: own });
        });
        if (Object.keys(inactive.spend).length) {
            overviewSeries.push({ ...base, key: `${group}-inactive`, name: `${prefix}: Inactive Campaigns`, label: 'Inactive Campaigns', historical: true, paidDays: inactive });
        }
    };

    addPlatform('google', 'Google Ads', 'G', googleData, savedOn('rk_cache_google_ads'), GOOGLE_COLOR, GOOGLE_MUTED);
    addPlatform('meta',   'Meta Ads',   'M', metaData,   savedOn('rk_cache_meta_ads'),   META_COLOR,   META_MUTED);

    // ---- TV / Radio stations ----
    const allStations = {};
    CHART_STATIONS.forEach(station => {
        const data = stationData[station.id];
        if (!data || !data.orders) {
            overviewMissing.push(station.name);
            return;
        }
        const own = {};
        Object.values(data.orders).forEach(order => {
            (order.dailyBreakdown || []).forEach(day => {
                const date = parseRadioDate(day.date);
                if (!date || !inHistory(date)) return;
                addTo(own, date, day.adCount || 0);
                addTo(allStations, date, day.adCount || 0);
            });
        });
        overviewSeries.push({
            key: `station-${station.id}`, group: 'station', axis: 'ads', type: 'line',
            name: station.name, label: station.name,
            color: station.type === 'tv' ? TV_MUTED : RADIO_MUTED, days: own
        });
    });
    overviewSeries.push({ key: 'total-ads', group: 'total', axis: 'ads', type: 'line', name: 'Total TV / Radio Ads', color: RADIO_COLOR, days: allStations });

    // ---- Website sessions (GA4) ----
    const sites       = (sessionsData && sessionsData.sites) || [];
    const allSessions = {};
    if (!sites.length) overviewMissing.push('Website Sessions');
    sites.forEach(site => {
        const own = {};
        (site.daily || []).forEach(day => {
            if (!inHistory(day.date)) return;
            addTo(own, day.date, day.sessions || 0);
            addTo(allSessions, day.date, day.sessions || 0);
        });
        overviewSeries.push({
            key: `web-${site.id}`, group: 'web', axis: 'sessions', type: 'line',
            name: site.label, label: site.label, color: WEB_MUTED, days: own
        });
    });
    overviewSeries.push({ key: 'total-sessions', group: 'total', axis: 'sessions', type: 'line', name: 'Total Website Sessions', color: WEB_COLOR, days: allSessions });

    // ---- New patient leads ----
    // Older leads were counted once a week. Those weekly counts are left out of the
    // Daily view, where a whole week would show as one very tall day.
    if (!leadsData) overviewMissing.push('New Patient Leads');
    const leadRows   = (leadsData && leadsData.patients) || [];
    const dailyRows  = leadRows.filter(r => r.source === 'daily');
    const firstDaily = dailyRows.map(r => r.date).sort()[0] || '9999-12-31';
    const leadDays   = {};
    const leadWeeks  = {};
    dailyRows.forEach(r => { if (inHistory(r.date)) addTo(leadDays, r.date, r.newPatients || 0); });
    leadRows.filter(r => r.source !== 'daily' && r.date < firstDaily)
        .forEach(r => { if (inHistory(r.date)) addTo(leadWeeks, r.date, r.newPatients || 0); });
    overviewSeries.push({ key: 'total-leads', group: 'total', axis: 'leads', type: 'bar', name: 'New Patient Leads', color: PATIENT_COLOR, days: leadDays, weeklyDays: leadWeeks });

    // First and last date with data, so lines stop where the data stops
    overviewSeries.forEach(s => {
        const dates = Object.keys(s.paidDays ? s.paidDays.spend : s.days).concat(Object.keys(s.weeklyDays || {})).sort();
        s.firstDate = dates[0] || null;
        s.lastDate  = dates[dates.length - 1] || null;
        s.values    = {}; // filled per view and measure when first needed
        if (overviewVisible[s.key] === undefined) overviewVisible[s.key] = s.group === 'total';
    });

    overviewState.end = overviewBuckets[overviewState.view].length - 1;
    console.log('✅ Overview data ready:', overviewSeries.length, 'series,', overviewBuckets.daily.length, 'days. Missing:', overviewMissing);
}

// Totals for every day, week or month of one series
function getSeriesValues(series, view) {
    const cacheKey = series.paidDays ? `${view}-${overviewState.measure}` : view;
    if (series.values[cacheKey]) return series.values[cacheKey];

    const buckets = overviewBuckets[view];
    const index   = {}; // date -> bucket number
    buckets.forEach((b, i) => {
        for (let d = b.start; d <= b.end; d = chartAddDays(d, 1)) index[d] = i;
    });

    const sums  = new Array(buckets.length).fill(0);
    const found = new Array(buckets.length).fill(false);
    const add   = days => Object.keys(days).forEach(date => {
        const i = index[date];
        if (i === undefined) return;
        sums[i] += days[date];
        found[i] = true;
    });
    add(series.paidDays ? series.paidDays[overviewState.measure] : series.days);
    if (series.weeklyDays && view !== 'daily') add(series.weeklyDays);

    // null = no data (nothing drawn). 0 = nothing happened within the data's dates.
    series.values[cacheKey] = buckets.map((b, i) => {
        if (found[i]) return Number(sums[i].toFixed(2));
        if (series.type === 'bar' || !series.firstDate) return null;
        return b.end >= series.firstDate && b.start <= series.lastDate ? 0 : null;
    });
    return series.values[cacheKey];
}

// ============================================================
// 6. VIEW STATE
// ============================================================

function getOverviewWindow() {
    const buckets = overviewBuckets[overviewState.view];
    const span    = Math.min(CHART_VIEWS[overviewState.view].spans[overviewState.level], buckets.length);
    const end     = Math.min(buckets.length - 1, Math.max(span - 1, overviewState.end));
    const start   = end - span + 1;
    return { start, end, span, buckets: buckets.slice(start, end + 1), atStart: start <= 0, atEnd: end >= buckets.length - 1 };
}

function setOverviewEnd(end) {
    overviewState.end = end;
    overviewState.end = getOverviewWindow().end; // keep inside the history
    renderOverview();
}

// Moves the chart so it ends on the day, week or month that contains this date
function setOverviewEndDate(date) {
    const buckets = overviewBuckets[overviewState.view];
    const i = buckets.findIndex(b => b.end >= date);
    setOverviewEnd(i === -1 ? buckets.length - 1 : i);
}

function setOverviewView(view) {
    if (view === overviewState.view) return;
    const showing = getOverviewWindow().buckets;
    const endDate = showing[showing.length - 1].end;
    overviewState.view  = view;
    overviewState.level = CHART_VIEWS[view].defaultLevel;
    setOverviewEndDate(endDate); // stay on the same period
}

// Changes what the Google and Meta lines show. Dates and toggles stay as they are.
function setOverviewMeasure(measure) {
    if (measure === overviewState.measure) return;
    overviewState.measure = measure;
    renderOverview();
}

function setOverviewLevel(level) {
    const last = CHART_VIEWS[overviewState.view].spans.length - 1;
    overviewState.level = Math.max(0, Math.min(last, level));
    setOverviewEnd(getOverviewWindow().end);
}

function resetOverview() {
    overviewState.level = CHART_VIEWS[overviewState.view].defaultLevel;
    setOverviewEnd(overviewBuckets[overviewState.view].length - 1);
}

// ============================================================
// 7. DRAWING THE CHART
// ============================================================

// Rounds an axis up so its 4 steps are easy numbers
function chartAxisMax(highest) {
    if (highest <= 0) return 4;
    const raw  = highest / 4;
    const size = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(n => n * size).find(n => n >= raw && n >= 1 && Number.isInteger(n));
    return (step || Math.ceil(raw)) * 4;
}

// Which dates get a label under the chart
function buildAxisLabels(view, buckets) {
    const count = buckets.length;
    let lastYear = null;
    const withYear = (text, year) => {
        if (year === lastYear) return text;
        lastYear = year;
        return [text, String(year)];
    };

    return buckets.map((b, i) => {
        const p = chartDateParts(b.start);
        if (view === 'monthly') return withYear(CHART_MONTHS[p.month - 1], p.year);

        if (view === 'daily') {
            if (count <= 14) return [chartShortDate(b.start), CHART_WEEKDAYS[p.weekday]];
            if (count <= 30) return (count - 1 - i) % 2 === 0 ? [chartShortDate(b.start), CHART_WEEKDAYS[p.weekday]] : '';
            return p.weekday === 1 && (count <= 60 || (count - 1 - i) % 14 < 7) ? chartShortDate(b.start) : '';
        }

        // Weekly
        const show = count <= 12 ? true
            : count <= 26 ? (count - 1 - i) % 2 === 0
            : count <= 52 ? p.day <= 7
            : p.day <= 7 && p.month % 3 === 1;
        return show ? withYear(chartShortDate(b.start), p.year) : '';
    });
}

function buildOverviewOptions() {
    const view    = overviewState.view;
    const win     = getOverviewWindow();
    const isTotal = s => s.group === 'total';
    const measure = CHART_MEASURES[overviewState.measure];

    const visible = overviewSeries
        .filter(s => overviewVisible[s.key])
        .map(s => ({ ...s, data: getSeriesValues(s, view).slice(win.start, win.end + 1) }));

    // One scale per axis, shared by all of its lines
    const axisInfo = {};
    Object.keys(CHART_AXES).forEach(axis => {
        const values = visible.filter(s => s.axis === axis).flatMap(s => s.data).filter(v => v !== null);
        // Leads bars stay in the lower part of the chart, below the lines
        const room = axis === 'leads' ? 1.6 : 1.05;
        axisInfo[axis] = { hasData: values.length > 0, max: chartAxisMax(Math.max(0, ...values) * room), shown: false };
    });

    const yaxis = visible.map(s => {
        const axis = s.axis === 'paid'
            ? { ...CHART_AXES.paid, title: measure.title, label: measure.axisLabel }
            : CHART_AXES[s.axis];
        const info = axisInfo[s.axis];
        const show = info.hasData && !info.shown; // the first line on each axis draws it
        if (show) info.shown = true;
        return {
            show,
            opposite: axis.opposite,
            min: 0,
            max: info.max,
            tickAmount: 4,
            title: { text: show ? axis.title : undefined, style: { fontSize: '14px', fontWeight: 600, color: axis.color } },
            labels: { show, formatter: axis.label, style: { fontSize: '12px' } }
        };
    });

    const labels    = buildAxisLabels(view, win.buckets);
    const labelFor  = {};
    win.buckets.forEach((b, i) => { labelFor[b.start] = labels[i]; });
    const markerSize = win.span <= 31 ? 4 : win.span <= 60 ? 3 : 0;

    return {
        series: visible.map(s => ({ name: s.name, type: s.type, data: s.data })),
        colors: visible.length ? visible.map(s => s.color) : ['#999999'],
        stroke: {
            width: visible.map(s => (s.type === 'bar' ? 0 : isTotal(s) ? 3 : 1.8)),
            dashArray: visible.map(s => (isTotal(s) ? 0 : 5)),
            curve: 'straight',
            lineCap: 'butt' // 'round' would draw dots where a line has no data
        },
        fill: { opacity: visible.map(s => (s.type === 'bar' ? 0.65 : 1)) },
        markers: {
            size: visible.map(s => (s.type === 'line' && isTotal(s) ? markerSize : 0)),
            strokeWidth: 1,
            showNullDataPoints: false,
            hover: { size: 9 } // dots grow on the date being hovered
        },
        xaxis: {
            type: 'category',
            categories: win.buckets.map(b => b.start),
            tickPlacement: 'between',
            axisTicks: { show: false },
            labels: {
                rotate: 0,
                rotateAlways: false,
                hideOverlappingLabels: false,
                trim: false,
                minHeight: 50, // room for two lines
                style: { fontSize: '12px' },
                formatter: value => (labelFor[value] === undefined ? '' : labelFor[value])
            },
            crosshairs: { show: true },
            tooltip: { enabled: false }
        },
        yaxis: yaxis.length ? yaxis : [{ show: false }],
        subtitle: {
            text: getOverviewRangeText(win),
            align: 'center',
            style: { fontSize: '13px', color: '#666' }
        },
        tooltip: {
            shared: true,
            intersect: false,
            custom: ({ dataPointIndex }) => buildOverviewTooltip(view, win.buckets[dataPointIndex], visible, dataPointIndex)
        }
    };
}

function getOverviewRangeText(win) {
    const unit  = CHART_VIEWS[overviewState.view].unit;
    const last  = win.buckets[win.buckets.length - 1];
    const range = `${chartFullDate(win.buckets[0].start)} – ${chartFullDate(last.end)} (${win.span} ${unit}${win.span !== 1 ? 's' : ''})`;
    return last.complete ? range : `${range}, latest ${unit} still in progress`;
}

function formatOverviewValue(series, value) {
    if (series.axis === 'paid' && overviewState.measure === 'spend') {
        return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    const words = {
        ads:      ['ad played', 'ads played'],
        sessions: ['session', 'sessions'],
        leads:    ['lead', 'leads'],
        paid:     overviewState.measure === 'impressions' ? ['impression', 'impressions']
            : series.platform === 'meta' ? ['link click', 'link clicks'] : ['click', 'clicks']
    }[series.axis];
    return `${Math.round(value).toLocaleString('en-US')} ${value === 1 ? words[0] : words[1]}`;
}

function buildOverviewTooltip(view, bucket, visible, i) {
    if (!bucket) return '';
    const p = chartDateParts(bucket.start);
    let title = view === 'daily' ? `${CHART_WEEKDAYS[p.weekday]}, ${chartFullDate(bucket.start)}`
        : view === 'weekly' ? `Week of ${chartFullDate(bucket.start)}`
        : `${CHART_MONTHS[p.month - 1]} ${p.year}`;
    if (!bucket.complete) title += ' (in progress)';

    const rows = visible.filter(s => s.data[i] !== null).map(s => `
        <div class="rk-chart-tip__row">
            <span class="rk-chart-tip__dot" style="background:${s.color}"></span>
            <span>${escapeAttr(s.name)}:</span>
            <strong>${formatOverviewValue(s, s.data[i])}</strong>
        </div>`).join('');

    return `<div class="rk-chart-tip"><div class="rk-chart-tip__title">${title}</div>${rows || '<div class="rk-chart-tip__row">No data</div>'}</div>`;
}

async function renderOverview() {
    const options = buildOverviewOptions();

    if (welcomeChart) {
        await welcomeChart.updateOptions(options, false, false);
    } else {
        welcomeChart = new ApexCharts(document.querySelector('#welcomeUnifiedChart'), {
            ...options,
            chart: {
                type: 'line',
                height: 480,
                stacked: false,
                animations: { enabled: false },
                zoom: { enabled: false },
                toolbar: { show: true, tools: { download: true, selection: false, zoom: false, zoomin: false, zoomout: false, pan: false, reset: false } }
            },
            dataLabels: { enabled: false },
            legend: { show: false },
            plotOptions: { bar: { columnWidth: '60%', borderRadius: 2 } },
            title: { text: 'Paid Ad Campaign Performance Overview', align: 'center', style: { fontSize: '20px', fontWeight: 600 } },
            noData: { text: 'Turn on a toggle below to see data', align: 'center', verticalAlign: 'middle', style: { fontSize: '16px', color: '#999' } }
        });
        await welcomeChart.render();
    }

    renderChartViewPanel();
    renderChartNavPanel();
    renderChartNote();
}

// ============================================================
// 8. CONTROLS ABOVE AND BELOW THE CHART
// ============================================================

// Returns the element with this ID, creating it before or after the chart if needed
function getChartPanel(id, position) {
    let panel = document.getElementById(id);
    if (!panel) {
        panel = document.createElement('div');
        panel.id = id;
        const chart = document.querySelector('#welcomeUnifiedChart');
        chart.parentNode.insertBefore(panel, position === 'above' ? chart : chart.nextSibling);
    }
    return panel;
}

// View by and Measure buttons, and the "Jump to" list
function renderChartViewPanel() {
    const panel = getChartPanel('chartViewPanel', 'above');

    if (!panel.dataset.ready) {
        const months = overviewBuckets.monthly.map((b, i) => {
            const p = chartDateParts(b.start);
            return `<option value="${i}">${CHART_MONTHS[p.month - 1]} ${p.year}</option>`;
        }).reverse().join('');

        panel.innerHTML = `
            <div class="rk-chart-controls">
                <div class="rk-chart-controls__group" role="group" aria-label="View by">
                    <span class="rk-chart-controls__label">View by</span>
                    <div class="rk-chart-views">
                        ${Object.keys(CHART_VIEWS).map(v => `<button type="button" class="rk-chart-views__btn" data-view="${v}">${CHART_VIEWS[v].label}</button>`).join('')}
                    </div>
                </div>
                <div class="rk-chart-controls__group" role="group" aria-label="Measure">
                    <span class="rk-chart-controls__label">Measure</span>
                    <div class="rk-chart-views">
                        ${Object.keys(CHART_MEASURES).map(m => `<button type="button" class="rk-chart-views__btn" data-measure="${m}">${CHART_MEASURES[m].label}</button>`).join('')}
                    </div>
                </div>
                <label class="rk-chart-controls__group">
                    <span class="rk-chart-controls__label">Jump to</span>
                    <select class="rk-chart-jump" id="chartJumpTo">${months}</select>
                </label>
            </div>`;

        panel.addEventListener('click', e => {
            const view    = e.target.closest('[data-view]');
            const measure = e.target.closest('[data-measure]');
            if (view) setOverviewView(view.dataset.view);
            if (measure) setOverviewMeasure(measure.dataset.measure);
        });
        panel.querySelector('#chartJumpTo').addEventListener('change', e => {
            setOverviewEndDate(overviewBuckets.monthly[Number(e.target.value)].end);
        });
        panel.dataset.ready = 'true';
    }

    panel.querySelectorAll('[data-view], [data-measure]').forEach(btn => {
        const on = btn.dataset.view === overviewState.view || btn.dataset.measure === overviewState.measure;
        btn.classList.toggle('rk-chart-views__btn--active', on);
        btn.setAttribute('aria-pressed', String(on));
    });

    // Show the month that the chart currently ends on
    const showing = getOverviewWindow().buckets;
    const endDate = showing[showing.length - 1].end;
    panel.querySelector('#chartJumpTo').value = String(overviewBuckets.monthly.findIndex(b => b.end >= endDate));
}

// Back, forward and zoom buttons
function renderChartNavPanel() {
    const panel  = getChartPanel('chartNavPanel', 'below');
    const view   = CHART_VIEWS[overviewState.view];
    const win    = getOverviewWindow();
    const canOut = overviewState.level < view.spans.length - 1;
    const canIn  = overviewState.level > 0;

    const button = (action, content, title, enabled, type) => `
        <button type="button" class="chart-nav__btn chart-nav__btn--${type}${enabled ? '' : ' chart-nav__btn--disabled'}"
            data-nav="${action}" title="${title}" aria-label="${title}" ${enabled ? '' : 'disabled'}>${content}</button>`;

    panel.innerHTML = `
        <div class="chart-nav">
            ${button('back-big',   `&#9664; <span>${view.bigLabel}</span>`,   `Back ${view.bigLabel.toLowerCase()}`,   !win.atStart, 'arrow')}
            ${button('back-small', `&#9664; <span>${view.smallLabel}</span>`, `Back ${view.smallLabel.toLowerCase()}`, !win.atStart, 'arrow')}
            <div class="chart-nav__zoom">
                ${button('zoom-in',  '+',     'Zoom in: show less time',       canIn,  'zoom')}
                ${button('reset',    'Reset', 'Back to the latest dates',      true,   'reset')}
                ${button('zoom-out', '−',     'Zoom out: show more time',      canOut, 'zoom')}
            </div>
            ${button('forward-small', `<span>${view.smallLabel}</span> &#9654;`, `Forward ${view.smallLabel.toLowerCase()}`, !win.atEnd, 'arrow')}
            ${button('forward-big',   `<span>${view.bigLabel}</span> &#9654;`,   `Forward ${view.bigLabel.toLowerCase()}`,   !win.atEnd, 'arrow')}
        </div>`;

    if (!panel.dataset.ready) {
        panel.addEventListener('click', e => {
            const btn = e.target.closest('[data-nav]');
            if (!btn || btn.disabled) return;
            const v   = CHART_VIEWS[overviewState.view];
            const end = getOverviewWindow().end;
            const actions = {
                'back-big':      () => setOverviewEnd(end - v.big),
                'back-small':    () => setOverviewEnd(end - v.small),
                'forward-small': () => setOverviewEnd(end + v.small),
                'forward-big':   () => setOverviewEnd(end + v.big),
                'zoom-in':       () => setOverviewLevel(overviewState.level - 1),
                'zoom-out':      () => setOverviewLevel(overviewState.level + 1),
                'reset':         resetOverview
            };
            actions[btn.dataset.nav]();
        });
        panel.dataset.ready = 'true';
    }
}

// Explains why a line that is switched on may not be showing
function renderChartNote() {
    const win   = getOverviewWindow();
    const start = win.buckets[0].start;
    const end   = win.buckets[win.buckets.length - 1].end;
    const notes = [];

    if (overviewMissing.length) notes.push(`Could not load: ${overviewMissing.join(', ')}.`);

    overviewSeries.filter(s => s.group === 'total' && overviewVisible[s.key] && s.firstDate).forEach(s => {
        if (s.lastDate < start)     notes.push(`${s.name}: data ends ${chartFullDate(s.lastDate)}.`);
        else if (s.firstDate > end) notes.push(`${s.name}: data starts ${chartFullDate(s.firstDate)}.`);
    });

    // The combined sessions line is lower before a website's data starts, so say when it joins
    const allSites = overviewSeries.find(s => s.key === 'total-sessions');
    if (allSites && overviewVisible[allSites.key]) {
        overviewSeries.filter(s => s.group === 'web' && s.firstDate > allSites.firstDate && s.firstDate > start && allSites.firstDate <= end)
            .forEach(s => notes.push(`Website sessions include ${s.name} from ${chartFullDate(s.firstDate)}.`));
    }

    const panel = getChartPanel('chartNote', 'below');
    panel.className = 'rk-chart-note';
    panel.textContent = notes.join(' ');
}

// ============================================================
// 9. TOGGLE PANEL
// ============================================================

function renderCampaignTogglePanel() {
    const panel = document.getElementById('campaignTogglePanel');
    if (!panel) {
        console.warn('⚠️ #campaignTogglePanel not found in DOM');
        return;
    }

    panel.innerHTML = `
        <div class="toggle-panel toggle-panel--overview">
            ${renderToggleGroup('Overview Totals', 'total', null)}
            ${renderToggleGroup('Google Ads Campaigns', 'google', GOOGLE_COLOR)}
            ${renderToggleGroup('Meta Ads Campaigns', 'meta', META_COLOR)}
            ${renderToggleGroup('TV / Radio Stations', 'station', RADIO_COLOR)}
            ${renderToggleGroup('Website Sessions', 'web', WEB_COLOR)}
        </div>`;

    if (!panel.dataset.ready) {
        panel.addEventListener('click', e => {
            const toggle = e.target.closest('[data-series]');
            const clear  = e.target.closest('[data-clear]');
            if (toggle) {
                overviewVisible[toggle.dataset.series] = !overviewVisible[toggle.dataset.series];
            } else if (clear) {
                overviewSeries.filter(s => s.group === clear.dataset.clear).forEach(s => { overviewVisible[s.key] = false; });
            } else {
                return;
            }
            updateToggleButtons();
            renderOverview();
        });
        panel.dataset.ready = 'true';
    }
    updateToggleButtons();
}

function renderToggleGroup(title, group, dotColor) {
    const order = ['total-google', 'total-meta', 'total-ads', 'total-sessions', 'total-leads'];
    const items = overviewSeries.filter(s => s.group === group);
    if (group === 'total') items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    if (items.length === 0) return '';

    const buttons = items.map(s => `
        <button type="button"
            class="toggle-btn${s.historical ? ' toggle-btn--historical' : ''}${s.key === 'total-leads' ? ' toggle-btn--patients' : ''}"
            data-series="${escapeAttr(s.key)}" title="${escapeAttr(s.label || s.name)}">
            ${group === 'total' ? `<span class="toggle-btn__dot" style="background:${s.color}"></span>` : ''}
            ${s.historical ? '⏱ ' : ''}${escapeAttr(s.label || s.name)}
        </button>`).join('');

    return `
        <div class="toggle-group${group === 'total' ? ' toggle-group--totals' : ''}" data-platform="${group}">
            <div class="toggle-group__header">
                ${dotColor ? `<span class="toggle-group__dot" style="background:${dotColor}"></span>` : ''}
                <span class="toggle-group__title">${title}</span>
                ${group === 'total' ? '' : `<button type="button" class="toggle-clear-btn" data-clear="${group}" style="display:none;">Clear All</button>`}
            </div>
            <div class="toggle-group__buttons">${buttons}</div>
        </div>`;
}

function updateToggleButtons() {
    document.querySelectorAll('#campaignTogglePanel [data-series]').forEach(btn => {
        const on = !!overviewVisible[btn.dataset.series];
        btn.classList.toggle('toggle-btn--active', on);
        btn.classList.toggle('toggle-btn--inactive', !on);
        btn.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('#campaignTogglePanel [data-clear]').forEach(btn => {
        const anyOn = overviewSeries.some(s => s.group === btn.dataset.clear && overviewVisible[s.key]);
        btn.style.display = anyOn ? 'inline-flex' : 'none';
    });
}

function escapeAttr(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ============================================================
// 10. LOADING AND ERROR STATES
// ============================================================

function showChartLoading() {
    const container = document.querySelector('#welcomeUnifiedChart');
    if (!container) return;
    container.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;height:450px;color:#999;">
            <div style="text-align:center;">
                <div style="width:50px;height:50px;border:4px solid #f3f3f3;border-top:4px solid #667eea;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 1rem;"></div>
                <p>Loading chart data...</p>
            </div>
        </div>`;
}

function showChartError() {
    const container = document.querySelector('#welcomeUnifiedChart');
    if (!container) return;
    container.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;height:450px;color:#999;">
            <div style="text-align:center;">
                <div style="font-size:3rem;margin-bottom:1rem;">⚠️</div>
                <p>Error loading chart data</p>
                <button onclick="fetchWelcomeChartData()" style="margin-top:1rem;padding:0.5rem 1rem;background:#667eea;color:white;border:none;border-radius:5px;cursor:pointer;">Retry</button>
            </div>
        </div>`;
}

// Spinner animation (also used by other panels)
const spinStyle = document.createElement('style');
spinStyle.textContent = `@keyframes spin { 0%{transform:rotate(0deg)} 100%{transform:rotate(360deg)} }`;
document.head.appendChild(spinStyle);