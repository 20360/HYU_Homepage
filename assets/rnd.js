/* R&D 공고 보드 (rnd.html): filters, sorts and renders the calls in window.__FEEDS__,
   which assets/data/rnd-feeds.js sets. That file is written by the lab's collector
   (C:\Users\HYU\grant-board, scheduled task "NREL-RnD-Board"). */
(() => {
  const PAGE = 60;
  const $ = (id) => document.getElementById(id);
  if (!$("rnd-list")) return;
  const state = { src: "all", status: "active", sort: "deadline", q: "", quick: "", limit: PAGE };
  const feeds = window.__FEEDS__ || {};

  try {
    const saved = JSON.parse(localStorage.getItem("grant-board-view") || "{}");
    for (const k of ["src", "status", "sort"]) if (typeof saved[k] === "string") state[k] = saved[k];
  } catch (e) {}
  const remember = () => { try { localStorage.setItem("grant-board-view", JSON.stringify({ src: state.src, status: state.status, sort: state.sort })); } catch (e) {} };

  const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400e3);

  function classify(it, today) {
    if (it.src === "KRIT") return "proj";
    if (it.status === "공지") return "notice";
    if (it.end && it.end < today) return "closed";
    if (it.start && it.start > today) return "pre";
    if (it.status === "마감") return "closed";
    if (it.status === "접수예정") return "pre";
    return "open";
  }

  function allItems() {
    const today = kstToday();
    const out = [];
    for (const f of Object.values(feeds)) for (const it of (f.items || [])) {
      const cls = classify(it, today);
      const left = it.end ? dayDiff(it.end, today) : null;
      const age = it.posted ? dayDiff(today, it.posted) : 999;
      out.push({ ...it, cls, left, age, isNew: cls !== "proj" && age <= 7, soon: cls === "open" && left !== null && left <= 7 });
    }
    return out;
  }

  function matches(it) {
    if (state.src !== "all" && it.src !== state.src) return false;
    if (state.quick === "open" && it.cls !== "open") return false;
    if (state.quick === "soon" && !it.soon) return false;
    if (state.quick === "pre" && it.cls !== "pre") return false;
    if (state.quick === "new" && !it.isNew) return false;
    if (!state.quick) {
      const s = state.status;
      // "active" also shows NRF notices from the last 30 days.
      if (s === "active" && !(it.cls === "open" || it.cls === "pre" || (it.cls === "notice" && it.age <= 30))) return false;
      if (s !== "active" && s !== "all" && it.cls !== s) return false;
    }
    if (state.q) {
      const hay = (it.title + " " + it.org + " " + it.no + " " + it.type).toLowerCase();
      if (!state.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  const rank = { open: 0, pre: 1, notice: 2, closed: 3, proj: 4 };
  function sorter(a, b) {
    if (state.sort === "posted") return (b.posted || "").localeCompare(a.posted || "");
    if (rank[a.cls] !== rank[b.cls]) return rank[a.cls] - rank[b.cls];
    if (a.cls === "open") return (a.end || "9999").localeCompare(b.end || "9999");
    if (a.cls === "pre") return (a.start || "9999").localeCompare(b.start || "9999");
    return (b.end || b.posted || "").localeCompare(a.end || a.posted || "");
  }

  function badge(it) {
    if (it.cls === "proj") return "과제";
    if (it.cls === "notice") return "공지";
    if (it.cls === "closed") return "마감";
    if (it.cls === "pre") return "예정";
    if (it.left === null) return "접수중";
    return it.left === 0 ? "D-day" : "D-" + it.left;
  }

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function render() {
    const items = allItems();
    $("st-open").textContent = items.filter((i) => i.cls === "open").length;
    $("st-soon").textContent = items.filter((i) => i.soon).length;
    $("st-pre").textContent = items.filter((i) => i.cls === "pre").length;
    $("st-new").textContent = items.filter((i) => i.isNew).length;
    document.querySelectorAll("[data-quick]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.quick === state.quick)));
    document.querySelectorAll("#rnd-src button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.src === state.src)));
    $("rnd-status").value = state.status; $("rnd-sort").value = state.sort;
    $("rnd-status").disabled = !!state.quick;

    const srcSave = state.src;
    for (const s of ["all", "IRIS", "NRF", "KEIT", "KRIT"]) { state.src = s; $("n-" + s).textContent = items.filter(matches).length; }
    state.src = srcSave;

    const shown = items.filter(matches).sort(sorter);
    const list = $("rnd-list");
    list.replaceChildren();
    if (!Object.keys(feeds).length) {
      const li = el("li", "rnd-empty"); li.append(el("strong", null, "수집된 공고가 없습니다"), "공고 데이터 파일(assets/data/rnd-feeds.js)을 불러오지 못했습니다.");
      list.append(li);
    } else if (!shown.length) {
      const li = el("li", "rnd-empty"); li.append(el("strong", null, "조건에 맞는 공고가 없습니다"), "검색어를 지우거나 상태를 '모든 상태'로 바꿔 보세요.");
      list.append(li);
    }
    for (const it of shown.slice(0, state.limit)) {
      const li = el("li", "rnd-row s-" + (it.soon ? "soon" : it.cls));
      li.append(el("span", "rnd-dday", badge(it)));
      const mid = el("div");
      const a = el("a", "rnd-title", it.title); a.href = it.url; a.target = "_blank"; a.rel = "noopener";
      const meta = el("div", "rnd-meta");
      if (it.isNew) meta.append(el("span", "new", "신규"));
      for (const t of [it.org, it.no, it.type]) if (t) meta.append(el("span", null, t));
      mid.append(a, meta);
      const right = el("div", "rnd-right");
      right.append(el("span", "rnd-src", it.src));
      const per = (it.start || "") + (it.end ? " ~ " + it.end : "");
      if (per) right.append(el("span", "rnd-period", per));
      li.append(mid, right);
      list.append(li);
    }
    const more = shown.length - state.limit;
    $("rnd-more").hidden = more <= 0;
    $("rnd-more").textContent = "더 보기 (" + more + "건 남음)";

    const sync = $("rnd-sync"); sync.replaceChildren();
    for (const k of ["iris", "nrf", "keit", "krit"]) {
      const f = feeds[k]; if (!f) continue;
      const t = (f.updatedAt || "").replace("T", " ").slice(0, 16);
      sync.append(el("span", f.ok ? "" : "bad", k.toUpperCase() + " " + (f.ok ? t + " 수집" : "수집 실패 (" + t + ")")));
    }
    if (!sync.childNodes.length) sync.textContent = "아직 수집된 데이터가 없습니다";
  }

  $("rnd-src").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; state.src = b.dataset.src; state.limit = PAGE; remember(); render(); });
  document.querySelectorAll("[data-quick]").forEach((b) => b.addEventListener("click", () => { state.quick = state.quick === b.dataset.quick ? "" : b.dataset.quick; state.limit = PAGE; render(); }));
  $("rnd-status").addEventListener("change", (e) => { state.status = e.target.value; state.limit = PAGE; remember(); render(); });
  $("rnd-sort").addEventListener("change", (e) => { state.sort = e.target.value; remember(); render(); });
  let t; $("rnd-q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); state.limit = PAGE; render(); }, 120); });
  $("rnd-more").addEventListener("click", () => { state.limit += PAGE; render(); });

  render();
})();
