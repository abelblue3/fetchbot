/* =========================================================================
   Shared site behaviour. Edit SITE and PAGES below; every page picks them up.
   ========================================================================= */
document.documentElement.classList.add("js");

const SITE = {
  name: "FetchBot", // TODO: final project name
  course: "EECS C106A / 206A · Fall 2026",
  // The robot's code (ROS 2 workspace). The team works on servo-backup, and the vision
  // submodule there is pinned to corey-hsv-improvements. Switch both to main once merged.
  repo: "https://github.com/pitothepi/eecs-206-final-project-ws/tree/servo-backup",
  repoBlob: "https://github.com/pitothepi/eecs-206-final-project-ws/blob/servo-backup/",
  visionRepo: "https://github.com/gloli3/autonomous_mobile_manipulation/tree/corey-hsv-improvements",
  visionBlob: "https://github.com/gloli3/autonomous_mobile_manipulation/blob/corey-hsv-improvements/",
  upstreamArm: "https://github.com/legalaspro/so101-ros-physical-ai",
  websiteRepo: "https://github.com/abelblue3/fetchbot",
  slides: "materials.html#presentation",
  team: ["Abel Cisneros", "Charles (Chase) Ballentine", "Gloria Li", "Corey Won"],
};

// Order here = order in the nav and the prev/next pager: the 7 sections the course report requires.
const PAGES = [
  { href: "index.html", label: "Home" },
  { href: "design.html", label: "Design" },
  { href: "implementation.html", label: "Implementation" },
  { href: "results.html", label: "Results" },
  { href: "conclusion.html", label: "Conclusion" },
  { href: "team.html", label: "Team" },
  { href: "materials.html", label: "Materials" },
];
// Sub-pages that aren't in the nav: they highlight their parent and link back to it.
const SUBPAGES = { "simulation.html": "implementation.html" };

const LIBS = {
  katexCss: "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.css",
  katexJs: "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js",
  katexAuto: "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/contrib/auto-render.min.js",
  prismCss: "https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/themes/prism-tomorrow.min.css",
  prismJs: "https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/prism.min.js",
  prismLangs: ["python", "bash", "yaml"].map(
    (l) => `https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/components/prism-${l}.min.js`
  ),
};

const BRAND_SVG = `<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="17" width="18" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="28" r="2.4" fill="#c8ff2e"/><circle cx="17" cy="28" r="2.4" fill="#c8ff2e"/><path d="M15 17 L19 9 L27 11 L28 17" fill="none" stroke="#c8ff2e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 17 l0 4 M30 17 l0 4" stroke="#c8ff2e" stroke-width="2" stroke-linecap="round"/></svg>`;

const Site = (window.Site = {});

function currentPage() {
  const file = location.pathname.split("/").pop();
  return file === "" ? "index.html" : file;
}

/* ---------- nav + footer ---------- */
function renderChrome() {
  const page = currentPage();
  const parent = SUBPAGES[page];
  const here = parent || page;
  const nav = document.getElementById("site-nav");
  if (nav) {
    nav.className = "site-nav";
    nav.innerHTML = `
      <div class="container">
        <a class="brand" href="index.html">${BRAND_SVG}<span>${SITE.name}</span></a>
        <button class="nav-toggle" aria-label="Menu" aria-expanded="false" aria-controls="nav-links"><span></span><span></span><span></span></button>
        <ul class="nav-links" id="nav-links">
          ${PAGES.map(
            (p) => `<li><a href="${p.href}"${p.href === here ? ' aria-current="page"' : ""}>${p.label}</a></li>`
          ).join("")}
        </ul>
      </div>`;
    const toggle = nav.querySelector(".nav-toggle");
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
    });
    nav.querySelectorAll(".nav-links a").forEach((a) =>
      a.addEventListener("click", () => nav.classList.remove("open"))
    );
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.className = "site-footer";
    footer.innerHTML = `
      <div class="container footer-grid">
        <div>
          <p><strong>${SITE.name}</strong>: autonomous mobile manipulation with a TurtleBot3 and SO-101 arm.</p>
          <p class="muted">${SITE.course} · ${SITE.team.join(", ")}</p>
        </div>
        <ul class="footer-links">
          ${PAGES.map((p) => `<li><a href="${p.href}">${p.label}</a></li>`).join("")}
          <li><a href="${SITE.repo}">Robot code ↗</a></li>
          <li><a href="${SITE.websiteRepo}">Website source ↗</a></li>
          <li><a href="#top">Back to top ↑</a></li>
        </ul>
      </div>`;
  }

  // prev / next pager
  const pager = document.getElementById("pager");
  if (pager) {
    pager.className = "pager";
    if (parent) {
      const p = PAGES.find((x) => x.href === parent);
      pager.innerHTML = `<a class="prev" href="${p.href}"><small>← Back to</small><span>${p.label}</span></a>`;
    } else {
      const i = PAGES.findIndex((p) => p.href === here);
      const prev = PAGES[i - 1];
      const next = PAGES[i + 1];
      pager.innerHTML =
        (prev ? `<a class="prev" href="${prev.href}"><small>← Previous</small><span>${prev.label}</span></a>` : "") +
        (next ? `<a class="next" href="${next.href}"><small>Next →</small><span>${next.label}</span></a>` : "");
    }
  }

  document.querySelectorAll("[data-site]").forEach((el) => {
    const key = el.dataset.site;
    if (el.tagName === "A") el.href = SITE[key];
    else el.textContent = SITE[key];
  });

  // <a data-code="mobile_manipulation/…"> → file on GitHub (workspace repo);
  // <a data-code="vision:block_perception/…"> → file in the vision repo
  document.querySelectorAll("a[data-code]").forEach((a) => {
    const spec = a.dataset.code;
    a.href = spec.startsWith("vision:") ? SITE.visionBlob + spec.slice(7) : SITE.repoBlob + spec;
  });
}

/* ---------- media slots (see media.js) ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function renderMedia() {
  const MEDIA = window.MEDIA || {};
  document.querySelectorAll("[data-media]").forEach((slot) => {
    const m = MEDIA[slot.dataset.media];
    const caption = slot.dataset.caption || (m && m.title) || "";
    const vertical = m && m.vertical;
    let inner;
    if (!m || m.kind === "none") {
      const todo = (m && m.todo) || `video slot "${slot.dataset.media}"`;
      inner = `<div class="placeholder" data-todo="${esc(todo)}"></div>`;
    } else if (m.kind === "youtube") {
      inner = `<iframe src="https://www.youtube-nocookie.com/embed/${esc(m.id)}?rel=0" title="${esc(m.title || "Video")}" loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    } else if (m.kind === "drive") {
      // Google Drive video shared as "anyone with the link"
      inner = `<iframe src="https://drive.google.com/file/d/${esc(m.id)}/preview" title="${esc(m.title || "Video")}" loading="lazy"
        allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    } else if (m.kind === "mp4") {
      inner = `<video controls playsinline preload="metadata" src="${esc(m.src)}"${m.poster ? ` poster="${esc(m.poster)}"` : ""}></video>`;
    }
    const badge = m && m.placeholder
      ? `<a class="media-credit" href="${esc(m.creditUrl || "#")}" target="_blank" rel="noopener">Placeholder video from ${esc(m.credit || "another team")}</a>`
      : "";
    slot.classList.add("media");
    if (vertical) slot.classList.add("vertical");
    slot.innerHTML = `<div class="media-frame">${badge}${inner}</div>${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}`;
  });

  const heroBg = document.querySelector(".hero-bg");
  const loop = MEDIA.heroLoop;
  if (heroBg && loop && loop.kind === "mp4" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    heroBg.insertAdjacentHTML("afterbegin", `<video autoplay muted loop playsinline src="${esc(loop.src)}"></video>`);
  }
}

/* ---------- tabs ([data-tabs] container with .tab buttons + .tab-panel) ---------- */
function initTabs() {
  document.querySelectorAll("[data-tabs]").forEach((root) => {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        const n = tabs[(i + d + tabs.length) % tabs.length];
        n.focus();
        select(n);
      });
    });
    select(tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0]);
  });
}

/* ---------- scroll reveal + counters ---------- */
function initReveal() {
  const els = document.querySelectorAll(".reveal");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) {
    els.forEach((el) => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { rootMargin: "0px 0px -8% 0px" }
  );
  els.forEach((el) => io.observe(el));
}

/* ---------- copy buttons on code blocks ---------- */
function initCopy() {
  document.querySelectorAll(".code-block").forEach((block) => {
    const pre = block.querySelector("pre");
    if (!pre) return;
    const btn = document.createElement("button");
    btn.className = "copy-btn";
    btn.type = "button";
    btn.textContent = "Copy";
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(pre.innerText);
        btn.textContent = "Copied";
      } catch {
        btn.textContent = "Select + Ctrl+C";
      }
      setTimeout(() => (btn.textContent = "Copy"), 1600);
    });
    block.appendChild(btn);
  });
}

/* ---------- lazy-load KaTeX / Prism only on pages that need them ---------- */
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = res;
    s.onerror = rej;
    document.head.appendChild(s);
  });
}
function loadCss(href) {
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  document.head.appendChild(l);
}

async function initLibs() {
  if (document.body.hasAttribute("data-math")) {
    loadCss(LIBS.katexCss);
    try {
      await loadScript(LIBS.katexJs);
      await loadScript(LIBS.katexAuto);
      window.renderMathInElement(document.body, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\[", right: "\\]", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
        ],
        ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "canvas"],
        throwOnError: false,
      });
    } catch (e) {
      console.warn("KaTeX failed to load (offline?)", e);
    }
  }
  if (document.querySelector('code[class*="language-"]')) {
    loadCss(LIBS.prismCss);
    window.Prism = window.Prism || {};
    window.Prism.manual = true;
    try {
      await loadScript(LIBS.prismJs);
      await Promise.all(LIBS.prismLangs.map(loadScript));
      window.Prism.highlightAll();
    } catch (e) {
      console.warn("Prism failed to load (offline?)", e);
    }
  }
}

/* ---------- helpers shared by the canvas widgets ---------- */
Site.css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Sizes a canvas to its CSS box at device-pixel resolution and calls draw(ctx, w, h)
// on every resize. Returns { redraw }.
Site.canvas = function (canvas, draw) {
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    w = r.width;
    h = r.height;
    draw(ctx, w, h);
  };
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener("resize", resize);
  resize();
  return { redraw: () => w && draw(ctx, w, h) };
};

Site.pointer = (canvas, e) => {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};

// Binds an <input type=range> to an <output> and a callback.
Site.slider = function (id, onInput, fmt = (v) => v) {
  const input = document.getElementById(id);
  const out = document.querySelector(`output[for="${id}"]`);
  const update = () => {
    const v = parseFloat(input.value);
    if (out) out.textContent = fmt(v);
    onInput(v);
  };
  input.addEventListener("input", update);
  update();
  return input;
};

/* ---------- 3D model: the TODO overlay stays until the .glb actually loads ---------- */
function initModelViewer() {
  document.querySelectorAll(".model-wrap").forEach((wrap) => {
    const mv = wrap.querySelector("model-viewer");
    const fallback = wrap.querySelector(".placeholder, .model-fallback");
    if (mv && fallback) mv.addEventListener("load", () => (fallback.hidden = true));
  });
}

/* ---------- slide viewer ([data-slides]: image prefix; data-titles: "|"-separated) ---------- */
function initSlides() {
  document.querySelectorAll("[data-slides]").forEach((root) => {
    const prefix = root.dataset.slides;
    const titles = (root.dataset.titles || "").split("|");
    const img = root.querySelector("img");
    const count = root.querySelector(".slides-count");
    const n = titles.length;
    const src = (i) => `${prefix}${String(i + 1).padStart(2, "0")}.jpg`;
    let i = 0;
    const show = (k) => {
      i = (k + n) % n;
      img.src = src(i);
      img.alt = `Slide ${i + 1}: ${titles[i]}`;
      count.textContent = `${i + 1} / ${n}`;
      new Image().src = src((i + 1) % n); // preload the next one
    };
    root.querySelectorAll("[data-slide-step]").forEach((b) =>
      b.addEventListener("click", () => show(i + Number(b.dataset.slideStep))));
    root.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { show(i + 1); e.preventDefault(); }
      if (e.key === "ArrowLeft") { show(i - 1); e.preventDefault(); }
    });
  });
}

renderChrome();
renderMedia();
initSlides();
initTabs();
initReveal();
initCopy();
initModelViewer();
initLibs();
