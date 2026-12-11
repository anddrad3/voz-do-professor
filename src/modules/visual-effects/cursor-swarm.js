import {
  normalizeOptions,
  constructionType,
  compatibleRole,
  paletteColors,
  labelColor,
} from './swarm-options.js';
import { scrollTiming } from './scroll-speed.js';
const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const ease = (t) => 1 - (1 - t) ** 3;
const properties = ['opacity', 'transform', 'clip-path', 'will-change'];
const restore = (task) => {
  for (const [key, value, priority] of task.original) {
    value ? task.el.style.setProperty(key, value, priority) : task.el.style.removeProperty(key);
  }
  if (!task.hadStyle && !task.el.getAttribute('style')) task.el.removeAttribute('style');
};
const boxOf = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
const pathOf = (rects) =>
  `path('${rects.map((r) => `M${r.x.toFixed(1)} ${r.y.toFixed(1)}h${r.w.toFixed(1)}v${r.h.toFixed(1)}h-${r.w.toFixed(1)}z`).join(' ')}')`;
// Prefix rectangles are measured from existing text nodes. No text replacement,
// cloning, innerHTML typing or changes to the accessible document are performed.
function textSteps(el, box, type) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT),
    nodes = [];
  let node,
    total = 0;
  while ((node = walker.nextNode())) {
    nodes.push({ node, start: total });
    total += node.textContent.length;
  }
  if (!total) return [];
  const text = el.textContent,
    ends =
      type === 'words'
        ? [...text.matchAll(/\S+\s*/g)].map((m) => m.index + m[0].length)
        : Array.from({ length: Math.min(total, 72) }, (_, i) =>
            Math.ceil(((i + 1) * total) / Math.min(total, 72)),
          );
  const selected = ends.filter((_, i) => i % Math.max(1, Math.ceil(ends.length / 72)) === 0);
  if (selected.at(-1) !== total) selected.push(total);
  return selected.map((end) => {
    const rects = [];
    for (const item of nodes) {
      if (item.start >= end) break;
      const range = document.createRange();
      range.setStart(item.node, 0);
      range.setEnd(item.node, Math.min(item.node.textContent.length, end - item.start));
      for (const r of range.getClientRects())
        if (r.width && r.height)
          rects.push({
            x: r.left - box.x - 1,
            y: r.top - box.y - 2,
            w: r.width + 2,
            h: r.height + 4,
          });
    }
    return { path: pathOf(rects), last: rects.at(-1) };
  });
}
export class CursorSwarm {
  constructor(options = {}) {
    this.options = normalizeOptions(options);
    this.root =
      (typeof this.options.root === 'string'
        ? document.querySelector(this.options.root)
        : this.options.root) ||
      document.querySelector('main') ||
      document.body;
    this.state = 'idle';
    this.tasks = new Map();
    this.agents = [];
    this.events = new Map();
    this.frame = 0;
    this.active = [];
    this.totalDone = 0;
    this.overlay = null;
    this.started = false;
    this.doneSent = false;
    this.positionsDirty = true;
  }
  get progress() {
    return this.tasks.size ? this.totalDone / this.tasks.size : 1;
  }
  on(event, fn) {
    if (!this.events.has(event)) this.events.set(event, new Set());
    this.events.get(event).add(fn);
    return this;
  }
  off(event, fn) {
    this.events.get(event)?.delete(fn);
    return this;
  }
  emit(event, ...args) {
    for (const fn of this.events.get(event) || [])
      try {
        fn(...args);
      } catch {
        /* Host callback must not interrupt restoration. */
      }
  }
  reduced() {
    return (
      this.options.respectReducedMotion && matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
  init() {
    if (this.state === 'stopped') {
      this.started = false;
      this.tasks.clear();
      this.totalDone = 0;
    }
    if (this.state === 'destroyed' || this.started) return this;
    this.started = true;
    if (this.reduced() || !window.IntersectionObserver) {
      this.state = 'stopped';
      this.uncloak();
      return this;
    }
    try {
      this.makeOverlay();
      this.state = 'running';
      this.refresh();
      this.io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const task = this.tasks.get(e.target);
            if (!task) continue;
            if (e.isIntersecting) this.enqueue(task);
          }
          this.wake();
        },
        {
          rootMargin: `0px 0px -${Math.round((1 - this.options.trigger) * innerHeight)}px 0px`,
          threshold: 0,
        },
      );
      for (const task of this.tasks.values()) {
        this.io.observe(task.el);
      }
      this.resize = new ResizeObserver(() => {
        this.positionsDirty = true;
        this.wake();
      });
      this.resize.observe(this.root);
      document
        .querySelectorAll('.mobile-navigation,.admin-mobile-nav')
        .forEach((nav) => this.resize.observe(nav));
      this.key = (e) => {
        if (e.key === 'Escape') this.stop({ reveal: true });
      };
      this.click = (e) => {
        for (const task of this.tasks.values())
          if (task.el === e.target || task.el.contains(e.target)) {
            this.reveal(task);
            // A live interaction takes priority over decorating its containing card.
            if (task.type === 'frame')
              for (const child of this.tasks.values())
                if (task.el.contains(child.el)) this.reveal(child);
          }
      };
      this.lastScroll = scrollY;
      this.lastScrollAt = performance.now();
      this.scrollVelocity = 0;
      this.scroll = () => {
        const now = performance.now();
        this.scrollVelocity =
          Math.abs(scrollY - this.lastScroll) / Math.max(16, now - this.lastScrollAt);
        this.lastScrollAt = now;
        this.lastScroll = scrollY;
        this.positionsDirty = true;
        this.wake();
      };
      this.visibility = () => {
        if (document.hidden) {
          this.wasRunning = this.state === 'running';
          if (this.wasRunning) this.pause();
        } else if (this.wasRunning) {
          this.wasRunning = false;
          this.resume();
        }
      };
      this.media = matchMedia('(prefers-reduced-motion: reduce)');
      this.change = () => {
        if (this.reduced()) this.stop({ reveal: true });
      };
      document.addEventListener('keydown', this.key);
      document.addEventListener('pointerdown', this.click, true);
      document.addEventListener('focusin', this.click, true);
      document.addEventListener('visibilitychange', this.visibility);
      window.addEventListener('scroll', this.scroll, { passive: true });
      this.media.addEventListener('change', this.change);
      this.uncloak();
      this.emit('start');
      this.wake();
    } catch (error) {
      this.stop({ reveal: true });
      this.uncloak();
      throw error;
    }
    return this;
  }
  uncloak() {
    document.documentElement.classList.remove('cs-cloak');
  }
  makeOverlay() {
    if (this.overlay) return;
    const o = this.options,
      overlay = document.createElement('div');
    overlay.className = 'cs-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.zIndex = String(
      Math.min(2147483646, Math.max(1, Number(o.zIndex) || 2147483000)),
    );
    this.overlay = overlay;
    document.body.append(overlay);
    const colors = paletteColors(o.palette, o.colors),
      count = matchMedia('(max-width:700px)').matches ? Math.min(2, o.cursors) : o.cursors;
    this.agents = Array.from({ length: count }, (_, i) => {
      const spec = o.agents[i] || {},
        el = document.createElement('div');
      el.className = `cs-agent cs-label-${['S', 'M', 'L'].includes(o.labelSize) ? o.labelSize : 'S'}`;
      el.innerHTML =
        '<svg viewBox="0 0 28 34"><path class="cs-arrow" d="M3 2v25l7-7 6 11 5-3-6-10h10z"/><path class="cs-ibeam" d="M8 3h12M14 3v27M8 30h12"/></svg><span class="cs-name"></span><i class="cs-click"></i>';
      const color = /^#[a-f0-9]{6}$/i.test(spec.color || '')
        ? spec.color
        : colors[i % colors.length] || '#b82c36';
      el.style.setProperty('--cs-color', color);
      el.style.setProperty('--cs-ink', labelColor(color));
      el.querySelector('.cs-name').textContent = String(
        spec.name || o.names[i % o.names.length] || `Voz ${i + 1}`,
      ).slice(0, 25);
      if (spec.avatar) {
        try {
          const url = new URL(spec.avatar, location.href);
          if (url.origin === location.origin && /\.(png|jpg|jpeg|webp)$/.test(url.pathname)) {
            const avatar = document.createElement('img');
            avatar.src = url.href;
            avatar.alt = '';
            el.querySelector('.cs-name').prepend(avatar);
          }
        } catch {}
      }
      const home = this.startPoint(spec.startPosition ?? o.startPosition, i, count);
      overlay.append(el);
      return {
        name: el.querySelector('.cs-name').textContent,
        color,
        role: spec.role || ['layout', 'type', 'media'][i % 3],
        el,
        x: home.x,
        y: home.y,
        home,
        task: null,
      };
    });
    if (o.hud) {
      this.hud = document.createElement('div');
      this.hud.className = `cs-hud cs-hud-${['bottom-left', 'bottom-right', 'top-left', 'top-right'].includes(o.hudPosition) ? o.hudPosition : 'bottom-left'}`;
      this.hud.innerHTML =
        '<span>Construção visual</span><strong></strong><progress max="1" value="0"></progress><small>Esc para pular · animação local</small>';
      overlay.append(this.hud);
    }
  }
  startPoint(position, i, n) {
    if (typeof position === 'function') position = position(i, n);
    if (position && typeof position === 'object')
      return {
        x: clamp(Number(position.x) || 0, -80, innerWidth + 80),
        y: clamp(Number(position.y) || 0, -80, innerHeight + 80),
      };
    const spread = (i + 1) / (n + 1);
    if (position === 'random')
      return { x: Math.random() * innerWidth, y: Math.random() * innerHeight };
    if (position === 'center') return { x: innerWidth / 2, y: innerHeight / 2 };
    if (['top', 'bottom', 'outside'].includes(position))
      return {
        x: innerWidth * spread,
        y: position === 'top' ? 30 : innerHeight + (position === 'outside' ? 40 : -40),
      };
    if (['left', 'right'].includes(position))
      return { x: position === 'left' ? 20 : innerWidth - 30, y: innerHeight * spread };
    return { x: i % 2 ? innerWidth - 40 : 30, y: i % 3 ? innerHeight - 90 : 80 };
  }
  refresh() {
    if (['destroyed', 'stopped'].includes(this.state) || this.reduced()) return this;
    for (const [el, task] of this.tasks)
      if (!el.isConnected) {
        this.finish(task);
        this.tasks.delete(el);
        this.totalDone = Math.max(0, this.totalDone - 1);
      }
    const nodes = [...this.root.querySelectorAll(this.options.targets)].slice(0, 600);
    // Read first, then hide in a separate pass. Nodes with no rendered box are ignored.
    const candidates = nodes
      .filter(
        (el) =>
          !this.tasks.has(el) &&
          !el.closest(this.options.ignore) &&
          !el.closest('.cs-overlay') &&
          !el.parentElement?.closest('button,picture,svg') &&
          el.getClientRects().length,
      )
      .map((el) => ({ el, type: constructionType(el), box: boxOf(el) }));
    for (const { el, type, box } of candidates) {
      if (!type || (!this.options.frames && type === 'frame') || box.w < 2 || box.h < 2) continue;
      if (
        this.options.mode === 'first-screen' &&
        (box.y > innerHeight * this.options.trigger || box.y + box.h < 0)
      )
        continue;
      this.add(el, type, box);
    }
    for (const task of this.tasks.values())
      if (
        task.status === 'waiting' &&
        (this.options.mode === 'whole-page' ||
          (task.box.y < innerHeight * this.options.trigger && task.box.y + task.box.h > 0))
      )
        this.enqueue(task);
    this.doneSent = false;
    this.wake();
    return this;
  }
  add(el, type = constructionType(el), box = boxOf(el)) {
    if (
      this.tasks.has(el) ||
      !type ||
      this.state === 'destroyed' ||
      el.closest(this.options.ignore)
    )
      return this;
    const original = properties.map((key) => [
      key,
      el.style.getPropertyValue(key),
      el.style.getPropertyPriority(key),
    ]);
    const task = {
      el,
      type,
      box,
      original,
      hadStyle: el.hasAttribute('style'),
      status: 'waiting',
      queuedAt: 0,
      rebuilding: this.options.deconstruct && (box.y >= innerHeight || box.y + box.h <= 0),
    };
    this.tasks.set(el, task);
    this.hide(task);
    this.io?.observe(el);
    this.exitObserver?.observe(el);
    return this;
  }
  conceals(task) {
    return this.options.conceal || task.rebuilding;
  }
  unbuild(task) {
    if (!this.options.deconstruct || task.status !== 'done') return;
    task.status = 'waiting';
    task.rebuilding = true;
    this.totalDone = Math.max(0, this.totalDone - 1);
    this.doneSent = false;
    this.hide(task);
    this.emit('unbuild', task.el, task.type);
  }
  hide(task) {
    if (this.conceals(task)) task.el.style.setProperty('opacity', '0');
  }
  enqueue(task) {
    if (task.status !== 'waiting') return;
    task.status = 'queued';
    task.queuedAt = performance.now();
    if (this.state === 'idle') this.state = 'running';
  }
  parent(task) {
    let el = task.el.parentElement;
    while (el && el !== this.root) {
      const parent = this.tasks.get(el);
      if (parent?.type === 'frame' && parent.status !== 'done') return parent;
      el = el.parentElement;
    }
    return null;
  }
  wake() {
    if (this.state === 'idle') this.state = 'running';
    if (this.frame || this.state !== 'running' || document.hidden) return;
    this.frame = requestAnimationFrame((t) => {
      this.frame = 0;
      try {
        this.tick(t);
      } catch {
        this.stop({ reveal: true });
      }
    });
  }
  tick(time) {
    if (this.state !== 'running') return;
    if (this.reduced()) {
      this.stop({ reveal: true });
      return;
    }
    if (!this.overlay) this.makeOverlay();
    // All geometry reads (including text ranges) precede writes for this frame.
    if (this.positionsDirty) {
      for (const task of this.tasks.values()) task.box = boxOf(task.el);
      this.viewportBottom = innerHeight;
      this.viewportTop = 0;
      for (const header of document.querySelectorAll(
        '.header,.site-header,.admin-header,.page-head',
      )) {
        const rect = header.getBoundingClientRect();
        if (
          rect.width &&
          rect.height &&
          ['fixed', 'sticky'].includes(getComputedStyle(header).position)
        )
          this.viewportTop = Math.max(this.viewportTop, rect.bottom);
      }
      for (const nav of document.querySelectorAll('.mobile-navigation,.admin-mobile-nav')) {
        const rect = nav.getBoundingClientRect();
        if (
          rect.width &&
          rect.height &&
          rect.top >= 0 &&
          getComputedStyle(nav).position === 'fixed'
        )
          this.viewportBottom = Math.min(this.viewportBottom, rect.top);
      }
      this.positionsDirty = false;
    }
    this.overlay.style.setProperty(
      '--cs-nav-height',
      `${innerHeight - (this.viewportBottom ?? innerHeight)}px`,
    );
    this.overlay.style.setProperty('--cs-header-height', `${this.viewportTop || 0}px`);
    const velocity =
      (this.scrollVelocity || 0) * Math.max(0, 1 - (time - (this.lastScrollAt || 0)) / 500);
    const timing = scrollTiming(
      velocity,
      [...this.tasks.values()].filter((t) => t.status === 'queued').length,
      this.options.speed,
      this.options.maxSpeed,
    );
    // A fast scroll must not strand agents on tasks whose parents are offscreen.
    for (const task of this.tasks.values()) {
      if (
        ['queued', 'active'].includes(task.status) &&
        (task.box.y >= (this.viewportBottom ?? innerHeight) ||
          task.box.y + task.box.h <= (this.viewportTop || 0))
      ) {
        task.silent = true;
        this.finish(task);
      }
      if (task.status === 'waiting' && task.box.y + task.box.h <= (this.viewportTop || 0))
        this.finish(task);
      if (
        task.status === 'active' &&
        this.options.adaptiveSpeed &&
        time - task.queuedAt > timing.deadline
      )
        this.reveal(task);
    }
    const queued = [...this.tasks.values()].filter((t) => t.status === 'queued');
    queued.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
    const overdue = queued.filter(
      (t) => time - t.queuedAt > timing.deadline && t.box.y < innerHeight && t.box.y + t.box.h > 0,
    );
    const starts = [];
    for (const task of queued) {
      if (overdue.includes(task) || this.parent(task)) continue;
      const free = this.agents.filter((a) => !a.task && !starts.some((s) => s.agent === a));
      if (!free.length) break;
      free.sort(
        (a, b) =>
          (a.role === compatibleRole(task.type) ? 0 : 100000) +
          Math.hypot(a.x - task.box.x, a.y - task.box.y) -
          (b.role === compatibleRole(task.type) ? 0 : 100000) -
          Math.hypot(b.x - task.box.x, b.y - task.box.y),
      );
      const speed = this.options.adaptiveSpeed ? timing.speed : this.options.speed;
      const duration =
        (['type', 'words'].includes(task.type)
          ? Math.min(this.options.typeDuration, Math.max(450, task.el.textContent.length * 18))
          : task.type === 'frame'
            ? 420
            : task.type === 'media'
              ? 650
              : 300) / speed;
      const steps =
        this.conceals(task) && ['type', 'words'].includes(task.type)
          ? textSteps(task.el, task.box, task.type)
          : [];
      starts.push({ task, agent: free[0], duration, steps });
    }
    overdue.forEach((task) => this.reveal(task));
    for (const start of starts) this.begin(start, time);
    for (const agent of this.agents) {
      const task = agent.task;
      if (!task) continue;
      this.paint(agent, task, time);
    }
    if (this.hud) {
      this.hud.querySelector('progress').value = this.progress;
      this.hud.querySelector('strong').textContent = `${Math.round(this.progress * 100)}%`;
      const a = this.agents.find((a) => a.task);
      const labels = {
        frame: 'desenhando caixa',
        pop: 'inserindo controle',
        type: 'digitando título',
        words: 'revelando texto',
        media: 'revelando imagem',
      };
      this.hud.querySelector('span').textContent = a
        ? `${a.name} · ${a.task.el.dataset.csLabel || this.options.labels[a.task.type] || labels[a.task.type]}`
        : 'Construção visual';
    }
    const pending = [...this.tasks.values()].some((t) => ['queued', 'active'].includes(t.status));
    if (pending) this.wake();
    else {
      for (const agent of this.agents)
        if (!agent.task) {
          agent.el.classList.add('cs-exiting');
          if (this.options.idle === 'hide') {
            if (this.options.exitAfterBuild === 'home') {
              agent.x = agent.home.x;
              agent.y = agent.home.y;
            } else if (this.options.exitAfterBuild === 'nearest')
              agent.x = agent.x < innerWidth / 2 ? -60 : innerWidth + 20;
            agent.el.style.transform = `translate(${agent.x}px,${agent.y}px)`;
          }
          agent.el.style.opacity =
            this.options.idle === 'stay' ? '1' : this.options.idle === 'dim' ? '.22' : '0';
          this.emit('idle', agent.name);
        }
      if (this.hud) this.hud.style.opacity = '0';
      this.state = 'idle';
      if (this.progress === 1 && !this.doneSent) {
        this.doneSent = true;
        this.exitTimer = setTimeout(() => {
          if (this.state === 'idle' && !this.agents.some((agent) => agent.task)) {
            this.removeOverlay();
            this.emit('done');
          }
        }, 320);
      }
    }
  }
  begin({ task, agent, duration, steps }, time) {
    clearTimeout(this.exitTimer);
    const { x, y, w, h } = task.box;
    task.status = 'active';
    agent.task = task;
    task.agent = agent;
    task.begin = time;
    task.duration = duration * (0.93 + Math.random() * 0.14);
    task.steps = steps;
    task.from = { x: agent.x, y: agent.y };
    task.target = { x: x + 8, y: y + Math.min(20, h / 2) };
    task.el.style.setProperty('will-change', 'opacity,transform');
    if (this.conceals(task)) task.el.style.setProperty('opacity', '0');
    agent.el.classList.remove('cs-exiting');
    agent.el.classList.toggle('cs-typing', ['type', 'words'].includes(task.type));
    agent.el.style.opacity = '1';
    if (this.hud) this.hud.style.opacity = '1';
    const forced = task.el.dataset.csCopy;
    task.copy =
      forced === 'true' ||
      (forced !== 'false' &&
        this.options.copyPaste > Math.random() &&
        task.type === 'frame' &&
        this.totalDone > 0);
    const relocate = task.el.dataset.csRelocate;
    task.relocate =
      relocate === 'true' || (relocate !== 'false' && this.options.relocation > Math.random());
    if (this.options.marquee || task.type === 'frame' || task.copy) {
      task.marquee = document.createElement('div');
      task.marquee.className = 'cs-marquee' + (task.copy ? ' cs-ghost' : '');
      task.marquee.style.color = agent.color;
      task.marquee.style.width = `${w}px`;
      task.marquee.style.height = `${h}px`;
      this.overlay.append(task.marquee);
    }
    if (this.options.caret && steps.length) {
      task.caret = document.createElement('i');
      task.caret.className = 'cs-caret';
      task.caret.style.background = agent.color;
      this.overlay.append(task.caret);
    }
    if (this.options.guides) {
      task.guides = document.createElement('div');
      task.guides.className = 'cs-guides';
      task.guides.style.color = agent.color;
      this.overlay.append(task.guides);
    }
    this.emit('build', task.el, task.type, agent.name);
  }
  paint(agent, task, time) {
    task.target = { x: task.box.x + 8, y: task.box.y + Math.min(20, task.box.h / 2) };
    const t = clamp((time - task.begin) / task.duration),
      move = clamp(t / 0.25),
      p = clamp((t - 0.18) / 0.82),
      b = task.box;
    // Quadratic curved approach, followed by the construction gesture.
    const bend = (agent.home.x < innerWidth / 2 ? 1 : -1) * 42;
    const control = {
      x: (task.from.x + task.target.x) / 2 + bend,
      y: Math.min(task.from.y, task.target.y) - 24,
    };
    const q = ease(move);
    agent.x = (1 - q) ** 2 * task.from.x + 2 * (1 - q) * q * control.x + q * q * task.target.x;
    agent.y = (1 - q) ** 2 * task.from.y + 2 * (1 - q) * q * control.y + q * q * task.target.y;
    if (move === 1 && task.type === 'frame') {
      agent.x = b.x + b.w * ease(p);
      agent.y = b.y + b.h * ease(p);
    }
    if (task.steps.length) {
      let step = Math.floor(ease(p) * (task.steps.length - 1));
      if (this.options.humanTyping && p > 0.45 && p < 0.54) step = Math.max(0, step - 1);
      const glyph = task.steps[step];
      if (this.conceals(task)) {
        task.el.style.setProperty('clip-path', glyph.path);
        task.el.style.setProperty('opacity', String(p > 0 ? 1 : 0));
      }
      if (glyph.last) {
        agent.x = b.x + glyph.last.x + glyph.last.w;
        agent.y = b.y + glyph.last.y;
        if (task.caret) {
          task.caret.style.transform = `translate(${agent.x}px,${agent.y}px)`;
          task.caret.style.height = `${glyph.last.h}px`;
        }
      }
    } else if (task.type === 'media' && this.conceals(task)) {
      const dir = task.el.dataset.csDir || 'l';
      task.el.style.setProperty('opacity', String(p > 0 ? 1 : 0));
      task.el.style.setProperty(
        'clip-path',
        `inset(${dir === 't' ? (1 - ease(p)) * 100 : 0}% ${dir === 'l' ? (1 - ease(p)) * 100 : 0}% 0 ${dir === 'r' ? (1 - ease(p)) * 100 : 0}%)`,
      );
      agent.x = b.x + b.w * ease(p);
      agent.y = b.y + b.h * 0.45;
    } else if (task.type === 'frame' && this.conceals(task))
      task.el.style.setProperty('opacity', String(clamp((p - 0.4) / 0.6)));
    else if (this.conceals(task)) {
      task.el.style.setProperty('opacity', String(ease(p)));
      task.el.style.setProperty(
        'transform',
        `translate(${task.relocate ? (1 - ease(p)) * -18 : 0}px,${task.relocate ? (1 - ease(p)) * 12 : 0}px) scale(${0.9 + ease(p) * 0.1})`,
      );
    }
    if (task.relocate && this.conceals(task))
      task.el.style.setProperty(
        'transform',
        `translate(${(1 - ease(p)) * -18}px,${(1 - ease(p)) * 12}px)`,
      );
    const scale = this.options.spawn ? Math.min(1.08, 0.8 + q * 0.28) : 1;
    agent.el.style.opacity =
      agent.y < (this.viewportTop || 0) || agent.y > (this.viewportBottom ?? innerHeight) - 28
        ? '0'
        : '1';
    agent.el.classList.toggle('cs-right', agent.x > innerWidth - 170);
    agent.el.style.transform = `translate(${clamp(agent.x, -40, innerWidth - 45)}px,${clamp(agent.y, -40, (this.viewportBottom ?? innerHeight) - 52)}px) scale(${scale})`;
    agent.el.querySelector('.cs-click').style.transform =
      `scale(${task.type === 'pop' ? Math.sin(p * Math.PI) * 1.6 : 0})`;
    if (task.marquee) {
      task.marquee.style.transform = `translate(${b.x}px,${b.y}px) scale(${task.type === 'frame' ? Math.max(0.01, ease(p)) : 1})`;
      task.marquee.style.opacity = String(1 - p * 0.6);
    }
    if (task.guides) task.guides.style.transform = `translate(${agent.x}px,${agent.y}px)`;
    if (t === 1) this.finish(task);
  }
  finish(task) {
    if (task.status === 'done') return;
    restore(task);
    task.status = 'done';
    this.totalDone++;
    for (const el of [task.marquee, task.caret, task.guides]) el?.remove();
    if (task.agent) {
      const a = task.agent;
      if (this.options.sparks && this.overlay && !task.silent) {
        for (let i = 0; i < 4; i++) {
          const spark = document.createElement('i');
          spark.className = 'cs-spark';
          spark.style.left = `${clamp(a.x, 0, innerWidth)}px`;
          spark.style.top = `${clamp(a.y, 0, innerHeight)}px`;
          spark.style.background = a.color;
          spark.style.setProperty('--spark-x', `${(i % 2 ? 1 : -1) * (10 + i * 3)}px`);
          spark.style.setProperty('--spark-y', `${-14 - i * 7}px`);
          this.overlay.append(spark);
          spark.addEventListener('animationend', () => spark.remove(), { once: true });
        }
      }
      a.task = null;
      a.el.style.opacity = '0';
      task.agent = null;
    }
  }
  reveal(task) {
    const parent = this.parent(task);
    if (parent) this.reveal(parent);
    this.finish(task);
  }
  pause() {
    if (this.state !== 'running') return this;
    this.state = 'paused';
    this.pausedAt = performance.now();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.emit('pause');
    return this;
  }
  resume() {
    if (this.state !== 'paused') return this;
    const delta = performance.now() - this.pausedAt;
    for (const task of this.tasks.values()) {
      if (task.status === 'active') task.begin += delta;
      if (task.status === 'queued') task.queuedAt += delta;
    }
    this.state = 'running';
    this.emit('resume');
    this.wake();
    return this;
  }
  toggle() {
    return this.state === 'paused' ? this.resume() : this.pause();
  }
  buildAll() {
    if (this.state === 'destroyed') return this;
    if (this.state === 'stopped') this.init();
    if (this.state === 'stopped' || this.reduced()) return this;
    for (const task of this.tasks.values()) this.enqueue(task);
    if (this.state === 'paused') this.resume();
    this.state = 'running';
    this.wake();
    return this;
  }
  setSpeed(n) {
    this.options.speed = clamp(Number(n) || 1, 0.25, 4);
    return this;
  }
  setPalette(p) {
    this.options.palette = p;
    const colors = paletteColors(p);
    this.agents.forEach((a, i) => {
      a.color = colors[i % colors.length];
      a.el.style.setProperty('--cs-color', a.color);
      a.el.style.setProperty('--cs-ink', labelColor(a.color));
    });
    return this;
  }
  removeOverlay() {
    clearTimeout(this.exitTimer);
    this.overlay?.remove();
    this.overlay = null;
    this.hud = null;
  }
  stop({ reveal = true } = {}) {
    if (this.state === 'destroyed') return this;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    // Never leave inaccessible/blank content behind, even if a caller requests reveal:false.
    for (const task of this.tasks.values()) restore(task);
    this.io?.disconnect();
    this.exitObserver?.disconnect();
    this.resize?.disconnect();
    document.removeEventListener('keydown', this.key);
    document.removeEventListener('pointerdown', this.click, true);
    document.removeEventListener('focusin', this.click, true);
    document.removeEventListener('visibilitychange', this.visibility);
    window.removeEventListener('scroll', this.scroll);
    this.media?.removeEventListener('change', this.change);
    this.removeOverlay();
    this.uncloak();
    this.state = 'stopped';
    this.emit('stop', { reveal });
    return this;
  }
  destroy() {
    if (this.state === 'destroyed') return;
    this.stop({ reveal: true });
    this.tasks.clear();
    this.agents = [];
    this.state = 'destroyed';
    this.emit('destroy');
    this.events.clear();
  }
}
