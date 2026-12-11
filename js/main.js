/* Bee — portfolio
   Page routing (Home / Work / About / Case study), the h1 typewriter, the Bangkok clock
   and the scroll-driven journey timeline. Plain ES5-ish script with no dependencies, so
   the site still works if the 3D scene in lanyard.js fails to load. */

/* Page routing (Home / Work / About / Case) + typewriter + the scroll-driven journey timeline.
   Plain script so the site still works if the 3D scene fails to load. */
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hero = document.querySelector('.hero');
  var work = document.getElementById('work-view');
  var about = document.getElementById('about-view');
  var cs = document.getElementById('case-view');

  // Every panel below is required. Bail out rather than throw half way through
  // and leave the page in a state where nothing is visible.
  if (!hero || !work || !about || !cs) return;

  /* ---------- clock ---------- */
  var clock = document.getElementById('clock');
  function tick() {
    if (!clock) return;
    var t;
    try {
      t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    } catch (e) { t = new Date().toTimeString().slice(0, 5); }
    clock.innerHTML = '<span class="city">BKK</span> ' + t;
  }
  tick(); setInterval(tick, 20000);

  /* ---------- Home, Work and About sit side by side on a track that slides sideways ---------- */
  var hs = document.createElement('div');
  hs.className = 'hscroll'; hs.id = 'hscroll';
  var track = document.createElement('div'); track.className = 'htrack'; hs.appendChild(track);
  hero.parentNode.insertBefore(hs, hero);
  var panels = [hero, work, about].map(function (sec) {
    var p = document.createElement('div'); p.className = 'hpanel'; track.appendChild(p); p.appendChild(sec); return p;
  });
  // case studies live outside the track and take over the screen
  var caseEls = Array.prototype.slice.call(document.querySelectorAll('section.case'));
  caseEls.forEach(function (el) { document.body.appendChild(el); });

  var PAGES = ['', 'work', 'about'];
  var cur = 0;

  function place(i, animate) {
    track.classList.toggle('anim', !!animate && !reduce);
    track.style.transform = 'translate3d(' + (-i * 100) + 'vw, 0, 0)';
  }
  function goPanel(i, smooth) {
    i = Math.max(0, Math.min(2, i));
    var changed = i !== cur;
    if (changed) panels[i].scrollTop = 0;
    cur = i; place(i, smooth);
    panels.forEach(function (p, j) {
      p.setAttribute('aria-hidden', j === i ? 'false' : 'true');
      if (j === i) p.removeAttribute('inert'); else p.setAttribute('inert', '');
    });
    if (changed) requestAnimationFrame(update);
  }

  hs.addEventListener('scroll', function () { hs.scrollLeft = 0; hs.scrollTop = 0; });

  var CASES = { 'hybrid-chunking': cs };
  var cafe = document.getElementById('case-view-cafe');
  if (cafe) CASES['coffee-corner'] = cafe;
  var firstRoute = true;

  function route() {
    var page = (location.hash || '').replace('#', '');
    var caseEl = CASES[page];

    if (caseEl) {
      hs.hidden = true;
      Object.keys(CASES).forEach(function (k) { CASES[k].hidden = CASES[k] !== caseEl; });
      document.body.style.overflow = 'auto';
      document.body.style.height = 'auto';
      window.scrollTo(0, 0);
      markNav('work');
      firstRoute = false;
      return;
    }

    hs.hidden = false;
    Object.keys(CASES).forEach(function (k) { CASES[k].hidden = true; });
    document.body.style.overflow = 'hidden';
    document.body.style.height = '100%';

    var i = PAGES.indexOf(page);
    if (i < 0) i = 0;
    work.hidden = false; about.hidden = false;
    goPanel(i, !firstRoute);
    markNav(PAGES[i] || 'home');
    firstRoute = false;
  }

  /* ---------- bottom nav: a dark highlight slides to the hovered item ---------- */
  var nav = document.getElementById('nav');
  var hi = nav.querySelector('.nav-hi');
  var links = Array.prototype.slice.call(nav.querySelectorAll('a'));

  function moveHi(el) {
    if (!el) { hi.style.opacity = 0; return; }
    hi.style.opacity = 1;
    hi.style.width = el.offsetWidth + 'px';
    hi.style.transform = 'translateX(' + el.offsetLeft + 'px)';
  }
  function markNav(page) {
    links.forEach(function (a) {
      if (a.dataset.page === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    moveHi(nav.querySelector('a[aria-current="page"]'));
  }
  links.forEach(function (a) {
    a.addEventListener('mouseenter', function () { moveHi(a); });
    a.addEventListener('focus', function () { moveHi(a); });
  });
  nav.addEventListener('mouseleave', function () { moveHi(nav.querySelector('a[aria-current="page"]')); });

  var homeBtn = document.getElementById('home');
  function goHome(e) {
    e.preventDefault();
    try { history.replaceState(null, '', location.pathname + location.search); } catch (err) {}
    dispatchEvent(new HashChangeEvent('hashchange'));
  }
  homeBtn.addEventListener('click', goHome);
  // the same mark sits top-left on Work, About and the case study
  ['work-top', 'about-top', 'case-top'].forEach(function (id) {
    var host = document.getElementById(id);
    if (!host) return;
    var m = homeBtn.cloneNode(true);
    m.removeAttribute('id');
    m.addEventListener('click', goHome);
    host.insertBefore(m, host.firstChild);
  });

  addEventListener('hashchange', route);

  /* ---------- resume / contact toast ---------- */
  var toast = document.getElementById('q-toast'), toastT;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg; toast.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { toast.hidden = true; }, 2600);
  }
  var resume = document.getElementById('q-resume');
  if (resume) resume.addEventListener('click', function () { say('Resume: add your PDF link'); });
  var contact = document.getElementById('contact-btn');
  if (contact) contact.addEventListener('click', function (e) {
    e.preventDefault();
    var mail = 'your.email@example.com';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(mail).then(function () { say('Email copied'); }, function () { say(mail); });
    } else { say(mail); }
  });

  /* ---------- h1 typewriter ---------- */
  var rot = document.getElementById('rot'), caret = document.getElementById('caret');
  if (rot && !reduce) {
    var WORDS = ['accurate', 'honest', 'fast', 'trusted'];
    var w = 0, ch = WORDS[0].length, dir = -1;
    function type() {
      var word = WORDS[w];
      ch += dir;
      if (ch < 0) { dir = 1; ch = 0; w = (w + 1) % WORDS.length; word = WORDS[w]; }
      else if (ch > word.length) { dir = -1; ch = word.length; caret.classList.add('idle'); setTimeout(type, 2400); return; }
      caret.classList.remove('idle');
      rot.textContent = word.slice(0, ch);
      setTimeout(type, dir > 0 ? 62 : 34);
    }
    setTimeout(type, 2600);
  }

  /* ---------- journey timeline: the line fills as you scroll, cards rise in ---------- */
  var tl = document.getElementById('tl'), fill = document.getElementById('tl-fill');
  var items = tl ? Array.prototype.slice.call(tl.querySelectorAll('.tl-item')) : [];
  function update() {
    if (!tl || !fill) return;
    var scroller = panels[2];
    var sr = scroller.getBoundingClientRect();
    var r = tl.getBoundingClientRect();
    var mid = sr.top + sr.height * 0.62;
    var h = Math.max(0, Math.min(r.height, mid - r.top));
    fill.style.height = h + 'px';
    items.forEach(function (li) {
      var lr = li.getBoundingClientRect();
      li.classList.toggle('on', lr.top + lr.height * 0.35 < mid);
    });
  }
  panels[2].addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', function () { place(cur, false); update(); moveHi(nav.querySelector('a[aria-current="page"]')); });

  /* ---------- case study: sticky section tabs ---------- */
  Array.prototype.slice.call(document.querySelectorAll('.case-toc')).forEach(function (toc) {
    // the tabs belong to the case study they sit in, so each one tracks its own sections
    var owner = toc.closest('section.case');
    var btns = Array.prototype.slice.call(toc.querySelectorAll('button'));
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var t = document.getElementById(b.dataset.to);
        if (t) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      });
    });
    addEventListener('scroll', function () {
      if (!owner || owner.hidden) return;
      var best = btns[0];
      btns.forEach(function (b) {
        var t = document.getElementById(b.dataset.to);
        if (t && t.getBoundingClientRect().top < 140) best = b;
      });
      btns.forEach(function (b) { b.classList.toggle('on', b === best); });
    }, { passive: true });
  });

  route();
  update();
  requestAnimationFrame(function () { moveHi(nav.querySelector('a[aria-current="page"]')); });
})();
