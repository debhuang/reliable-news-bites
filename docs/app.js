(() => {
  const $ = (id) => document.getElementById(id);
  const els = {
    today: $("today"), updated: $("updated"), tabs: $("tabs"), search: $("search"),
    theme: $("theme"), view: $("view"), notice: $("notice"), sources: $("sources"), content: $("content"),
  };

  const FRONT = "front";
  const FRESH_HOURS = 3;
  let data = null;
  let current = FRONT;

  // ---------- helpers ----------
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ignore */ } },
  };

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (k in node) node[k] = v;
      else node.setAttribute(k, v);
    }
    for (const child of [].concat(children)) if (child != null && child !== false) node.append(child);
    return node;
  }

  function safeHref(url) {
    try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:" ? u.href : "#"; }
    catch { return "#"; }
  }

  function hoursAgo(iso) { return iso ? (Date.now() - new Date(iso).getTime()) / 3.6e6 : Infinity; }

  function timeAgo(iso) {
    if (!iso) return "";
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} hr ago`;
    const days = Math.round(hours / 24);
    return `${days} day${days > 1 ? "s" : ""} ago`;
  }

  // ---------- story pieces ----------
  function kicker(s, { showTime = true, section = null } = {}) {
    const fresh = hoursAgo(s.published) < FRESH_HOURS;
    return el("div", { class: "kicker" }, [
      section && el("span", { class: "section-tag", text: section }),
      el("span", { class: "source", text: s.source }),
      fresh ? el("span", { class: "fresh", text: "New" }) : null,
      showTime && s.published ? el("span", { text: timeAgo(s.published) }) : null,
    ]);
  }

  function headline(s, level = "h3") {
    return el(level, { class: "headline" },
      el("a", { href: safeHref(s.link), target: "_blank", rel: "noopener noreferrer", text: s.title }));
  }

  function card(s, opts = {}) {
    return [
      kicker(s, opts),
      headline(s, opts.level),
      s.summary ? el("p", { class: "dek", text: s.summary }) : null,
    ];
  }

  // Lead story with a few headline-only briefs under it, and a column of stories beside it.
  function topBlock(stories, sideCount, briefCount) {
    const [lead, ...rest] = stories;
    const side = rest.slice(0, sideCount);
    const briefs = rest.slice(sideCount, sideCount + briefCount);
    return el("div", { class: "top" }, [
      el("div", { class: "lead-col" }, [
        el("article", { class: "lead" }, card(lead, { level: "h3" })),
        briefs.length ? el("ul", { class: "briefs", "aria-label": "In brief" }, briefs.map((s) => el("li", {}, [
          kicker(s), headline(s, "h4"),
        ]))) : null,
      ]),
      side.length ? el("ul", { class: "side" }, side.map((s) => el("li", {}, card(s)))) : null,
    ]);
  }

  // ---------- views ----------
  function sectionHead(title, action) {
    return el("header", { class: "section-head" }, [el("h2", { text: title }), action]);
  }

  function renderFront() {
    const sections = data.categories.filter((c) => c.stories.length).map((c) =>
      el("section", { class: "section", "aria-label": c.label }, [
        sectionHead(c.label, c.stories.length > 7
          ? el("button", { type: "button", class: "more", text: `All ${c.stories.length} stories →`, onclick: () => go(c.id) })
          : null),
        topBlock(c.stories, 3, 3),
      ]));
    return sections.length ? sections : [el("p", { class: "empty", text: "No stories today. Check back tomorrow morning." })];
  }

  function renderSection(c) {
    if (!c.stories.length) {
      return [el("section", { class: "section" }, [sectionHead(c.label), el("p", { class: "empty", text: "No stories in this section today." })])];
    }
    const grid = c.stories.slice(8, 14);
    const rest = c.stories.slice(14);
    return [el("section", { class: "section" }, [
      sectionHead(c.label, el("span", { class: "kicker", text: `${c.stories.length} stories` })),
      topBlock(c.stories, 4, 3),
      grid.length ? el("ul", { class: "grid" }, grid.map((s) => el("li", {}, card(s)))) : null,
      rest.length ? el("section", { class: "section" }, [
        sectionHead("More headlines"),
        el("ul", { class: "list" }, rest.map((s) => el("li", {}, [
          el("span", { class: "when", text: timeAgo(s.published) }),
          el("div", {}, card(s, { showTime: false })),
        ]))),
      ]) : null,
    ])];
  }

  function renderSearch(q) {
    const scope = current === FRONT ? data.categories : data.categories.filter((c) => c.id === current);
    const hits = scope.flatMap((c) => c.stories
      .filter((s) => `${s.title} ${s.summary} ${s.source}`.toLowerCase().includes(q))
      .map((s) => ({ s, section: c.label })));
    hits.sort((a, b) => (b.s.published || "").localeCompare(a.s.published || ""));

    const where = current === FRONT ? "all sections" : scope[0].label;
    if (!hits.length) return [el("p", { class: "empty", text: `Nothing in ${where} matches “${q}”.` })];
    return [
      el("p", { class: "results-head", text: `${hits.length} result${hits.length > 1 ? "s" : ""} in ${where}` }),
      el("ul", { class: "list" }, hits.map(({ s, section }) => el("li", {}, [
        el("span", { class: "when", text: timeAgo(s.published) }),
        el("div", {}, card(s, { showTime: false, section: current === FRONT ? section : null })),
      ]))),
    ];
  }

  function render() {
    const q = els.search.value.trim().toLowerCase();
    const cat = data.categories.find((c) => c.id === current);
    els.view.replaceChildren(...(q ? renderSearch(q) : cat ? renderSection(cat) : renderFront()));
  }

  function renderTabs() {
    const tabs = [{ id: FRONT, label: "Front page" }, ...data.categories];
    els.tabs.replaceChildren(...tabs.map((t) => el("button", {
      type: "button", class: "tab", role: "tab",
      "aria-selected": String(t.id === current),
      onclick: () => go(t.id),
    }, [t.label, t.stories ? el("span", { class: "count", text: t.stories.length }) : null])));
  }

  function go(id, { scroll = true } = {}) {
    current = data.categories.some((c) => c.id === id) ? id : FRONT;
    if (location.hash.slice(1) !== current) history.replaceState(null, "", `#${current}`);
    store.set("tab", current);
    renderTabs();
    render();
    if (scroll && window.scrollY > els.content.offsetTop) els.content.scrollIntoView();
  }

  // ---------- theme ----------
  const svg = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const THEMES = [
    { id: "auto", label: "Theme: match system", icon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>') },
    { id: "light", label: "Theme: light", icon: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>') },
    { id: "dark", label: "Theme: dark", icon: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>') },
  ];
  function applyTheme(id) {
    const t = THEMES.find((x) => x.id === id) || THEMES[0];
    if (t.id === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t.id;
    store.set("theme", t.id === "auto" ? null : t.id);
    els.theme.innerHTML = t.icon; // static SVG strings defined above
    els.theme.setAttribute("aria-label", `${t.label} (click to change)`);
    els.theme.title = t.label;
  }
  els.theme.addEventListener("click", () => {
    const now = store.get("theme") || "auto";
    applyTheme(THEMES[(THEMES.findIndex((t) => t.id === now) + 1) % THEMES.length].id);
  });
  applyTheme(store.get("theme") || "auto");

  // ---------- boot ----------
  els.today.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

  let lastFetch = 0;

  function showNotice() {
    const generated = new Date(data.generated_at);
    let msg = "";
    if (!navigator.onLine) {
      msg = "You're offline. Showing the last edition saved on this device.";
    } else if (hoursAgo(data.generated_at) > 36) {
      msg = `These headlines are from ${generated.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}. Today's update hasn't run yet.`;
    } else if (data.failed_feeds?.length) {
      msg = `Couldn't reach today: ${data.failed_feeds.join(", ")}.`;
    }
    els.notice.textContent = msg;
    els.notice.hidden = !msg;
  }

  // first: initial page load. Later calls refresh in place and keep your section and search.
  async function load({ first = false } = {}) {
    try {
      const res = await fetch(`news.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      data = await res.json();
      lastFetch = Date.now();
    } catch {
      if (!first) return; // keep showing what's on screen
      els.updated.textContent = "Couldn't load";
      els.view.replaceChildren(el("p", { class: "empty", text: "Couldn't load today's headlines. Try refreshing in a minute." }));
      return;
    }

    els.updated.textContent = `Updated ${timeAgo(data.generated_at)}`;
    els.updated.title = new Date(data.generated_at).toLocaleString();
    showNotice();

    const sources = [...new Set(data.categories.flatMap((c) => c.stories.map((s) => s.source)))].sort();
    els.sources.textContent = sources.length ? `Today's edition draws on ${sources.length} publisher${sources.length > 1 ? "s" : ""}.` : "";
    els.sources.title = sources.join(", ");

    if (first) go(location.hash.slice(1) || store.get("tab") || FRONT, { scroll: false });
    else { renderTabs(); render(); }
  }

  // An app on a phone's home screen stays open for days; check for a new edition when it comes back.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    els.today.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    if (Date.now() - lastFetch > 10 * 60 * 1000) load();
    else if (data) els.updated.textContent = `Updated ${timeAgo(data.generated_at)}`;
  });
  window.addEventListener("online", () => load());
  window.addEventListener("offline", () => data && showNotice());

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { /* offline mode is optional */ }));
  }

  els.search.addEventListener("input", () => data && render());
  window.addEventListener("hashchange", () => data && go(location.hash.slice(1)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      e.preventDefault(); els.search.focus();
    } else if (e.key === "Escape" && document.activeElement === els.search && els.search.value) {
      els.search.value = ""; render();
    }
  });

  load({ first: true });
})();
