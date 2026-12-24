interface IconProps {
  size?: number;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  style: { display: 'block' },
  'aria-hidden': true as const,
});

export function IconFirst({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M6 5v14" /><path d="M18 6l-8 6 8 6V6z" fill="currentColor" stroke="none" /></svg>;
}
export function IconPrev({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M17 5l-9 7 9 7V5z" fill="currentColor" stroke="none" /></svg>;
}
export function IconNext({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M7 5l9 7-9 7V5z" fill="currentColor" stroke="none" /></svg>;
}
export function IconLast({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M18 5v14" /><path d="M6 6l8 6-8 6V6z" fill="currentColor" stroke="none" /></svg>;
}
export function IconPlay({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M7 5l11 7-11 7V5z" fill="currentColor" stroke="none" /></svg>;
}
export function IconPause({ size = 16 }: IconProps) {
  return <svg {...base(size)}><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /></svg>;
}
export function IconFlip({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M4 9h14l-3-3" /><path d="M20 15H6l3 3" /></svg>;
}
export function IconRefresh({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M20 11a8 8 0 1 0-2.3 6.1" /><path d="M20 4v7h-7" /></svg>;
}
export function IconUpload({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>;
}
export function IconList({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" /><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" /></svg>;
}
export function IconSun({ size = 16 }: IconProps) {
  return <svg {...base(size)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
}
export function IconMoon({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></svg>;
}
export function IconShuffle({ size = 16 }: IconProps) {
  return <svg {...base(size)}><path d="M16 3h5v5" /><path d="M4 20L21 3" /><path d="M21 16v5h-5" /><path d="M15 15l6 6" /><path d="M4 4l5 5" /></svg>;
}
