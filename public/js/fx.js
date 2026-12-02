/* ==========================================================================
   Lexicon — Motion & Effects (confetti, count-up numbers, view transitions)
   Zero dependencies. Every effect respects reduced-motion and the in-app toggle.
   ========================================================================== */

window.LexiconFX = (function () {
  'use strict';

  function motionAllowed() {
    if (document.documentElement.classList.contains('no-motion')) return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // ---- Confetti -----------------------------------------------------------
  let particles = [];
  let rafId = null;
  function confetti(opts = {}) {
    if (!motionAllowed()) return;
    const canvas = document.getElementById('fxCanvas');
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const styles = getComputedStyle(document.documentElement);
    const colors = [styles.getPropertyValue('--accent'), styles.getPropertyValue('--accent-2'), styles.getPropertyValue('--success'), styles.getPropertyValue('--warning'), styles.getPropertyValue('--text-primary')].map(c => c.trim()).filter(Boolean);
    const originX = opts.x != null ? opts.x : innerWidth / 2;
    const originY = opts.y != null ? opts.y : innerHeight * 0.35;
    const count = opts.count || 110;
    for (let i = 0; i < count; i++) {
      const angle = (opts.spread ? (Math.random() - 0.5) * opts.spread : Math.random() * Math.PI * 2) - (opts.spread ? Math.PI / 2 : 0);
      const speed = 4 + Math.random() * 7;
      particles.push({
        x: originX, y: originY,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 3,
        w: 4 + Math.random() * 5, h: 6 + Math.random() * 8,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        color: colors[i % colors.length], life: 0, max: 90 + Math.random() * 50,
        shape: Math.random() < 0.3 ? 'circle' : 'rect'
      });
    }
    if (rafId) return;
    const tick = () => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      particles = particles.filter(p => p.life < p.max && p.y < innerHeight + 40);
      for (const p of particles) {
        p.life++;
        p.vy += 0.22; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 1);
        ctx.restore();
      }
      if (particles.length) rafId = requestAnimationFrame(tick);
      else { rafId = null; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    };
    rafId = requestAnimationFrame(tick);
  }

  function burstFrom(el, count = 40) {
    if (!el) return confetti({ count });
    const r = el.getBoundingClientRect();
    confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2, count, spread: Math.PI * 0.9 });
  }

  // ---- Animated numbers ---------------------------------------------------
  const lastValues = new WeakMap();
  function countTo(el, target, opts = {}) {
    if (!el) return;
    const format = opts.format || (v => String(v));
    const from = lastValues.has(el) ? lastValues.get(el) : target;
    lastValues.set(el, target);
    if (!motionAllowed() || from === target || !isFinite(from)) { el.textContent = format(target); return; }
    const dur = opts.duration || 650;
    const start = performance.now();
    const step = now => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = format(Math.round(from + (target - from) * eased));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---- View transitions ---------------------------------------------------
  function transition(update) {
    if (motionAllowed() && document.startViewTransition) {
      try { document.startViewTransition(update); return; } catch (_) {}
    }
    update();
  }

  function replayClass(el, cls) {
    if (!el || !motionAllowed()) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }

  function haptic(ms = 8) {
    try { if (navigator.vibrate && motionAllowed()) navigator.vibrate(ms); } catch (_) {}
  }

  return { confetti, burstFrom, countTo, transition, replayClass, haptic, motionAllowed };
})();
