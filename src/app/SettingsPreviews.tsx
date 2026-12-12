import type { Appearance } from '@/lib/settings';
import type { Palette } from '@/lib/theme';

/** The three list switches are independent. Each drawing shows what turning it on does. */
export function ListPreview({ layout }: { layout: 'panel' | 'split' | 'nested' }) {
  return (
    <svg aria-hidden viewBox="0 0 180 94" className="h-8 w-[60px] shrink-0 @lg:h-[94px] @lg:w-full">
      <rect x="18" y="12" width="144" height="72" rx="6" className="fill-elevated stroke-line-strong" />
      {layout === 'nested' ? (
        <>
          <path d="M33 34v29q0 4 4 4h10M33 42q0 4 4 4h10" fill="none" className="stroke-muted" />
          <path d="M43 26h56m29 0h23M66 46h47m20 0h18M66 67h37m30 0h18" className="stroke-muted/60" strokeWidth="3.5" strokeLinecap="round" />
          <Issue x={33} y={26} />
          <Issue x={56} y={46} selected />
          <Issue x={56} y={67} />
        </>
      ) : (
        <>
          <rect x="23" y="34" width={layout === 'panel' ? 90 : 53} height="14" rx="3" className="fill-accent/20" />
          {[23, 30, 20, 27].map((w, i) => (
            <g key={i} transform={`translate(0 ${25 + i * 16})`}>
              <Issue x={31} y={0} selected={i === 1} />
              <rect x="40" y="-1.5" width={w + (layout === 'panel' ? 19 : 0)} height="3" rx="1.5" className={i === 1 ? 'fill-accent' : 'fill-muted/60'} />
            </g>
          ))}
          {layout === 'panel' ? (
            <g>
              <rect x="95" y="6" width="76" height="81" rx="6" className="fill-panel" />
              <rect x="95" y="6" width="76" height="81" rx="6" className="fill-accent/25 stroke-accent" />
              <path d="M159 15l5 5m-5 0 5-5" className="stroke-accent" />
              <rect x="104" y="72" width="19" height="6" rx="2" className="fill-accent" />
            </g>
          ) : <path d="M80 12v72" className="stroke-line-strong" />}
          <g transform={layout === 'panel' ? 'translate(104 16)' : 'translate(90 23)'} className={layout === 'panel' ? 'fill-accent' : 'fill-muted/60'}>
            <rect width="32" height="4" rx="2" />
            <rect y="13" width="56" height="3" rx="1.5" opacity=".75" />
            <rect y="20" width="42" height="3" rx="1.5" opacity=".75" />
            <circle cx="5" cy="39" r="5" />
            <rect x="15" y="32" width="44" height="15" rx="4" opacity=".4" />
          </g>
        </>
      )}
    </svg>
  );
}

function Issue({ x, y, selected }: { x: number; y: number; selected?: boolean }) {
  return (
    <g className={selected ? 'text-accent' : 'text-success'}>
      <circle cx={x} cy={y} r="3.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx={x} cy={y} r="1" fill="currentColor" />
    </g>
  );
}

/** Auto shows the two palettes of the same theme, split diagonally. */
export function AppearancePreview({ value, palette }: { value: Appearance; palette: Palette }) {
  return (
    <span aria-hidden className="relative block w-full overflow-hidden border-b border-line bg-bg/50">
      {(['dark', 'light'] as const).map((mode) => {
        if (value !== 'auto' && value !== mode) return null;
        const c = palette[mode];
        const overlay = value === 'auto' && mode === 'light';
        return (
          <svg key={mode} viewBox="0 0 184 96" className={overlay ? 'absolute inset-0 w-full [clip-path:polygon(0_0,60%_0,40%_100%,0_100%)]' : 'block w-full'}>
            <rect x="19" y="13" width="146" height="70" rx="6" fill={c.panel} stroke={c['border-strong']} />
            <rect x="20" y="14" width="43" height="68" rx="5" fill={c.elevated} />
            <circle cx="30" cy="24" r="4" fill={c.accent} />
            <path d="M37 24h18M28 49h24M28 60h18M74 24h38" stroke={c.muted} opacity=".65" strokeWidth="4" strokeLinecap="round" />
            <rect x="24" y="34" width="34" height="9" rx="2" fill={c.accent} opacity=".2" />
            <rect x="28" y="37" width="20" height="3" rx="1.5" fill={c.accent} />
            <rect x="134" y="19" width="21" height="9" rx="2" fill={c.accent} />
            <path d="M64 35h100" stroke={c['border-strong']} />
            {[42, 54, 31].map((width, i) => (
              <g key={i} transform={`translate(77 ${46 + i * 14})`}>
                <circle r="2.5" fill="none" stroke={i === 1 ? c.accent : c.green} strokeWidth="1.5" />
                <rect x="8" y="-2" width={width} height="4" rx="2" fill={c.muted} opacity=".55" />
                <rect x="68" y="-2" width="8" height="4" rx="2" fill={c.muted} opacity=".3" />
              </g>
            ))}
          </svg>
        );
      })}
    </span>
  );
}

/** The sky fades into the sidebar, including on custom themes. */
export function Landscape() {
  return (
    <svg aria-hidden viewBox="0 0 196 149" className="hidden w-full shrink-0 @3xl:[@media(min-height:620px)]:block">
      <defs>
        <linearGradient id="settings-sky" x2="0" y2="1" className="text-[#dfdcfa] dark:text-[#494178]">
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset=".8" stopColor="currentColor" />
        </linearGradient>
        <path id="pine" d="M0 0l-4 13h2l-4 10h3l-5 11H8L3 23h3L2 13h2Z" />
      </defs>
      <path fill="url(#settings-sky)" d="M0 0h196v149H0z" />
      <path className="stroke-[#aca6d2] dark:stroke-[#ddd4fc]" d="M40 66h4m-2-2v4m60-28h4m-2-2v4m71 40h4m-2-2v4M80 87h4m-2-2v4M15 45h1m61 12h1m-23-30h1m-39 50h1m101-15h1m59-19h1m-12 10h1M59 72h1m45-2h1M28 54h1m107-29h1m-47 3h1" />
      <circle cx="141" cy="60" r="12" fill="#ffbb80" className="dark:hidden" />
      <path className="hidden dark:block" fill="#ffdcaf" d="M145 49a12 12 0 1 0 7 16 10 10 0 0 1-7-16" />
      <path className="fill-[#bcb6ed] dark:fill-[#484475]" d="M0 93l30-14 32 21 53-22 35 21 46-27v77H0Z" />
      <path className="fill-[#9898d6] dark:fill-[#35345e]" d="M0 95l31 13 51-21 44 24 45-20 25-5v63H0Z" />
      <g className="fill-[#7377b3] dark:fill-[#282846]">
        <path d="M0 103l39-9 42 22 43 2 72-22v53H0Z" />
        {[25, 39, 57, 64, 78, 91, 96, 111, 127, 140, 149, 158, 167].map((x, i) => (
          <use key={x} href="#pine" transform={`translate(${x} ${94 + i % 4 * 3}) scale(.6)`} />
        ))}
      </g>
      <g className="fill-[#424777] dark:fill-[#191a2a]">
        <path d="M0 109l75 19 45 2 76-19v38H0Z" />
        <use href="#pine" transform="translate(1 70) scale(1.4)" />
        <use href="#pine" x="12" y="86" />
        <use href="#pine" x="23" y="84" />
        <use href="#pine" transform="translate(37 100) scale(.8)" />
        <use href="#pine" transform="translate(49 108) scale(.6)" />
        <use href="#pine" transform="translate(144 107) scale(.65)" />
        <use href="#pine" x="164" y="90" />
        <use href="#pine" transform="translate(181 73) scale(1.4)" />
        <use href="#pine" x="193" y="87" />
      </g>
    </svg>
  );
}
