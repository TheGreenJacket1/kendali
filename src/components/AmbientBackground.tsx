interface AmbientBackgroundProps {
  variant?: 'hero' | 'app';
}

const PARTICLES = [
  { left: '6%', top: '16%', size: 5, dur: '10s', delay: '0s' },
  { left: '14%', top: '68%', size: 4, dur: '13s', delay: '-3s' },
  { left: '22%', top: '32%', size: 6, dur: '11s', delay: '-6s' },
  { left: '31%', top: '78%', size: 4, dur: '15s', delay: '-2s' },
  { left: '40%', top: '12%', size: 5, dur: '12s', delay: '-7s' },
  { left: '48%', top: '58%', size: 4, dur: '14s', delay: '-4s' },
  { left: '56%', top: '24%', size: 6, dur: '10s', delay: '-8s' },
  { left: '64%', top: '74%', size: 5, dur: '13s', delay: '-1s' },
  { left: '72%', top: '38%', size: 4, dur: '11s', delay: '-5s' },
  { left: '80%', top: '18%', size: 6, dur: '14s', delay: '-9s' },
  { left: '88%', top: '62%', size: 5, dur: '12s', delay: '-3s' },
  { left: '94%', top: '28%', size: 4, dur: '13s', delay: '-6s' },
  { left: '12%', top: '48%', size: 4, dur: '16s', delay: '-10s' },
  { left: '52%', top: '86%', size: 5, dur: '11s', delay: '-4s' },
  { left: '76%', top: '88%', size: 4, dur: '12s', delay: '-2s' },
  { left: '36%', top: '44%', size: 5, dur: '14s', delay: '-7s' },
  { left: '62%', top: '46%', size: 4, dur: '15s', delay: '-5s' },
  { left: '26%', top: '14%', size: 4, dur: '13s', delay: '-1s' },
];

export function AmbientBackground({ variant = 'app' }: AmbientBackgroundProps) {
  const isHero = variant === 'hero';
  return (
    <div aria-hidden="true" className={`pointer-events-none overflow-hidden ${isHero ? 'absolute inset-0 z-0' : 'fixed inset-0 z-0'}`}>
      <div className={isHero ? 'kendali-bg-grid kendali-grid-hero' : 'kendali-bg-grid kendali-grid-app'} />
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className={isHero ? 'kendali-particle kendali-particle-hero' : 'kendali-particle kendali-particle-app'}
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDuration: p.dur,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
