import { useMemo } from 'react';

export function Particles({ count = 26 }: { count?: number }) {
  const particles = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: `${(i * 37 + 11) % 100}%`,
      size: 3 + (i * 7) % 7,
      duration: 14 + (i * 5) % 16,
      delay: -((i * 3) % 20),
    })),
    [count],
  );
  return (
    <div className="particles-layer" aria-hidden="true">
      {particles.map((p, i) => (
        <span
          key={i}
          className="particle"
          style={{
            left: p.left,
            width: p.size,
            height: p.size,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
