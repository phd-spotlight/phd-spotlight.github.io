// Poster carousel: area filters, prev/next buttons and an abstract dialog.
// Without JavaScript the posters remain a scrollable list with <details> abstracts.
(function () {
  const section = document.getElementById("posters");
  if (!section) return;

  const track = section.querySelector(".poster-track");
  const cards = Array.from(track.querySelectorAll(".poster-card"));
  const prev = section.querySelector(".carousel-prev");
  const next = section.querySelector(".carousel-next");
  const status = section.querySelector(".carousel-status");
  const filters = section.querySelector(".poster-filters");
  const modal = document.querySelector(".poster-modal");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  document.documentElement.classList.add("js");
  prev.hidden = next.hidden = false;

  const visibleCards = () => cards.filter((c) => !c.hidden);
  let openPoster = null; // set once the dialog is ready
  const behavior = () => (reduceMotion.matches ? "auto" : "smooth");

  // ---------- Area filters ----------
  const counts = new Map();
  cards.forEach((c) =>
    c.dataset.areas.split("|").forEach((a) => counts.set(a, (counts.get(a) || 0) + 1))
  );
  // Only areas shared by at least two posters, to keep the filter row short.
  const areas = ["All", ...Array.from(counts.keys())
    .filter((a) => counts.get(a) > 1)
    .sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b))];
  areas.forEach((area) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "poster-filter";
    b.dataset.area = area;
    b.setAttribute("aria-pressed", area === "All" ? "true" : "false");
    b.innerHTML = `${area} <span>${area === "All" ? cards.length : counts.get(area)}</span>`;
    filters.appendChild(b);
  });
  filters.hidden = false;
  filters.addEventListener("click", (ev) => {
    const b = ev.target.closest(".poster-filter");
    if (!b) return;
    filters.querySelectorAll(".poster-filter").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    const area = b.dataset.area;
    cards.forEach((c) => (c.hidden = area !== "All" && !c.dataset.areas.split("|").includes(area)));
    track.scrollTo({ left: 0, behavior: "auto" });
    update();
  });

  // ---------- Carousel ----------
  function step() {
    const v = visibleCards();
    if (v.length < 2) return track.clientWidth;
    return v[1].offsetLeft - v[0].offsetLeft;
  }
  function update() {
    const v = visibleCards();
    const maxScroll = track.scrollWidth - track.clientWidth;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= maxScroll - 2;
    if (!v.length) { status.textContent = ""; return; }
    const s = step();
    const first = Math.min(v.length - 1, Math.round(track.scrollLeft / s));
    const shown = perPage();
    const last = Math.min(v.length, first + shown);
    status.textContent = first + 1 === last ? `${last} of ${v.length}` : `${first + 1}–${last} of ${v.length}`;
  }
  // Number of cards that fit entirely in the visible part of the track.
  function perPage() {
    const v = visibleCards();
    if (!v.length) return 1;
    const s = step();
    const pad = parseFloat(getComputedStyle(track).paddingLeft);
    return Math.max(1, Math.floor((track.clientWidth - pad + s - v[0].offsetWidth + 1) / s));
  }
  function page(dir) {
    track.scrollBy({ left: dir * perPage() * step(), behavior: behavior() });
  }
  prev.addEventListener("click", () => page(-1));
  next.addEventListener("click", () => page(1));
  let raf = 0;
  track.addEventListener("scroll", () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(update);
  });
  window.addEventListener("resize", update);
  update();

  // ---------- Hero poster stand ----------
  const stand = document.querySelector(".stand");
  if (stand) {
    const frame = stand.querySelector(".stand-frame");
    const imgs = Array.from(frame.querySelectorAll("img"));
    const presenter = stand.querySelector(".stand-presenter");
    const title = stand.querySelector(".stand-title");
    const shows = cards.filter((c) => c.querySelector(".poster-thumb img"));
    const srcOf = (c) => c.querySelector(".poster-thumb img").getAttribute("src");
    let i = 0;
    let paused = false;
    let timer = 0;

    function show(n) {
      i = (n + shows.length) % shows.length;
      const card = shows[i];
      const front = imgs.find((im) => im.classList.contains("is-active"));
      const back = imgs.find((im) => im !== front);
      const swap = () => {
        back.hidden = false;
        back.classList.add("is-active");
        front.classList.remove("is-active");
        stand.classList.add("is-changing");
        setTimeout(() => {
          presenter.textContent = card.querySelector(".poster-presenter").textContent;
          title.textContent = card.querySelector(".poster-title").textContent;
          stand.classList.remove("is-changing");
        }, 350);
      };
      back.onload = swap;
      back.src = srcOf(card);
      if (back.complete && back.naturalWidth) { back.onload = null; swap(); }
      // warm the cache for the next poster
      new Image().src = srcOf(shows[(i + 1) % shows.length]);
    }
    function schedule() {
      clearTimeout(timer);
      if (paused || reduceMotion.matches || document.hidden) return;
      timer = setTimeout(() => { show(i + 1); schedule(); }, 4500);
    }
    const pause = (v) => () => { paused = v; schedule(); };
    stand.addEventListener("mouseenter", pause(true));
    stand.addEventListener("mouseleave", pause(false));
    stand.addEventListener("focusin", pause(true));
    stand.addEventListener("focusout", pause(false));
    document.addEventListener("visibilitychange", schedule);
    reduceMotion.addEventListener("change", schedule);

    frame.setAttribute("aria-label", "Read the abstract of the poster on show");
    frame.addEventListener("click", (ev) => {
      if (!openPoster || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      openPoster(shows[i], frame);
    });
    schedule();
  }

  // ---------- Dialog ----------
  if (!modal || typeof modal.showModal !== "function") return;
  const m = {
    img: modal.querySelector(".poster-modal-image img"),
    imgLink: modal.querySelector(".poster-modal-image"),
    title: modal.querySelector("#poster-modal-title"),
    presenter: modal.querySelector(".poster-modal-presenter"),
    authors: modal.querySelector(".poster-modal-authors"),
    contact: modal.querySelector(".poster-modal-contact"),
    tags: modal.querySelector(".poster-tags"),
    abstract: modal.querySelector(".poster-abstract"),
    pdf: modal.querySelector(".poster-modal-pdf"),
    prev: modal.querySelector(".poster-modal-prev"),
    next: modal.querySelector(".poster-modal-next"),
  };
  let current = null;
  let origin = null; // element that opened the dialog from outside the carousel

  function open(card) {
    current = card;
    const thumb = card.querySelector(".poster-thumb img");
    const pdf = card.querySelector(".poster-pdf");
    const authors = card.querySelector(".poster-authors");
    modal.classList.toggle("no-image", !thumb);
    if (thumb) {
      m.img.src = thumb.getAttribute("src");
      m.img.alt = thumb.alt;
      m.imgLink.href = pdf.getAttribute("href");
    } else {
      m.img.removeAttribute("src");
      m.imgLink.removeAttribute("href");
    }
    m.title.textContent = card.querySelector(".poster-title").textContent;
    m.presenter.textContent = card.querySelector(".poster-presenter").textContent;
    m.authors.textContent = authors ? authors.textContent : "";
    m.authors.hidden = !authors;
    const mail = card.querySelector(".poster-contact a");
    m.contact.hidden = !mail;
    if (mail) {
      const link = m.contact.querySelector("a");
      link.href = mail.getAttribute("href");
      link.textContent = mail.textContent;
    }
    m.tags.innerHTML = card.querySelector(".poster-tags").innerHTML;
    m.abstract.innerHTML = card.querySelector(".poster-abstract").innerHTML;
    m.pdf.hidden = !pdf;
    if (pdf) m.pdf.href = pdf.getAttribute("href");
    const v = visibleCards();
    const i = v.indexOf(card);
    m.prev.disabled = i <= 0;
    m.next.disabled = i === v.length - 1;
    modal.querySelector(".poster-modal-text").scrollTop = 0;
    if (!modal.open) modal.showModal();
    history.replaceState(null, "", "#" + card.id);
    if (!origin) card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: behavior() });
  }
  openPoster = (card, from) => { origin = from; open(card); };
  function move(dir) {
    const v = visibleCards();
    const i = v.indexOf(current) + dir;
    if (i >= 0 && i < v.length) open(v[i]);
  }

  track.addEventListener("click", (ev) => {
    const card = ev.target.closest(".poster-card");
    if (!card || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    open(card);
  });
  // Make whole cards reachable by keyboard.
  cards.forEach((c) => {
    const target = c.querySelector(".poster-thumb");
    if (target.tagName !== "A") {
      target.tabIndex = 0;
      target.setAttribute("role", "button");
      target.setAttribute("aria-label", "Read the abstract: " + c.querySelector(".poster-title").textContent);
    }
    target.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(c); }
    });
  });

  m.prev.addEventListener("click", () => move(-1));
  m.next.addEventListener("click", () => move(1));
  modal.querySelector(".poster-modal-close").addEventListener("click", () => modal.close());
  modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.close(); });
  modal.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft") move(-1);
    if (ev.key === "ArrowRight") move(1);
  });
  modal.addEventListener("close", () => {
    history.replaceState(null, "", location.pathname + location.search);
    if (origin) origin.focus({ preventScroll: true });
    else if (current) (current.querySelector(".poster-thumb") || track).focus({ preventScroll: true });
    origin = null;
  });

  // Open a poster shared as https://…/#poster-name-surname
  const fromHash = location.hash && document.getElementById(location.hash.slice(1));
  if (fromHash && fromHash.classList.contains("poster-card")) {
    section.scrollIntoView();
    open(fromHash);
  }
})();
