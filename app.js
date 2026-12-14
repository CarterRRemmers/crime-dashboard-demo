/* Crime & Calls for Service Dashboard – portfolio demo (fictitious data)
   Plain JavaScript, no libraries. Data comes from data.js (window.DASH_DATA),
   which build_data.py generates from the monthly case report workbook. */
(function () {
  "use strict";

  const DATA = window.DASH_DATA;
  if (!DATA) {
    document.getElementById("dataBadge").textContent = "Data file missing – run build_data.py";
    return;
  }

  // ------------------------------------------------------------------ setup
  const MAX_SELECTED = 8;
  const SERIES_VARS = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6", "--s7", "--s8"];
  const MONTHS = DATA.months;
  const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  const LATEST_YEAR = DATA.latestYear;
  const LATEST_MONTH = DATA.latestMonth;          // 1-12
  const PARTIAL = LATEST_MONTH < 12;

  // Popular quick picks (matched by label, first match wins)
  const QUICK_PICKS = [
    ["Total Calls For Service", "Calls for service"],
    ["Total Accidents Reported", "Accidents"],
    ["Thefts (Including Shoplifting)", "Thefts"],
    ["Domestic Assaults", "Domestic assaults"],
    ["Driving while Intoxicated (Total)", "DUI / DWI arrests"],
    ["Total Adult Arrests", "Adult arrests"],
    ["Total Juvenile Arrests", "Juvenile arrests"],
    ["Speeding", "Speeding"],
  ];

  // Extra words people search for
  const SYNONYMS = {
    dui: ["intoxicated", "dwi"], dwi: ["intoxicated", "dui"], drunk: ["intoxicated", "drunk", "alcohol"],
    crash: ["accident"], crashes: ["accident"], wreck: ["accident"], accident: ["accident"],
    stealing: ["theft", "shoplifting"], stolen: ["stolen", "theft"], robbery: ["robber"],
    shoplifting: ["shoplift", "theft"], vandalism: ["vandal"], drugs: ["drug", "controlled", "mari"],
    marijuana: ["mari", "cannabis"], weed: ["mari", "cannabis"], dog: ["dog", "animal"],
    gun: ["gun", "firearm", "weapon"], guns: ["gun", "firearm", "weapon"], noise: ["noise", "loud", "barking"],
    calls: ["call"], ticket: ["ticket", "citation"], tickets: ["ticket", "citation"],
    speeding: ["speed"], assault: ["assault"], dv: ["domestic"], kids: ["juvenile", "child", "minor"],
  };

  const items = DATA.items;
  const byId = new Map(items.map((it) => [it.id, it]));
  const groupOrder = new Map(DATA.groups.map((g, i) => [g.name, i]));

  // Display names: "Parent › Label", plus context when the name is ambiguous
  (function buildNames() {
    const noTotal = (s) => s.replace(/\s*\(total\)\s*$/i, "");
    const base = (it) => (it.parent ? noTotal(it.parent) + " › " + it.label : noTotal(it.label));
    const counts = new Map();
    items.forEach((it) => { const b = base(it).toLowerCase(); counts.set(b, (counts.get(b) || 0) + 1); });
    items.forEach((it) => {
      const b = base(it);
      it.shortName = b;
      it.path = it.group + " › " + it.section;
      if (counts.get(b.toLowerCase()) > 1) {
        const ctx = /arrests$/i.test(it.group) && /arrests$/i.test(it.section)
          ? it.group.replace(/ Arrests$/, "") + " " + it.section.toLowerCase()
          : it.section;
        it.name = b + " (" + ctx + ")";
      } else {
        it.name = b;
      }
      it.searchText = [it.label, it.parent || "", it.section, it.group].join(" ").toLowerCase();
    });
  })();

  // ------------------------------------------------------------------ state
  const state = {
    ids: [],                 // selected item ids, in selection order
    slots: new Map(),        // id -> color slot (0-7); colour follows the item
    view: "month",
    year: LATEST_YEAR,
    chart: "line",
    combine: false,
  };

  function assignSlot(id) {
    if (state.slots.has(id)) return;
    const used = new Set(state.ids.filter((x) => x !== id).map((x) => state.slots.get(x)));
    let s = 0;
    while (used.has(s) && s < SERIES_VARS.length - 1) s++;
    state.slots.set(id, s);
  }

  function readHash() {
    const p = new URLSearchParams(location.hash.replace(/^#/, ""));
    const ids = (p.get("items") || "").split(",").filter((id) => byId.has(id)).slice(0, MAX_SELECTED);
    state.ids = ids.length ? ids : [DATA.defaultItem];
    state.slots = new Map();
    state.ids.forEach((id, i) => state.slots.set(id, i));
    state.view = p.get("view") === "year" ? "year" : "month";
    const y = parseInt(p.get("year"), 10);
    state.year = DATA.monthlyYears.includes(y) ? y : LATEST_YEAR;
    state.chart = p.get("chart") === "bar" ? "bar" : "line";
    state.combine = p.get("combine") === "1";
  }

  function writeHash() {
    const p = new URLSearchParams();
    p.set("items", state.ids.join(","));
    p.set("view", state.view);
    if (state.view === "month") p.set("year", state.year);
    p.set("chart", state.chart);
    if (state.combine) p.set("combine", "1");
    const h = "#" + p.toString();
    if (location.hash !== h) history.replaceState(null, "", h);
  }

  // ------------------------------------------------------------------ helpers
  const $ = (id) => document.getElementById(id);
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "style") n.style.cssText = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(String(k)));
    return n;
  }
  const SVGNS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, text) {
    const n = document.createElementNS(SVGNS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
    if (text != null) n.textContent = text;
    return n;
  }
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const colorOf = (id) => cssVar(SERIES_VARS[state.slots.get(id) ?? 0]);

  const nfInt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const nfMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const nfMoney2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function fmt(v, unit, precise) {
    if (v == null || Number.isNaN(v)) return "—";
    if (unit === "$") return precise ? nfMoney2.format(v) : nfMoney.format(v);
    if (unit === "%") return nf1.format(v * 100) + "%";
    return Number.isInteger(v) ? nfInt.format(v) : nf2.format(v);
  }
  function fmtAvg(v, unit) {
    if (v == null) return "—";
    if (unit === "%") return nf1.format(v * 100) + "%";
    return unit === "$" ? nfMoney.format(v) : nf1.format(v);
  }
  function fmtAxis(v, unit, max) {
    if (unit === "%") return nfInt.format(v * 100) + "%";
    const pre = unit === "$" ? "$" : "";
    if (max >= 10000) {
      if (Math.abs(v) >= 1e6) return pre + nf1.format(v / 1e6) + "M";
      if (Math.abs(v) >= 1e3) return pre + nf1.format(v / 1e3) + "K";
    }
    return pre + nf2.format(v);
  }
  const sum = (arr) => {
    const vals = arr.filter((v) => v != null);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100 : null;
  };
  const mean = (arr) => {
    const vals = arr.filter((v) => v != null);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 1e4) / 1e4 : null;
  };
  function pctChange(now, before) {
    if (now == null || before == null || before === 0) return null;
    return (now - before) / before;
  }
  function deltaNode(now, before, label) {
    const p = pctChange(now, before);
    if (p == null) return null;
    const up = p > 0.0005, down = p < -0.0005;
    const arrow = up ? "▲" : down ? "▼" : "■";
    const txt = up || down ? Math.abs(p * 100).toFixed(Math.abs(p) < 0.1 ? 1 : 0) + "% " + (up ? "higher" : "lower") : "No change";
    return el("span", null, el("span", { class: "delta" }, el("span", { class: "arrow", "aria-hidden": "true" }, arrow), " " + txt), " " + label);
  }

  // Monthly values for an item in a year (array of 12, nulls for unreported)
  function monthValues(it, year) {
    const arr = it.monthly && it.monthly[String(year)];
    if (!arr) return null;
    return arr.map((v, i) => (year === LATEST_YEAR && i >= LATEST_MONTH ? null : v));
  }
  function annualValue(it, year) {
    const v = it.annual ? it.annual[String(year)] : undefined;
    return v == null ? null : v;
  }
  const isPartialYear = (y) => y === LATEST_YEAR && PARTIAL;
  const monthRange = (n) => (n >= 12 ? "" : n === 1 ? MONTHS[0] : MONTHS[0] + "–" + MONTHS[n - 1]);
  const ytdLabel = (y) => (isPartialYear(y) ? y + " (" + monthRange(LATEST_MONTH) + ")" : String(y));

  function selectedItems() { return state.ids.map((id) => byId.get(id)).filter(Boolean); }
  function unitOf(list) {
    const units = new Set(list.map((it) => it.unit || ""));
    return units.size === 1 ? [...units][0] : "mixed";
  }
  // Percentages / averages: their yearly figure is an average, and they can't be added up
  const isAvg = (it) => it.agg === "avg";
  function canCombine(list) { return list.length >= 2 && unitOf(list) !== "mixed" && !list.some(isAvg); }
  // Items recorded for only one year (e.g. newly tracked in 2026): a yearly chart
  // would be a single dot, so they are shown month by month only.
  const recordedYears = (it) => Object.keys(it.annual || {}).filter((y) => it.annual[y] != null);
  const monthOnly = (it) => recordedYears(it).length <= 1 && Object.keys(it.monthly || {}).length > 0;
  const yearViewAllowed = (list) => !list.length || !list.every(monthOnly);
  function overlaps(list) {
    // True if a selection mixes a parent/total with its own parts (double counting)
    const names = new Set(list.map((it) => it.group + "|" + it.section + "|" + it.label));
    if (list.some((it) => it.parent && names.has(it.group + "|" + it.section + "|" + it.parent))) return true;
    return list.some((t) => t.isTotal && list.some((o) => o !== t && o.group === t.group &&
      (o.section === t.section || /^all arrests$/i.test(t.section) || /calls for service/i.test(t.section))));
  }

  // ------------------------------------------------------------------ selection
  function toggle(id, on) {
    const has = state.ids.includes(id);
    if (on === undefined) on = !has;
    if (on && !has) {
      if (state.ids.length >= MAX_SELECTED) {
        showLimit("You can compare up to " + MAX_SELECTED + " items at once. Remove one to add another.");
        render(); // resync checkboxes
        return false;
      }
      state.ids.push(id);
      assignSlot(id);
    } else if (!on && has) {
      state.ids = state.ids.filter((x) => x !== id);
      state.slots.delete(id);
    }
    hideLimit();
    render();
    return true;
  }
  let limitTimer;
  function showLimit(msg) {
    const m = $("limitMsg"); m.textContent = msg; m.hidden = false;
    clearTimeout(limitTimer); limitTimer = setTimeout(hideLimit, 6000);
  }
  function hideLimit() { $("limitMsg").hidden = true; }

  // ------------------------------------------------------------------ sidebar
  function itemRow(it, opts = {}) {
    const cb = el("input", { type: "checkbox", "data-id": it.id });
    cb.addEventListener("change", () => toggle(it.id, cb.checked));
    const text = opts.highlight ? highlight(opts.text || it.label, opts.highlight) : document.createTextNode(opts.text || it.label);
    const label = el("label", { class: "item-row" }, cb,
      el("span", null, text,
        opts.path ? el("span", { class: "result-path", text: opts.path }) : null));
    return label;
  }

  function buildBrowse() {
    const tree = $("browseTree");
    tree.textContent = "";
    for (const g of DATA.groups) {
      const gDet = el("details", { class: "grp", "data-group": g.name },
        el("summary", null, el("span", { text: g.name }), el("span", { class: "count", "data-count-group": g.name })));
      for (const s of g.sections) {
        const ul = el("ul", { class: "items" });
        for (const id of s.items) {
          const it = byId.get(id);
          const li = el("li", { class: it.parent ? "child" : null }, itemRow(it));
          if (it.isTotal) li.querySelector("span").append(el("span", { class: "total-tag", text: "total" }));
          ul.append(li);
        }
        const sDet = el("details", { class: "sec" },
          el("summary", null, el("span", { text: s.name }), el("span", { class: "count", "data-count-section": g.name + "|" + s.name })),
          ul);
        gDet.append(sDet);
      }
      tree.append(gDet);
    }
    // quick picks
    const q = $("quickPicks");
    q.textContent = "";
    for (const [label, text] of QUICK_PICKS) {
      const it = items.find((x) => x.label.toLowerCase() === label.toLowerCase());
      if (!it) continue;
      q.append(el("button", { type: "button", class: "quick-btn", "data-id": it.id, "aria-pressed": "false", text,
        title: it.name + " — " + it.path, onclick: () => toggle(it.id) }));
    }
  }

  function syncSidebar() {
    const sel = new Set(state.ids);
    document.querySelectorAll('input[type="checkbox"][data-id]').forEach((cb) => { cb.checked = sel.has(cb.dataset.id); });
    document.querySelectorAll(".quick-btn").forEach((b) => b.setAttribute("aria-pressed", sel.has(b.dataset.id)));
    const gCount = new Map(), sCount = new Map();
    for (const it of selectedItems()) {
      gCount.set(it.group, (gCount.get(it.group) || 0) + 1);
      const k = it.group + "|" + it.section;
      sCount.set(k, (sCount.get(k) || 0) + 1);
    }
    document.querySelectorAll("[data-count-group]").forEach((n) => { n.textContent = gCount.get(n.dataset.countGroup) || ""; });
    document.querySelectorAll("[data-count-section]").forEach((n) => { n.textContent = sCount.get(n.dataset.countSection) || ""; });
  }

  // search
  function tokens(q) { return q.toLowerCase().replace(/[^a-z0-9&/\- ]+/g, " ").split(/\s+/).filter(Boolean); }
  function highlight(text, toks) {
    const frag = document.createDocumentFragment();
    const lower = text.toLowerCase();
    const marks = [];
    toks.forEach((t) => {
      let i = lower.indexOf(t);
      while (t && i !== -1) { marks.push([i, i + t.length]); i = lower.indexOf(t, i + t.length); }
    });
    marks.sort((a, b) => a[0] - b[0]);
    let pos = 0;
    for (const [a, b] of marks) {
      if (a < pos) continue;
      frag.append(text.slice(pos, a), el("mark", { text: text.slice(a, b) }));
      pos = b;
    }
    frag.append(text.slice(pos));
    return frag;
  }
  function search(q) {
    const toks = tokens(q);
    if (!toks.length) return { toks, results: [] };
    const alts = toks.map((t) => [t, ...(SYNONYMS[t] || [])]);
    const results = [];
    for (const it of items) {
      if (!alts.every((a) => a.some((t) => it.searchText.includes(t)))) continue;
      const lab = (it.parent ? it.parent + " " : "") + it.label;
      const l = lab.toLowerCase();
      let score = 3;
      if (alts.every((a) => a.some((t) => l.includes(t)))) score = 1;
      if (l.startsWith(toks[0]) || it.label.toLowerCase().startsWith(toks[0])) score = 0;
      if (score > 0 && alts.every((a) => a.some((t) => it.section.toLowerCase().includes(t)))) score = 2;
      results.push({ it, score });
    }
    results.sort((a, b) => a.score - b.score || (groupOrder.get(a.it.group) - groupOrder.get(b.it.group)));
    return { toks: alts.flat(), results };
  }
  function renderSearch() {
    const q = $("search").value.trim();
    const box = $("searchResults");
    $("browse").hidden = !!q;
    box.hidden = !q;
    if (!q) return;
    const { toks, results } = search(q);
    box.textContent = "";
    if (!results.length) {
      box.append(el("p", { class: "result-meta", text: "No matches for “" + q + "”. Try a shorter word, or browse the categories." }),
        el("button", { type: "button", class: "link-btn", text: "Browse categories", onclick: clearSearch }));
      return;
    }
    const shown = results.slice(0, 50);
    box.append(el("p", { class: "result-meta", text: results.length + (results.length === 1 ? " match" : " matches") +
      (results.length > shown.length ? " (showing first " + shown.length + ")" : "") }));
    const ul = el("ul");
    for (const { it } of shown) {
      ul.append(el("li", null, itemRow(it, { text: it.shortName, highlight: toks, path: it.path })));
    }
    box.append(ul);
    syncSidebar();
  }
  function clearSearch() { $("search").value = ""; renderSearch(); $("search").focus(); }

  // ------------------------------------------------------------------ series model
  function buildSeries() {
    const list = selectedItems();
    let series;
    if (state.view === "month") {
      const xs = MONTHS.map((m, i) => ({ key: i, label: m, long: MONTHS_LONG[i] + " " + state.year }));
      series = list.map((it) => ({ id: it.id, it, name: it.name, unit: it.unit || "", color: colorOf(it.id),
        values: monthValues(it, state.year) || new Array(12).fill(null), hasData: !!monthValues(it, state.year) }));
      return finish(series, xs, list);
    }
    // yearly: contiguous range covering the selected items' data
    let minY = Infinity, maxY = -Infinity;
    for (const it of list) for (const [y, v] of Object.entries(it.annual || {})) {
      if (v == null) continue;
      minY = Math.min(minY, +y); maxY = Math.max(maxY, +y);
    }
    if (!isFinite(minY)) { minY = maxY = LATEST_YEAR; }
    const xs = [];
    for (let y = minY; y <= maxY; y++) xs.push({ key: y, label: String(y), long: ytdLabel(y), partial: isPartialYear(y) });
    series = list.map((it) => ({ id: it.id, it, name: it.name, unit: it.unit || "", color: colorOf(it.id),
      values: xs.map((x) => annualValue(it, x.key)), hasData: xs.some((x) => annualValue(it, x.key) != null) }));
    return finish(series, xs, list);

    function finish(series, xs, list) {
      if (state.combine && canCombine(list)) {
        const values = xs.map((_, i) => sum(series.map((s) => s.values[i])));
        series = [{ id: "__combined", name: "Combined total", unit: unitOf(list), color: cssVar("--s1"),
          values, hasData: values.some((v) => v != null), combined: true }];
      }
      return { series, xs };
    }
  }

  // ------------------------------------------------------------------ render: chips & controls
  function renderChips() {
    const box = $("chips");
    box.textContent = "";
    const list = selectedItems();
    if (!list.length) {
      box.append(el("span", { class: "empty", text: "Nothing selected yet — search or browse on the left to pick a crime or call type." }));
    }
    for (const it of list) {
      box.append(el("span", { class: "chip", title: it.name + " — " + it.path },
        el("span", { class: "key", style: "background:" + colorOf(it.id) }),
        el("span", { class: "chip-label", text: it.name }),
        el("button", { type: "button", "aria-label": "Remove " + it.name, onclick: () => toggle(it.id, false) },
          (() => { const s = svg("svg", { viewBox: "0 0 16 16", width: 14, height: 14, "aria-hidden": "true" });
            s.append(svg("path", { d: "M4 4l8 8M12 4l-8 8", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" })); return s; })())));
    }
    $("clearAll").hidden = list.length === 0;
  }

  function renderControls() {
    const list = selectedItems();
    const yearOk = yearViewAllowed(list);
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === state.view));
    const yb = document.querySelector('[data-view="year"]');
    yb.disabled = !yearOk;
    const only = yearOk ? "" : (recordedYears(list[0])[0] || LATEST_YEAR);
    yb.title = yearOk ? "" : (list.length > 1 ? "These items are" : "This item is") + " only recorded for " + only + ", so it's shown by month.";
    $("viewNote").hidden = yearOk;
    $("viewNote").textContent = yearOk ? "" : "Only " + only + " is recorded" + (list.length > 1 ? " for these items" : "") + ", so it's shown by month.";
    document.querySelectorAll("[data-chart]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.chart === state.chart));
    $("yearWrap").hidden = state.view !== "month";
    $("yearSelect").value = String(state.year);
    const ok = canCombine(list);
    const cb = $("combine");
    cb.disabled = !ok;
    cb.checked = state.combine && ok;
    $("combineWrap").classList.toggle("disabled", !ok);
    $("combineWrap").title = ok ? "" : list.length < 2 ? "Select two or more items to combine them"
      : list.some(isAvg) ? "Percentages and averages can't be added together"
      : "Dollar amounts and counts can't be added together";
  }

  // ------------------------------------------------------------------ render: tiles
  function renderTiles() {
    const box = $("tiles");
    box.textContent = "";
    const list = selectedItems();
    if (!list.length) {
      box.append(el("div", { class: "empty-tile", text: "Totals will appear here once you pick something to look at." }));
      return;
    }
    const tiles = [];
    const unit = unitOf(list);
    const combinedOk = canCombine(list) && state.combine;
    if (combinedOk) tiles.push(makeTile(null, list, unit, true));
    list.forEach((it) => tiles.push(makeTile(it, [it], it.unit || "", false)));
    if (tiles.length === 1 || combinedOk) tiles[0].classList.add("hero");
    box.append(...tiles);
  }

  function makeTile(it, list, unit, combined) {
    const color = combined ? cssVar("--brand-teal") : colorOf(it.id);
    const tile = el("article", { class: "tile", style: "--tile-color:" + color });
    const name = combined ? "Combined total (" + list.length + " items)" : it.name;
    tile.append(el("span", { class: "t-name", text: name, title: combined ? list.map((x) => x.name).join(", ") : it.path }));
    const stats = el("div", { class: "t-stats" });

    if (state.view === "month") {
      const y = state.year;
      const monthly = list.map((x) => monthValues(x, y));
      if (monthly.every((m) => !m)) {
        // no monthly breakdown: fall back to yearly figure
        const v = sum(list.map((x) => annualValue(x, y)));
        tile.append(el("div", { class: "t-value", text: fmt(v, unit) }),
          el("div", { class: "t-period", text: ytdLabel(y) + " total" }));
        stats.append(el("span", { text: "No monthly breakdown is recorded for this item." }));
      } else {
        const per = MONTHS.map((_, i) => sum(monthly.map((m) => (m ? m[i] : null))));
        const avgItem = list.some(isAvg);          // percentage/average: never summed
        const agg = avgItem ? mean : sum;
        const total = agg(per);
        const n = per.filter((v) => v != null).length;
        const partial = isPartialYear(y) ? " (" + monthRange(LATEST_MONTH) + ")" : "";
        tile.append(el("div", { class: "t-value", text: fmt(total, unit) }),
          el("div", { class: "t-period", text: avgItem ? y + " monthly average" + partial
            : (isPartialYear(y) ? y + " so far" + partial : y + " total") }));
        if (n) {
          let pi = 0; per.forEach((v, i) => { if (v != null && v > (per[pi] ?? -Infinity)) pi = i; });
          if (!avgItem) stats.append(el("span", null, "Monthly average ", el("strong", { text: fmtAvg(total / n, unit) })));
          stats.append(el("span", null, "Highest month ", el("strong", { text: MONTHS_LONG[pi] + " (" + fmt(per[pi], unit) + ")" })));
          if (avgItem) {
            let lo = 0; per.forEach((v, i) => { if (v != null && v < (per[lo] ?? Infinity)) lo = i; });
            stats.append(el("span", null, "Lowest month ", el("strong", { text: MONTHS_LONG[lo] + " (" + fmt(per[lo], unit) + ")" })));
          }
        }
        // compare with the same months of the previous year when we have them
        const prevM = list.map((x) => monthValues(x, y - 1));
        if (prevM.some(Boolean)) {
          const prevTotal = agg(MONTHS.map((_, i) => (per[i] == null ? null : sum(prevM.map((m) => (m ? m[i] : null))))));
          const d = deltaNode(total, prevTotal, "than " + (isPartialYear(y) ? "the same months of " : "") + (y - 1));
          if (d) stats.append(d);
        }
      }
    } else {
      const years = [...new Set(list.flatMap((x) => Object.keys(x.annual || {}).filter((k) => x.annual[k] != null).map(Number)))].sort();
      const latest = years.length ? years[years.length - 1] : LATEST_YEAR;
      const v = sum(list.map((x) => annualValue(x, latest)));
      const avgItem = list.some(isAvg);
      tile.append(el("div", { class: "t-value", text: fmt(v, unit) }),
        el("div", { class: "t-period", text: avgItem ? latest + " average" + (isPartialYear(latest) ? " (" + monthRange(LATEST_MONTH) + ")" : "")
          : isPartialYear(latest) ? latest + " so far (" + monthRange(LATEST_MONTH) + ")" : latest + " total" }));
      const prev = sum(list.map((x) => annualValue(x, latest - 1)));
      if (prev != null) {
        if (isPartialYear(latest) && !avgItem) {
          stats.append(el("span", null, (latest - 1) + " full year ", el("strong", { text: fmt(prev, unit) })));
        } else {
          const d = deltaNode(v, prev, "than " + (latest - 1));
          if (d) stats.append(d);
        }
      }
      // five-year average of complete years before the latest
      const avgYears = years.filter((y) => y < latest && !isPartialYear(y)).slice(-5);
      if (avgYears.length >= 3) {
        const vals = avgYears.map((y) => sum(list.map((x) => annualValue(x, y)))).filter((x) => x != null);
        if (vals.length) stats.append(el("span", null, avgYears.length + "-year average (" + avgYears[0] + "–" + avgYears[avgYears.length - 1] + ") ",
          el("strong", { text: fmtAvg(vals.reduce((a, b) => a + b, 0) / vals.length, unit) })));
      }
      if (years.length === 1) stats.append(el("span", { text: "Earlier years aren't recorded for this item." }));
    }
    if (combined && overlaps(list)) stats.append(el("span", { text: "Note: your selection includes a total and some of its parts, so some calls are counted twice." }));
    if (stats.childNodes.length) tile.append(stats);
    return tile;
  }

  // ------------------------------------------------------------------ render: chart
  function niceScale(max, fractional) {
    if (!(max > 0)) return { max: 1, step: 0.25, ticks: [0, 0.25, 0.5, 0.75, 1] };
    const rough = max / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(rough)));
    const n = rough / pow;
    let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
    if (max <= 4 && step < 1 && !fractional) step = 1;   // counts: whole-number ticks
    const top = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return { max: top, step, ticks };
  }

  let chartCtx = null;

  function renderChart() {
    const box = $("chartBox");
    const tooltip = $("tooltip");
    box.querySelectorAll("svg, .chart-empty").forEach((n) => n.remove());
    tooltip.hidden = true;
    const legend = $("legend");
    legend.textContent = "";

    const list = selectedItems();
    const { series, xs } = buildSeries();
    // titles
    const title = state.view === "month" ? "Month by month, " + state.year : "Year by year";
    $("chartTitle").textContent = title;
    let sub = "";
    if (state.view === "month" && isPartialYear(state.year)) sub = "Reported through " + MONTHS_LONG[LATEST_MONTH - 1] + " " + state.year + ".";
    if (state.view === "year") {
      if (xs.some((x) => x.partial)) sub = LATEST_YEAR + " is year-to-date (" + monthRange(LATEST_MONTH) + "), so it is shown with a hollow point" + (state.chart === "bar" ? " / lighter bar" : "") + ".";
      const gaps = xs.filter((x, i) => series.every((s) => s.values[i] == null)).map((x) => x.key);
      if (gaps.length) sub += (sub ? " " : "") + "No figures were recorded for " + listYears(gaps) + ".";
    }
    $("chartSub").textContent = sub;

    if (!list.length) {
      box.append(el("div", { class: "chart-empty", text: "Pick a crime or call type on the left to draw its chart." }));
      chartCtx = null; return;
    }
    if (!series.some((s) => s.hasData)) {
      box.append(el("div", { class: "chart-empty", text: state.view === "month"
        ? "There's no monthly breakdown for this selection in " + state.year + "." + (yearViewAllowed(list) ? " Try “By year”." : " Pick another year above.")
        : "No yearly figures are recorded for this selection." }));
      chartCtx = null; return;
    }

    // legend (2+ series)
    if (series.length >= 2) {
      for (const s of series) {
        legend.append(el("span", { class: "legend-item" },
          el("span", { class: state.chart === "line" ? "key-line" : "key-rect",
            style: (state.chart === "line" ? "border-color:" : "background:") + s.color }),
          el("span", { text: s.name })));
      }
    }

    const W = Math.max(300, box.clientWidth);
    const narrow = W < 560;
    const H = narrow ? 260 : 340;
    const unit = unitOf(series.map((s) => ({ unit: s.unit })));
    const maxV = Math.max(0, ...series.flatMap((s) => s.values.filter((v) => v != null)));
    const scale = niceScale(maxV, series.some((s) => s.it && isAvg(s.it)));
    const tickLabels = scale.ticks.map((t) => fmtAxis(t, unit === "$" || unit === "%" ? unit : "", scale.max));
    const left = Math.max(...tickLabels.map((t) => t.length)) * 7 + 14;
    const right = state.chart === "line" && series.length <= 4 ? 44 : 14;
    const top = 14, bottom = 30;
    const pw = W - left - right, ph = H - top - bottom;
    const band = pw / xs.length;
    const xc = (i) => left + band * (i + 0.5);
    const y = (v) => top + ph - (v / scale.max) * ph;

    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", tabindex: "0",
      "aria-label": title + ". " + series.map((s) => s.name).join(", ") + ". Use the left and right arrow keys to read values; the full numbers are in the data table below." });

    // grid + y ticks
    scale.ticks.forEach((t, i) => {
      const yy = Math.round(y(t)) + 0.5;
      root.append(svg("line", { x1: left, x2: W - right, y1: yy, y2: yy, class: i === 0 ? "base-line" : "grid-line" }));
      root.append(svg("text", { x: left - 8, y: yy + 4, "text-anchor": "end", class: "axis-text" }, tickLabels[i]));
    });
    // x labels
    const every = state.view === "year" ? Math.max(1, Math.ceil(36 / band)) : (band < 26 ? 2 : 1);
    xs.forEach((x, i) => {
      if (i % every !== 0 && i !== xs.length - 1) return;
      if (i === xs.length - 1 && i % every !== 0 && band * (i % every) < 30) return;
      let lab = x.label;
      if (state.view === "year" && band < 34) lab = "’" + String(x.key).slice(2);
      if (x.partial) lab += "*";
      root.append(svg("text", { x: xc(i), y: H - 10, "text-anchor": "middle", class: "axis-text" }, lab));
    });

    const hoverLayer = svg("g");
    root.append(hoverLayer);
    const marks = svg("g");
    root.append(marks);
    const partialIdx = xs.findIndex((x) => x.partial);

    if (state.chart === "line") {
      for (const s of series) {
        // segments split at gaps; the segment into a partial year is dashed
        let d = "", dashed = "";
        let prev = null;
        s.values.forEach((v, i) => {
          if (v == null) { prev = null; return; }
          const px = xc(i).toFixed(1), py = y(v).toFixed(1);
          if (prev == null) d += `M${px},${py}`;
          else if (i === partialIdx) dashed += `M${xc(prev).toFixed(1)},${y(s.values[prev]).toFixed(1)}L${px},${py}`;
          else d += `L${px},${py}`;
          prev = i;
        });
        marks.append(svg("path", { d, class: "series-line", stroke: s.color }));
        if (dashed) marks.append(svg("path", { d: dashed, class: "series-line", stroke: s.color, "stroke-dasharray": "5 4" }));
        s.dots = s.values.map((v, i) => {
          if (v == null) return null;
          const partial = i === partialIdx;
          const c = svg("circle", { cx: xc(i), cy: y(v), r: 4, class: "dot",
            fill: partial ? cssVar("--surface") : s.color, stroke: partial ? s.color : null });
          marks.append(c);
          return c;
        });
      }
      // end value labels (<= 4 series), skipping ones that would collide
      if (series.length <= 4) {
        const placed = [];
        series.map((s) => {
          let li = -1; s.values.forEach((v, i) => { if (v != null) li = i; });
          return li < 0 ? null : { s, li, yy: y(s.values[li]) };
        }).filter(Boolean).sort((a, b) => a.yy - b.yy).forEach((p) => {
          if (placed.some((q) => Math.abs(q - p.yy) < 14)) return;
          placed.push(p.yy);
          marks.append(svg("text", { x: xc(p.li) + 8, y: p.yy + 4, class: "end-label" }, fmtAxis(p.s.values[p.li], p.s.unit, 1e9 > p.s.values[p.li] && p.s.values[p.li] >= 1e5 ? 1e5 : 0)));
        });
      }
    } else {
      const n = series.length;
      const gap = 2;
      const barW = Math.max(3, Math.min(24, (band * 0.78 - gap * (n - 1)) / n));
      const groupW = n * barW + gap * (n - 1);
      series.forEach((s, si) => {
        s.bars = s.values.map((v, i) => {
          if (v == null || v <= 0) return null;
          const x0 = xc(i) - groupW / 2 + si * (barW + gap);
          const y0 = y(v), y1 = y(0);
          const r = Math.min(4, barW / 2, y1 - y0);
          const d = `M${x0},${y1}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + barW - r}Q${x0 + barW},${y0} ${x0 + barW},${y0 + r}V${y1}Z`;
          const p = svg("path", { d, fill: s.color, opacity: i === partialIdx ? 0.5 : 1 });
          marks.append(p);
          return p;
        });
      });
      // value on the cap: single series, when there's room
      if (n === 1 && band >= 30) {
        series[0].values.forEach((v, i) => {
          if (v == null) return;
          marks.append(svg("text", { x: xc(i), y: y(v) - 6, "text-anchor": "middle", class: "cap-label" },
            fmtAxis(v, series[0].unit, v >= 1e4 ? 1e4 : 0)));
        });
      }
    }

    // hover / keyboard layer
    const cross = svg("line", { class: "crosshair", y1: top, y2: top + ph, visibility: "hidden" });
    const bandRect = svg("rect", { class: "hover-band", y: top, height: ph, width: band, visibility: "hidden", rx: 6 });
    hoverLayer.append(state.chart === "line" ? cross : bandRect);
    const hit = svg("rect", { x: left, y: top, width: pw, height: ph + bottom, fill: "transparent" });
    root.append(hit);

    chartCtx = { series, xs, xc, band, left, top, ph, root, cross, bandRect, idx: -1, W };
    const showAt = (i, px, py) => showTooltip(i, px, py);
    hit.addEventListener("pointermove", (e) => {
      const r = root.getBoundingClientRect();
      const sx = (e.clientX - r.left) * (W / r.width);
      const i = Math.max(0, Math.min(xs.length - 1, Math.floor((sx - left) / band)));
      showAt(i, e.clientX - box.getBoundingClientRect().left, e.clientY - box.getBoundingClientRect().top);
    });
    hit.addEventListener("pointerleave", hideTooltip);
    root.addEventListener("keydown", (e) => {
      if (!chartCtx) return;
      let i = chartCtx.idx;
      if (e.key === "ArrowRight") i = Math.min(xs.length - 1, i + 1);
      else if (e.key === "ArrowLeft") i = i < 0 ? xs.length - 1 : Math.max(0, i - 1);
      else if (e.key === "Home") i = 0;
      else if (e.key === "End") i = xs.length - 1;
      else if (e.key === "Escape") { hideTooltip(); return; }
      else return;
      e.preventDefault();
      const r = root.getBoundingClientRect(), b = box.getBoundingClientRect();
      showAt(i, (xc(i) / W) * r.width + (r.left - b.left), top + 20);
    });
    root.addEventListener("blur", hideTooltip);
    box.prepend(root);
  }

  function listYears(ys) {
    // 2007, 2008, 2009, 2010, 2013 -> "2007–2010 and 2013"
    const parts = [];
    for (let i = 0; i < ys.length; i++) {
      let j = i;
      while (j + 1 < ys.length && ys[j + 1] === ys[j] + 1) j++;
      parts.push(i === j ? String(ys[i]) : ys[i] + "–" + ys[j]);
      i = j;
    }
    return parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];
  }

  function showTooltip(i, px, py) {
    const c = chartCtx;
    if (!c) return;
    const tooltip = $("tooltip");
    if (c.idx !== i) {
      // un-highlight previous
      c.series.forEach((s) => {
        if (s.dots && s.dots[c.idx]) s.dots[c.idx].setAttribute("r", 4);
        if (s.bars && s.bars[c.idx]) s.bars[c.idx].style.filter = "";
      });
      c.idx = i;
      c.series.forEach((s) => {
        if (s.dots && s.dots[i]) s.dots[i].setAttribute("r", 6);
        if (s.bars && s.bars[i]) s.bars[i].style.filter = "brightness(1.12)";
      });
      const x = c.xc(i);
      c.cross.setAttribute("x1", x); c.cross.setAttribute("x2", x); c.cross.setAttribute("visibility", "visible");
      c.bandRect.setAttribute("x", x - c.band / 2); c.bandRect.setAttribute("visibility", "visible");

      tooltip.textContent = "";
      const xinfo = c.xs[i];
      tooltip.append(el("div", { class: "tt-head", text: state.view === "month" ? xinfo.long : xinfo.long }));
      for (const s of c.series) {
        tooltip.append(el("div", { class: "tt-row" },
          el("span", { class: "tt-key", style: "border-color:" + s.color }),
          el("span", { class: "tt-val", text: s.values[i] == null ? "—" : fmt(s.values[i], s.unit, true) }),
          el("span", { class: "tt-name", text: s.name })));
      }
      if (c.series.some((s) => s.values[i] == null)) {
        tooltip.append(el("div", { class: "tt-note", text: "— means not reported" + (state.view === "month" && state.year === LATEST_YEAR && i >= LATEST_MONTH ? " yet" : "") + "." }));
      }
    }
    tooltip.hidden = false;
    const box = $("chartBox");
    const bw = box.clientWidth, tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    let left = px + 16;
    if (left + tw > bw) left = px - tw - 16;
    if (left < 0) left = Math.max(0, bw - tw);
    let top = py - th / 2;
    top = Math.max(0, Math.min(top, box.clientHeight - th));
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  }
  function hideTooltip() {
    const c = chartCtx;
    $("tooltip").hidden = true;
    if (!c) return;
    c.series.forEach((s) => {
      if (s.dots && s.dots[c.idx]) s.dots[c.idx].setAttribute("r", 4);
      if (s.bars && s.bars[c.idx]) s.bars[c.idx].style.filter = "";
    });
    c.idx = -1;
    c.cross.setAttribute("visibility", "hidden");
    c.bandRect.setAttribute("visibility", "hidden");
  }

  // ------------------------------------------------------------------ render: table
  function tableModel() {
    const list = selectedItems();
    const { xs } = buildSeries();
    const cols = state.view === "month" ? xs.map((x) => x.label) : xs.map((x) => x.label + (x.partial ? "*" : ""));
    const rows = list.map((it) => {
      const vals = state.view === "month"
        ? (monthValues(it, state.year) || new Array(12).fill(null))
        : xs.map((x) => annualValue(it, x.key));
      return { it, name: it.name, unit: it.unit || "", vals, avg: isAvg(it),
        total: state.view === "month" ? (monthValues(it, state.year) ? (isAvg(it) ? mean(vals) : sum(vals)) : annualValue(it, state.year)) : null };
    });
    let combined = null;
    if (state.combine && canCombine(list)) {
      const vals = cols.map((_, i) => sum(rows.map((r) => r.vals[i])));
      combined = { name: "Combined total", unit: unitOf(list), vals, total: state.view === "month" ? sum(rows.map((r) => r.total)) : null };
    }
    // in yearly view, drop years where nothing is recorded
    let keep = cols.map((_, i) => rows.some((r) => r.vals[i] != null));
    if (state.view === "month") keep = cols.map(() => true);
    return { cols, rows, combined, keep, showTotal: state.view === "month" };
  }

  function renderTable() {
    const t = $("dataTable");
    t.textContent = "";
    const m = tableModel();
    $("tableTitle").textContent = state.view === "month" ? "Data table, " + state.year : "Data table, by year";
    if (!m.rows.length) {
      t.append(el("tbody", null, el("tr", null, el("td", { text: "Nothing selected." }))));
      return;
    }
    const head = el("tr", null, el("th", { scope: "col", text: "Item" }));
    m.cols.forEach((c, i) => { if (m.keep[i]) head.append(el("th", { scope: "col", text: c })); });
    const allAvg = m.rows.every((r) => r.avg), anyAvg = m.rows.some((r) => r.avg);
    if (m.showTotal) head.append(el("th", { scope: "col", class: "total",
      text: allAvg ? "Average" : (isPartialYear(state.year) ? "Total so far" : "Total") + (anyAvg ? " / average" : "") }));
    const tbody = el("tbody");
    const addRow = (r, cls) => {
      const tr = el("tr", { class: cls });
      tr.append(el("th", { scope: "row", style: "font-size:inherit;text-transform:none;letter-spacing:0;color:inherit;font-weight:inherit;background:var(--surface)" },
        el("span", { class: "row-name" }, r.it ? el("span", { class: "key", style: "background:" + colorOf(r.it.id) }) : null, r.name)));
      r.vals.forEach((v, i) => { if (m.keep[i]) tr.append(el("td", { class: v == null ? "na" : null, text: fmt(v, r.unit, true) })); });
      if (m.showTotal) tr.append(el("td", { class: "total", text: fmt(r.total, r.unit, true) }));
      tbody.append(tr);
    };
    m.rows.forEach((r) => addRow(r));
    if (m.combined && m.rows.length > 1) addRow(m.combined, "combined");
    t.append(el("thead", null, head), tbody);
    if (state.view === "year" && m.cols.some((c) => c.endsWith("*"))) {
      t.append(el("caption", { style: "caption-side:bottom;text-align:left;padding-top:8px;color:var(--ink-2);font-size:12.5px",
        text: "* " + LATEST_YEAR + " is year-to-date (" + monthRange(LATEST_MONTH) + ")." }));
    }
  }

  function downloadCsv() {
    const m = tableModel();
    if (!m.rows.length) return;
    const esc = (v) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const header = ["Item", "Category"];
    m.cols.forEach((c, i) => { if (m.keep[i]) header.push(c); });
    if (m.showTotal) header.push(m.rows.every((r) => r.avg) ? "Average" : m.rows.some((r) => r.avg) ? "Total / average" : "Total");
    const lines = [header.map(esc).join(",")];
    const add = (r, cat) => {
      const row = [r.name, cat];
      r.vals.forEach((v, i) => { if (m.keep[i]) row.push(v == null ? "" : v); });
      if (m.showTotal) row.push(r.total == null ? "" : r.total);
      lines.push(row.map(esc).join(","));
    };
    m.rows.forEach((r) => add(r, r.it.path));
    if (m.combined && m.rows.length > 1) add(m.combined, "");
    lines.push("");
    lines.push(esc("Source: fictitious demonstration data, not real crime statistics. Data through " + MONTHS_LONG[LATEST_MONTH - 1] + " " + LATEST_YEAR + "."));
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = el("a", { href: URL.createObjectURL(blob),
      download: "PCPD demo " + (state.view === "month" ? "monthly " + state.year : "yearly") + " data.csv" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------------ main render
  function render() {
    // drop combine if it no longer applies
    if (state.combine && !canCombine(selectedItems())) state.combine = false;
    // one-year-only selections are shown by month
    if (state.view === "year" && !yearViewAllowed(selectedItems())) state.view = "month";
    renderChips();
    renderControls();
    renderTiles();
    renderChart();
    renderTable();
    syncSidebar();
    writeHash();
  }

  function init() {
    readHash();
    $("dataBadge").textContent = "Data through " + MONTHS_LONG[LATEST_MONTH - 1] + " " + LATEST_YEAR;
    const ys = $("yearSelect");
    DATA.monthlyYears.slice().reverse().forEach((y) => ys.append(el("option", { value: y, text: y })));
    if (DATA.monthlyYears.length < 2) ys.disabled = true;

    // footer
    const allYears = DATA.years;
    const gaps = [];
    for (let y = allYears[0]; y <= allYears[allYears.length - 1]; y++) if (!allYears.includes(y)) gaps.push(y);
    const f = $("footerText");
    f.append(
      el("p", { text: "Demo dashboard: every figure here is fictitious and generated for a portfolio. Figures run through " +
        MONTHS_LONG[LATEST_MONTH - 1] + " " + LATEST_YEAR + "; " + LATEST_YEAR + " totals are year-to-date until the year is complete." }),
      el("p", { text: "Yearly history covers " + allYears[0] + "–" + allYears[allYears.length - 1] +
        (gaps.length ? " (no figures were recorded for " + listYears(gaps) + ")" : "") +
        ". Month-by-month detail is available for " + DATA.monthlyYears.join(", ") + "." }),
      el("p", { text: "Last updated " + DATA.generated + "." }));

    buildBrowse();

    // events
    $("search").addEventListener("input", renderSearch);
    $("search").addEventListener("keydown", (e) => {
      if (e.key === "Escape") { clearSearch(); }
      if (e.key === "Enter") {
        e.preventDefault();
        const first = $("searchResults").querySelector('input[type="checkbox"]');
        if (first) { toggle(first.dataset.id, true); }
      }
      if (e.key === "ArrowDown") {
        const first = $("searchResults").querySelector('input[type="checkbox"]');
        if (first) { e.preventDefault(); first.focus(); }
      }
    });
    $("clearAll").addEventListener("click", () => { state.ids = []; state.slots.clear(); state.combine = false; hideLimit(); render(); });
    document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { state.view = b.dataset.view; render(); }));
    document.querySelectorAll("[data-chart]").forEach((b) => b.addEventListener("click", () => { state.chart = b.dataset.chart; render(); }));
    ys.addEventListener("change", () => { state.year = parseInt(ys.value, 10); render(); });
    $("combine").addEventListener("change", (e) => { state.combine = e.target.checked; render(); });
    $("downloadCsv").addEventListener("click", downloadCsv);
    window.addEventListener("hashchange", () => { readHash(); render(); });

    let rt;
    let lastW = $("chartBox").clientWidth;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => { const w = $("chartBox").clientWidth; if (w !== lastW) { lastW = w; renderChart(); } }, 120);
    });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", render);

    // open the group of the first selected item so people see where it lives
    const first = selectedItems()[0];
    if (first && window.matchMedia("(min-width: 1001px)").matches) {
      const g = document.querySelector('.grp[data-group="' + CSS.escape(first.group) + '"]');
      if (g) g.open = true;
    }
    render();
  }

  init();
})();
