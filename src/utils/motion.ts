import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function bindMagneticButton(el: HTMLElement | null): () => void {
  if (!el || typeof window === 'undefined') return () => {};
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (reduced || !finePointer) return () => {};

  const xTo = gsap.quickTo(el, 'x', { duration: 0.56, ease: 'power3.out' });
  const yTo = gsap.quickTo(el, 'y', { duration: 0.56, ease: 'power3.out' });

  const onMove = (e: MouseEvent) => {
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    xTo(dx * 0.16);
    yTo(dy * 0.16);
  };

  const onLeave = () => {
    xTo(0);
    yTo(0);
  };

  el.addEventListener('mousemove', onMove);
  el.addEventListener('mouseleave', onLeave);

  return () => {
    el.removeEventListener('mousemove', onMove);
    el.removeEventListener('mouseleave', onLeave);
    gsap.set(el, { clearProps: 'transform' });
  };
}

export function initAuthGateMotion(root: HTMLElement): () => void {
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const heroTl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    heroTl
      .from('[data-hero-eyebrow]', { y: 14, opacity: 0, duration: 0.45 })
      .from('[data-hero-word]', { y: 32, opacity: 0, duration: 0.6, stagger: 0.08 }, '-=0.28')
      .from('[data-hero-copy]', { y: 16, opacity: 0, duration: 0.48 }, '-=0.35')
      .from('[data-hero-cta]', { scale: 0.97, opacity: 0, duration: 0.4 }, '-=0.28')
      .from('[data-hero-panel]', { clipPath: 'inset(0 0 100% 0)', opacity: 0, duration: 0.6 }, '-=0.32');

    const floatEls = root.querySelectorAll<HTMLElement>('[data-float-layer]');
    floatEls.forEach((el, idx) => {
      gsap.to(el, {
        y: idx % 2 === 0 ? -10 : 8,
        duration: 3.4 + idx * 0.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    });

    const gradientEl = root.querySelector<HTMLElement>('[data-animated-gradient]');
    if (gradientEl) {
      gsap.to(gradientEl, {
        backgroundPosition: '100% 50%',
        duration: 12,
        repeat: -1,
        yoyo: true,
        ease: 'none',
      });
    }

    const parallaxEls = root.querySelectorAll<HTMLElement>('[data-parallax]');
    parallaxEls.forEach((el) => {
      const speed = Number(el.dataset.parallax ?? '20');
      gsap.to(el, {
        y: speed,
        ease: 'none',
        scrollTrigger: {
          trigger: root.querySelector('[data-hero-section]') ?? el,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.6,
        },
      });
    });

    const revealEls = root.querySelectorAll<HTMLElement>('[data-scroll-reveal]');
    revealEls.forEach((el) => {
      gsap.from(el, {
        y: 22,
        opacity: 0,
        duration: 0.55,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 88%',
          once: true,
        },
      });
    });

    const clipEls = root.querySelectorAll<HTMLElement>('[data-clip-reveal]');
    clipEls.forEach((el) => {
      gsap.fromTo(
        el,
        { clipPath: 'inset(0 100% 0 0)', opacity: 0.4 },
        {
          clipPath: 'inset(0 0% 0 0)',
          opacity: 1,
          duration: 0.72,
          ease: 'power3.inOut',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        },
      );
    });

    const track = root.querySelector<HTMLElement>('[data-hscroll-track]');
    const wrapper = root.querySelector<HTMLElement>('[data-hscroll-section]');
    const tallDesktop = window.innerWidth >= 1024 && window.innerHeight >= 760;
    if (track && wrapper && tallDesktop) {
      const getDistance = () => Math.max(0, track.scrollWidth - wrapper.clientWidth + 48);
      if (getDistance() > 24) {
        gsap.to(track, {
          x: () => -getDistance(),
          ease: 'none',
          scrollTrigger: {
            trigger: wrapper,
            start: 'top 14%',
            end: () => `+=${getDistance() + 140}`,
            pin: true,
            scrub: 0.65,
            invalidateOnRefresh: true,
          },
        });
      }
    }

    const kineticEl = root.querySelector<HTMLElement>('[data-kinetic-strip]');
    if (kineticEl) {
      gsap.to(kineticEl, {
        xPercent: -16,
        ease: 'none',
        scrollTrigger: {
          trigger: kineticEl,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8,
        },
      });
    }
  }, root);

  return () => {
    mm.revert();
    ScrollTrigger.getAll().forEach((st) => st.kill());
  };
}

export function animateViewTransition(el: HTMLElement | null): void {
  if (!el || typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.fromTo(
    el,
    { opacity: 0, y: 10 },
    { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out', clearProps: 'transform' },
  );
}
