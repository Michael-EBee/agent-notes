(() => {
  document.documentElement.classList.add('js');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 移动端菜单 ---------- */
  const menu = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('#navigation');
  if (menu && navigation) {
    const mobile = window.matchMedia('(max-width: 560px)');
    const sync = () => {
      menu.hidden = !mobile.matches;
      navigation.hidden = mobile.matches;
      menu.setAttribute('aria-expanded', 'false');
    };
    menu.addEventListener('click', () => {
      const open = menu.getAttribute('aria-expanded') === 'true';
      navigation.hidden = open;
      menu.setAttribute('aria-expanded', String(!open));
    });
    navigation.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && mobile.matches) {
        navigation.hidden = true;
        menu.setAttribute('aria-expanded', 'false');
        menu.focus();
      }
    });
    mobile.addEventListener('change', sync);
    sync();
  }

  /* ---------- 卡片指针聚光 ---------- */
  document.querySelectorAll('.featured-note, .topic-row, .archive-entry').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });
  });

  /* ---------- 滚动进入动画 ---------- */
  const revealTargets = document.querySelectorAll('.section-heading, .featured-note, .margin-note, .topic-row, .closing, .archive-entry, .about-layout');
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    revealTargets.forEach((element, index) => {
      element.classList.add('reveal');
      element.style.transitionDelay = `${(index % 3) * 70}ms`;
      observer.observe(element);
    });
  }

  /* ---------- 首页控制台：神经网络粒子背景 ---------- */
  const canvas = document.querySelector('.console-canvas');
  if (!canvas || !canvas.getContext) return;
  const context = canvas.getContext('2d');
  const colors = ['94,234,212', '167,139,250', '251,191,119'];
  let width = 0;
  let height = 0;
  let points = [];
  let running = false;

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(46, Math.max(22, (width * height) / 6500)));
    points = Array.from({ length: count }, (_, index) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      r: Math.random() * 1.6 + 0.8,
      c: colors[index % colors.length],
    }));
  };

  const draw = () => {
    context.clearRect(0, 0, width, height);
    const limit = 110;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j += 1) {
        const b = points[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance < limit) {
          context.strokeStyle = `rgba(${a.c},${(1 - distance / limit) * 0.22})`;
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }
      }
    }
    points.forEach((p) => {
      context.fillStyle = `rgba(${p.c},0.75)`;
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      context.fill();
    });
  };

  const step = () => {
    if (!running) return;
    points.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;
    });
    draw();
    requestAnimationFrame(step);
  };

  resize();
  draw();
  window.addEventListener('resize', () => { resize(); draw(); });
  if (reduceMotion) return;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      const visible = entry.isIntersecting;
      if (visible && !running) { running = true; requestAnimationFrame(step); }
      if (!visible) running = false;
    }).observe(canvas);
  } else {
    running = true;
    requestAnimationFrame(step);
  }
})();
