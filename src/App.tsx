import { useState, useEffect, useRef, useCallback, Fragment } from 'react';
import { fetchProducts, fetchProduct, formatMoney, sized, useCart, cartActions, type ProductCard, type Product } from './shopify';
import { GIVEAWAY, activePromo, ENTRY_START, ENTRY_END, fmtDate, fmtShort, fmtStamp, mailAddressText, fmtNum, merchEntries, serviceEntries, officialRules, type Promo, type RuleBlock } from './giveaway';

/* ── SCROLL REVEAL ── */
function useReveal() {
  useEffect(() => {
    const obs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('v'); obs.unobserve(e.target); } }), { threshold: 0.08 });
    document.querySelectorAll('.rv,.rv-s,.rv-l,.rv-r,.rv-blur,.rv-rot').forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  });
}

/* ── SCROLL-TRIGGERED COUNTER (for section dividers) ── */
function useScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const fn = () => {
      if (!ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, 1 - rect.top / window.innerHeight));
      setProgress(p);
    };
    window.addEventListener('scroll', fn, { passive: true });
    fn();
    return () => window.removeEventListener('scroll', fn);
  }, []);
  return { ref, progress };
}

/* ── ANIMATED SECTION DIVIDER ── */
function SectionDivider({ variant = 'line' }: { variant?: 'line' | 'dots' | 'glow' }) {
  const { ref, progress } = useScrollProgress();
  if (variant === 'dots') {
    return (
      <div ref={ref} style={{ display: 'flex', justifyContent: 'center', gap: 8, padding: '40px 0' }}>
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} style={{
            width: 6, height: 6, borderRadius: '50%',
            background: '#0088ff',
            opacity: progress > (i * 0.15 + 0.2) ? 0.6 : 0.08,
            transform: `scale(${progress > (i * 0.15 + 0.2) ? 1 : 0.5})`,
            transition: 'all 0.6s cubic-bezier(.16,1,.3,1)',
            transitionDelay: `${i * 0.1}s`,
          }} />
        ))}
      </div>
    );
  }
  if (variant === 'glow') {
    return (
      <div ref={ref} style={{ padding: '20px 0', display: 'flex', justifyContent: 'center' }}>
        <div style={{
          width: `${Math.min(progress * 150, 100)}%`, maxWidth: 600, height: 1,
          background: 'linear-gradient(90deg, transparent, rgba(0,136,255,0.4), transparent)',
          transition: 'width 0.3s ease',
        }} />
      </div>
    );
  }
  return (
    <div ref={ref} style={{ padding: '20px 28px', display: 'flex', justifyContent: 'center' }}>
      <div style={{
        width: `${Math.min(progress * 120, 100)}%`, maxWidth: 200, height: 1,
        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.06), transparent)',
        transition: 'width 0.3s ease',
      }} />
    </div>
  );
}

/* ── PARALLAX SCROLL ELEMENT ── */
function ScrollRevealSection({ children, direction = 'up', delay = 0 }: { children: React.ReactNode; direction?: 'up' | 'left' | 'right' | 'scale'; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold: 0.1 });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  const transforms: Record<string, string> = {
    up: visible ? 'translateY(0)' : 'translateY(60px)',
    left: visible ? 'translateX(0)' : 'translateX(-60px)',
    right: visible ? 'translateX(0)' : 'translateX(60px)',
    scale: visible ? 'scale(1)' : 'scale(0.9)',
  };
  return (
    <div ref={ref} style={{
      opacity: visible ? 1 : 0,
      transform: transforms[direction],
      transition: `all 1s cubic-bezier(.16,1,.3,1) ${delay}s`,
    }}>{children}</div>
  );
}

/* ── SCROLL PROGRESS BAR ── */
function ScrollBar() {
  const [w, setW] = useState(0);
  useEffect(() => {
    const fn = () => { const h = document.documentElement.scrollHeight - window.innerHeight; setW(h > 0 ? (window.scrollY / h) * 100 : 0); };
    window.addEventListener('scroll', fn, { passive: true }); return () => window.removeEventListener('scroll', fn);
  }, []);
  return <div id="scroll-bar" style={{ width: `${w}%` }} />;
}

/* ── ANIMATED COUNTER ── */
function Counter({ end, suffix = '', decimals = 0 }: { end: number; suffix?: string; decimals?: number }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        const t0 = performance.now();
        const tick = (now: number) => {
          const p = Math.min((now - t0) / 2200, 1);
          const ease = 1 - Math.pow(1 - p, 4);
          setVal(parseFloat((ease * end).toFixed(decimals)));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        obs.disconnect();
      }
    }, { threshold: 0.5 });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, [end, decimals]);
  return <span ref={ref}>{decimals > 0 ? val.toFixed(decimals) : val.toLocaleString('en-US')}{suffix}</span>;
}

/* ═══════════════════════════════════════════════════
   SERVICE AREA MAP — SVG DMV region
   ═══════════════════════════════════════════════════ */
function ServiceAreaMap() {
  const [active, setActive] = useState<string | null>(null);
  // Hub: Columbia, MD at (350, 270). Scale ≈ 2.5 px per mile.
  // Inner ring: 50 mi (125 px). Outer ring: 80 mi (200 px).
  type Loc = { id: string; name: string; x: number; y: number; lp?: 't'|'b'|'l'|'r'; far?: boolean; hub?: boolean };
  const locations: Loc[] = [
    { id: 'columbia', name: 'Columbia, MD', x: 350, y: 270, hub: true },
    // North / Northeast
    { id: 'york', name: 'York, PA', x: 335, y: 110, lp: 't' },
    { id: 'westminster', name: 'Westminster', x: 305, y: 200, lp: 't' },
    { id: 'baltimore', name: 'Baltimore', x: 380, y: 200, lp: 't' },
    { id: 'belair', name: 'Bel Air', x: 450, y: 175, lp: 't' },
    { id: 'wilmington', name: 'Wilmington, DE', x: 535, y: 145, lp: 't' },
    // East
    { id: 'annapolis', name: 'Annapolis', x: 425, y: 295, lp: 'r' },
    { id: 'easton', name: 'Easton', x: 525, y: 305, lp: 't' },
    { id: 'oceancity', name: 'Ocean City', x: 660, y: 305, lp: 't', far: true },
    // South / Southeast
    { id: 'waldorf', name: 'Waldorf', x: 375, y: 370, lp: 'r' },
    { id: 'stmarys', name: "St. Mary's", x: 445, y: 465, lp: 'b' },
    // South-Southwest (DC + close NoVA)
    { id: 'dc', name: 'Washington, DC', x: 330, y: 345, lp: 'l' },
    { id: 'arlington', name: 'Arlington', x: 290, y: 365, lp: 'b' },
    { id: 'alexandria', name: 'Alexandria', x: 320, y: 395, lp: 'r' },
    // Southwest (NoVA outer)
    { id: 'fairfax', name: 'Fairfax', x: 250, y: 360, lp: 'l' },
    { id: 'manassas', name: 'Manassas', x: 215, y: 395, lp: 'l' },
    { id: 'fredericksburg', name: 'Fredericksburg', x: 260, y: 465, lp: 'b' },
    // West
    { id: 'leesburg', name: 'Leesburg', x: 215, y: 285, lp: 'l' },
    { id: 'frederick', name: 'Frederick', x: 250, y: 240, lp: 'l' },
    { id: 'hagerstown', name: 'Hagerstown', x: 130, y: 225, lp: 'l' },
  ];
  const labelOffsets = {
    t: { dx: 0, dy: -10, anchor: 'middle' as const },
    b: { dx: 0, dy: 16, anchor: 'middle' as const },
    l: { dx: -8, dy: 3, anchor: 'end' as const },
    r: { dx: 8, dy: 3, anchor: 'start' as const },
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
      <svg viewBox="40 60 660 470" style={{ width: '100%', maxWidth: 720, height: 'auto' }}>
        <defs>
          <radialGradient id="mapGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,136,255,0.18)" />
            <stop offset="55%" stopColor="rgba(0,136,255,0.05)" />
            <stop offset="100%" stopColor="rgba(0,136,255,0)" />
          </radialGradient>
          <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,136,255,0.55)" />
            <stop offset="100%" stopColor="rgba(0,136,255,0)" />
          </radialGradient>
        </defs>

        {/* Background glow */}
        <circle cx={350} cy={270} r={260} fill="url(#mapGlow)" />

        {/* Coverage radius rings */}
        <circle cx={350} cy={270} r={125} fill="none" stroke="rgba(0,136,255,0.18)" strokeWidth={1} strokeDasharray="2 5" />
        <circle cx={350} cy={270} r={200} fill="none" stroke="rgba(0,136,255,0.28)" strokeWidth={1.2} strokeDasharray="4 7" />

        {/* Radius labels */}
        <text x={350} y={138} textAnchor="middle" style={{ fontSize: 8, fill: 'rgba(0,136,255,0.55)', fontFamily: 'Inter', fontWeight: 700, letterSpacing: '2.5px' }}>~80 MI RADIUS</text>
        <text x={350} y={400} textAnchor="middle" style={{ fontSize: 7, fill: 'rgba(0,136,255,0.4)', fontFamily: 'Inter', fontWeight: 700, letterSpacing: '2px' }}>~50 MI</text>

        {/* Connection lines from hub to each location */}
        {locations.filter(l => !l.hub).map(l => (
          <line key={`ln-${l.id}`} x1={350} y1={270} x2={l.x} y2={l.y}
            stroke={l.far ? 'rgba(0,136,255,0.06)' : 'rgba(0,136,255,0.1)'} strokeWidth={1} strokeDasharray="1 3" />
        ))}

        {/* Hub glow */}
        <circle cx={350} cy={270} r={45} fill="url(#hubGlow)" />

        {/* Location pins */}
        {locations.map(l => {
          if (l.hub) {
            return (
              <g key={l.id}>
                <circle cx={l.x} cy={l.y} r={9} fill="#0088ff" opacity={0.9}>
                  <animate attributeName="r" values="9;14;9" dur="2.4s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.9;0.35;0.9" dur="2.4s" repeatCount="indefinite" />
                </circle>
                <circle cx={l.x} cy={l.y} r={5} fill="#fff" />
                <text x={l.x} y={l.y - 18} textAnchor="middle" style={{ fontSize: 12, fill: '#fff', fontFamily: 'Space Grotesk', fontWeight: 700 }}>Columbia, MD</text>
                <text x={l.x} y={l.y + 24} textAnchor="middle" style={{ fontSize: 8, fill: '#0088ff', fontFamily: 'Inter', fontWeight: 700, letterSpacing: '2.5px' }}>● HOME BASE</text>
              </g>
            );
          }
          const off = labelOffsets[l.lp || 't'];
          const isActive = active === l.id;
          return (
            <g key={l.id} onMouseEnter={() => setActive(l.id)} onMouseLeave={() => setActive(null)} style={{ cursor: 'pointer' }}>
              <circle cx={l.x} cy={l.y} r={isActive ? 5.5 : 3.5}
                fill={isActive ? '#0088ff' : 'rgba(0,136,255,0.7)'}
                stroke={isActive ? '#fff' : 'rgba(0,136,255,0.4)'} strokeWidth={1}
                style={{ transition: 'all 0.3s' }} />
              <text x={l.x + off.dx} y={l.y + off.dy} textAnchor={off.anchor}
                style={{ fontSize: 9.5, fill: isActive ? '#fff' : '#8e8ea0', fontFamily: 'Inter', fontWeight: isActive ? 700 : 500, transition: 'all 0.3s', pointerEvents: 'none' }}>
                {l.name}
              </text>
            </g>
          );
        })}
      </svg>
      {active && (
        <div style={{
          padding: '12px 24px', borderRadius: 4, background: 'rgba(0,136,255,0.08)',
          border: '1px solid rgba(0,136,255,0.2)', animation: 'fadeIn 0.3s ease',
        }}>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#fff' }}>{locations.find(l => l.id === active)?.name}</span>
          <span style={{ fontSize: 12, color: '#8e8ea0', marginLeft: 12 }}>We come to you</span>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   FILM TINT SIMULATOR
   ═══════════════════════════════════════════════════ */
function TintSimulator() {
  const [tint, setTint] = useState(35);
  const vlt = 100 - tint;
  const windowOpacity = tint / 100;
  const presets = [
    { label: '70%', value: 70, desc: 'Barely noticeable' },
    { label: '50%', value: 50, desc: 'Light shade' },
    { label: '35%', value: 35, desc: 'MD legal front' },
    { label: '20%', value: 20, desc: 'Popular choice' },
    { label: '5%', value: 5, desc: 'Limo dark' },
  ];
  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      {/* Quick presets */}
      <div className="rv" style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 40, flexWrap: 'wrap' }}>
        {presets.map(p => (
          <button key={p.value} onClick={() => setTint(100 - p.value)} style={{
            padding: '10px 20px', borderRadius: 4, cursor: 'pointer', transition: 'all 0.3s',
            background: vlt === p.value ? 'rgba(0,136,255,0.15)' : '#0a0a0f',
            border: vlt === p.value ? '1px solid rgba(0,136,255,0.4)' : '1px solid rgba(255,255,255,0.04)',
            color: vlt === p.value ? '#fff' : '#8e8ea0',
          }}>
            <span style={{ display: 'block', fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 800 }}>{p.label}</span>
            <span style={{ fontSize: 12, color: '#4a4a5a' }}>{p.desc}</span>
          </button>
        ))}
      </div>

      {/* Main simulator area */}
      <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.04)', background: 'linear-gradient(180deg, #0d0d14 0%, #080810 100%)' }}>
        {/* Ambient glow behind car */}
        <div style={{ position: 'absolute', top: '40%', left: '50%', transform: 'translate(-50%,-50%)', width: 400, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,136,255,0.06) 0%, transparent 70%)', pointerEvents: 'none' }} />

        {/* Car SVG - more detailed sedan */}
        <div style={{ padding: '40px 40px 20px', position: 'relative' }}>
          <svg viewBox="0 0 500 220" style={{ width: '100%', height: 'auto', maxHeight: 280 }}>
            <defs>
              <linearGradient id="bodyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2a2a35" />
                <stop offset="100%" stopColor="#18181f" />
              </linearGradient>
              <linearGradient id="tintGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={`rgba(20,15,40,${windowOpacity * 0.9})`} />
                <stop offset="100%" stopColor={`rgba(5,5,10,${windowOpacity})`} />
              </linearGradient>
              <linearGradient id="glassReflect" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={`rgba(160,160,255,${0.15 * (1 - windowOpacity * 0.7)})`} />
                <stop offset="50%" stopColor="rgba(160,160,255,0)" />
                <stop offset="100%" stopColor={`rgba(160,160,255,${0.08 * (1 - windowOpacity * 0.7)})`} />
              </linearGradient>
              <filter id="glow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>
            {/* Ground shadow */}
            <ellipse cx="250" cy="188" rx="200" ry="12" fill="rgba(0,0,0,0.3)" />
            {/* Ground line */}
            <line x1="30" y1="182" x2="470" y2="182" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
            {/* Car body */}
            <path d="M80,170 L88,170 L100,128 L130,105 L170,88 L185,82 L310,82 L335,90 L355,105 L380,128 L395,170 L415,170 L415,175 L80,175 Z" fill="url(#bodyGrad)" stroke="#3a3a48" strokeWidth="1" />
            {/* Lower body accent */}
            <path d="M90,170 L105,145 L395,145 L400,170 Z" fill="#1a1a24" opacity="0.5" />
            {/* Rear window */}
            <path d="M140,106 L170,88 L185,84 L198,84 L198,106 Z" fill="url(#tintGrad)" stroke="#4a4a5a" strokeWidth="0.5" />
            <path d="M140,106 L170,88 L185,84 L198,84 L198,106 Z" fill="url(#glassReflect)" />
            {/* Front side window */}
            <path d="M203,84 L305,84 L316,88 L330,98 L330,106 L203,106 Z" fill="url(#tintGrad)" stroke="#4a4a5a" strokeWidth="0.5" />
            <path d="M203,84 L305,84 L316,88 L330,98 L330,106 L203,106 Z" fill="url(#glassReflect)" />
            {/* Windshield (lighter tint) */}
            <path d="M335,100 L355,106 L375,125 L370,128 L340,106 Z" fill={`rgba(20,15,40,${windowOpacity * 0.2})`} stroke="#4a4a5a" strokeWidth="0.5" />
            <path d="M335,100 L355,106 L375,125 L370,128 L340,106 Z" fill="url(#glassReflect)" />
            {/* Door line */}
            <line x1="200" y1="84" x2="200" y2="168" stroke="#3a3a48" strokeWidth="0.8" />
            {/* Door handle */}
            <rect x="220" y="118" width="18" height="3" rx="1.5" fill="#4a4a5a" />
            {/* Headlight */}
            <path d="M390,132 L410,142 L410,158 L395,165 Z" fill="#2a2a35" stroke="#0088ff" strokeWidth="0.5" opacity="0.6" />
            <path d="M393,138 L406,144 L406,155 L396,160 Z" fill="rgba(0,136,255,0.15)" filter="url(#glow)" />
            {/* Tail light */}
            <path d="M92,135 L100,128 L100,162 L92,168 Z" fill="rgba(255,50,50,0.25)" stroke="rgba(255,50,50,0.4)" strokeWidth="0.5" />
            {/* Wheels */}
            <circle cx="145" cy="172" r="22" fill="#0a0a0f" stroke="#3a3a48" strokeWidth="2" />
            <circle cx="145" cy="172" r="16" fill="none" stroke="#2a2a35" strokeWidth="1.5" />
            <circle cx="145" cy="172" r="6" fill="#2a2a35" />
            {[0,60,120,180,240,300].map(a => <line key={a} x1={145+6*Math.cos(a*Math.PI/180)} y1={172+6*Math.sin(a*Math.PI/180)} x2={145+15*Math.cos(a*Math.PI/180)} y2={172+15*Math.sin(a*Math.PI/180)} stroke="#2a2a35" strokeWidth="2" />)}
            <circle cx="355" cy="172" r="22" fill="#0a0a0f" stroke="#3a3a48" strokeWidth="2" />
            <circle cx="355" cy="172" r="16" fill="none" stroke="#2a2a35" strokeWidth="1.5" />
            <circle cx="355" cy="172" r="6" fill="#2a2a35" />
            {[0,60,120,180,240,300].map(a => <line key={a} x1={355+6*Math.cos(a*Math.PI/180)} y1={172+6*Math.sin(a*Math.PI/180)} x2={355+15*Math.cos(a*Math.PI/180)} y2={172+15*Math.sin(a*Math.PI/180)} stroke="#2a2a35" strokeWidth="2" />)}
            {/* Side mirror */}
            <ellipse cx="340" cy="108" rx="8" ry="5" fill="#2a2a35" stroke="#3a3a48" strokeWidth="0.5" />
          </svg>
        </div>

        {/* Controls bar */}
        <div style={{ padding: '28px 40px 36px', borderTop: '1px solid rgba(255,255,255,0.04)', background: 'rgba(0,0,0,0.2)' }}>
          {/* Tint slider */}
          <div style={{ maxWidth: 500, margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', color: '#4a4a5a' }}>Tint Darkness</span>
              <span style={{ fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 800, color: '#fff' }}>{tint}<span style={{ fontSize: 12, color: '#0088ff' }}>%</span></span>
            </div>
            <input type="range" min={5} max={95} value={tint} onChange={(e) => setTint(Number(e.target.value))}
              style={{ width: '100%', cursor: 'pointer' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
              <span style={{ fontSize: 12, color: '#4a4a5a' }}>Light (5%)</span>
              <span style={{ fontSize: 12, color: '#0088ff', fontWeight: 600 }}>{vlt}% VLT</span>
              <span style={{ fontSize: 12, color: '#4a4a5a' }}>Limo (95%)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Info bar */}
      <div className="rv" style={{ display: 'flex', justifyContent: 'center', gap: 32, marginTop: 24, flexWrap: 'wrap' }}>
        {[
          { label: 'Visible Light', value: `${vlt}% VLT` },
          { label: 'Tint Darkness', value: `${tint}%` },
          { label: 'MD Legal Front', value: vlt >= 35 ? 'Yes' : 'No' },
        ].map((s, i) => (
          <div key={i} style={{ textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', color: '#4a4a5a', marginBottom: 4 }}>{s.label}</span>
            <span style={{ fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 800, color: s.label === 'MD Legal Front' ? (vlt >= 35 ? '#4ade80' : '#ff4d4d') : '#0088ff' }}>{s.value}</span>
          </div>
        ))}
      </div>

      <div style={{ textAlign: 'center', marginTop: 28 }}>
        <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{
          display: 'inline-block', padding: '15px 40px', borderRadius: 3,
          background: '#0088ff', color: '#fff', fontSize: 16, fontWeight: 700, textDecoration: 'none',
          boxShadow: '0 4px 30px rgba(0,136,255,0.3)',
        }}>Book Your Tint</a>
      </div>
    </div>
  );
}

/* ─ sale helper: returns the inflated "original" price (15% above actual, rounded to nearest $5) ─ */
const saleOrig = (p: number): number => Math.round(p * 1.15 / 5) * 5;

/* ═══ PRICING CALCULATOR ═══ */
function PriceCalculator() {
  const [vehicle, setVehicle] = useState('sedan');
  const [film, setFilm] = useState('ceramic');
  const [coverage, setCoverage] = useState('whole-no-wind');
  const [computerCut, setComputerCut] = useState(false);
  const [animPrice, setAnimPrice] = useState(0);
  const [address, setAddress] = useState('');
  const [travelMiles, setTravelMiles] = useState<number | null>(null);
  const [travelFee, setTravelFee] = useState<number | null>(null);
  const [travelLoading, setTravelLoading] = useState(false);
  const [travelError, setTravelError] = useState('');

  const prices: Record<string, Record<string, Record<string, number>>> = {
    coupe: {
      carbon: { 'all-sides': 55, 'windshield': 90, 'whole-no-wind': 145, 'whole': 235 },
      nano: { 'all-sides': 85, 'windshield': 125, 'whole-no-wind': 205, 'whole': 335 },
      ceramic: { 'all-sides': 130, 'windshield': 195, 'whole-no-wind': 315, 'whole': 510 },
    },
    sedan: {
      carbon: { 'two-sides': 75, 'all-sides': 120, 'windshield': 90, 'whole-no-wind': 215, 'whole': 305 },
      nano: { 'two-sides': 85, 'all-sides': 165, 'windshield': 130, 'whole-no-wind': 300, 'whole': 430 },
      ceramic: { 'two-sides': 130, 'all-sides': 260, 'windshield': 205, 'whole-no-wind': 455, 'whole': 660 },
    },
    truck: {
      carbon: { 'two-sides': 75, 'all-sides': 140, 'windshield': 130, 'whole-no-wind': 240, 'whole': 375 },
      nano: { 'two-sides': 100, 'all-sides': 195, 'windshield': 165, 'whole-no-wind': 350, 'whole': 520 },
      ceramic: { 'two-sides': 155, 'all-sides': 300, 'windshield': 255, 'whole-no-wind': 540, 'whole': 795 },
    },
  };

  const coverageOptions: Record<string, { id: string; label: string }[]> = {
    coupe: [
      { id: 'all-sides', label: 'All Sides' },
      { id: 'windshield', label: 'Windshield' },
      { id: 'whole-no-wind', label: 'Full Car (no windshield)' },
      { id: 'whole', label: 'Whole Car' },
    ],
    sedan: [
      { id: 'two-sides', label: 'Two Sides' },
      { id: 'all-sides', label: 'All Four Sides' },
      { id: 'windshield', label: 'Windshield' },
      { id: 'whole-no-wind', label: 'Full Car (no windshield)' },
      { id: 'whole', label: 'Whole Car' },
    ],
    truck: [
      { id: 'two-sides', label: 'Two Sides' },
      { id: 'all-sides', label: 'All Sides' },
      { id: 'windshield', label: 'Windshield' },
      { id: 'whole-no-wind', label: 'Full Car (no windshield)' },
      { id: 'whole', label: 'Whole Car' },
    ],
  };

  const filmNames: Record<string, string> = { carbon: 'Uviron Premium Carbon', nano: 'Nano Carbon PUREMAX', ceramic: 'Nano Ceramic KOOLMAX' };
  const vehicleNames: Record<string, string> = { coupe: 'Coupe', sedan: 'Sedan', truck: 'Truck / SUV' };

  // Fix coverage when switching vehicle types
  useEffect(() => {
    const opts = coverageOptions[vehicle];
    if (!opts.find(o => o.id === coverage)) setCoverage(opts[opts.length - 2]?.id || opts[0].id);
  }, [vehicle]);

  const basePrice = prices[vehicle]?.[film]?.[coverage] || 0;
  const tintPrice = basePrice + (computerCut ? 60 : 0);
  const grandTotal = tintPrice + (travelFee || 0);

  // Animate price counter
  useEffect(() => {
    const start = animPrice;
    const end = grandTotal;
    if (start === end) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - t0) / 400, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setAnimPrice(Math.round(start + (end - start) * ease));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [grandTotal]);

  // Haversine distance in miles between two lat/lon points
  const haversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 3958.8;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const calcTravel = async () => {
    const q = address.trim();
    if (!q) return;
    // Require a real place name, not just a number or a couple stray characters
    if (!/[a-zA-Z]{3,}/.test(q)) {
      setTravelError('Please enter a real address, city, or ZIP — e.g. "Annapolis, MD" or "21401".');
      return;
    }
    setTravelLoading(true);
    setTravelError('');
    setTravelFee(null);
    setTravelMiles(null);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&addressdetails=1&limit=1&countrycodes=us`, { headers: { 'User-Agent': '210tint-website' } });
      const data = await res.json();
      if (!data.length) { setTravelError('Address not found — try adding city and state (e.g. "Annapolis, MD")'); setTravelLoading(false); return; }

      const hit = data[0];
      // Reject vague / low-confidence matches (a bare number geocodes to random places)
      const okTypes = ['house', 'building', 'residential', 'place', 'boundary', 'highway', 'amenity', 'postcode'];
      const isPrecise = Number(hit.importance) >= 0.2 || okTypes.includes(hit.class) || hit.address?.postcode || hit.address?.city || hit.address?.town || hit.address?.road;
      if (!isPrecise) {
        setTravelError('Couldn’t find a precise match — please add a street, city and state (e.g. "123 Main St, Annapolis, MD").');
        setTravelLoading(false);
        return;
      }

      const straightMiles = haversine(39.2037, -76.8610, parseFloat(hit.lat), parseFloat(hit.lon));
      const driveMiles = Math.round(straightMiles * 1.2);
      // We serve the DMV — anything wildly far is almost certainly a bad address
      if (driveMiles > 150) {
        setTravelError(`That looks like it’s ~${driveMiles} mi away — outside our DMV service area, or the address may be wrong. Try adding city and state, or call (240) 338-7762.`);
        setTravelLoading(false);
        return;
      }

      setTravelMiles(driveMiles);
      setTravelFee(Math.round(driveMiles * 1.75));
    } catch { setTravelError('Could not calculate — check your connection and try again'); }
    setTravelLoading(false);
  };

  const btnStyle = (active: boolean): React.CSSProperties => ({
    padding: '12px 16px', borderRadius: 4, cursor: 'pointer', transition: 'all 0.3s cubic-bezier(.16,1,.3,1)',
    background: active ? 'rgba(0,136,255,0.15)' : '#101018',
    border: active ? '1px solid rgba(0,136,255,0.4)' : '1px solid rgba(255,255,255,0.04)',
    color: active ? '#fff' : '#8e8ea0', fontSize: 16, fontWeight: active ? 700 : 500,
    fontFamily: 'Inter', textAlign: 'left' as const,
  });

  return (
    <div>
      {/* Step 1: Vehicle */}
      <div className="rv" style={{ marginBottom: 28 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase', color: '#0088ff', marginBottom: 12 }}>① Vehicle Type</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {Object.entries(vehicleNames).map(([k, v]) => (
            <button key={k} onClick={() => setVehicle(k)} style={btnStyle(vehicle === k)}>
              <span style={{ display: 'block', fontFamily: 'Space Grotesk', fontSize: 16, fontWeight: 700 }}>{v}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Step 2: Film */}
      <div className="rv d1" style={{ marginBottom: 28 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase', color: '#0088ff', marginBottom: 12 }}>② Film Type</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {Object.entries(filmNames).map(([k, v]) => (
            <button key={k} onClick={() => setFilm(k)} style={btnStyle(film === k)}>
              <span style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '1px', color: film === k ? '#0088ff' : '#4a4a5a', marginBottom: 2 }}>{k === 'carbon' ? 'ENTRY' : k === 'nano' ? 'MID' : 'TOP TIER'}</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{v}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Step 3: Coverage */}
      <div className="rv d2" style={{ marginBottom: 28 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase', color: '#0088ff', marginBottom: 12 }}>③ Coverage</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8 }}>
          {coverageOptions[vehicle].map(o => (
            <button key={o.id} onClick={() => setCoverage(o.id)} style={btnStyle(coverage === o.id)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Computer Cut Add-on */}
      <div className="rv d3" style={{ marginBottom: 28 }}>
        <button onClick={() => setComputerCut(!computerCut)} style={{
          width: '100%', padding: '16px 20px', borderRadius: 4, cursor: 'pointer',
          background: computerCut ? 'rgba(0,136,255,0.1)' : '#101018',
          border: computerCut ? '1px solid rgba(0,136,255,0.3)' : '1px solid rgba(255,255,255,0.04)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          transition: 'all 0.3s', color: '#fff', textAlign: 'left',
        }}>
          <div>
            <span style={{ display: 'block', fontSize: 16, fontWeight: 600, fontFamily: 'Space Grotesk' }}>Computer-Cut Film</span>
            <span style={{ fontSize: 12, color: '#8e8ea0' }}>Pre-cut to exact window shapes. No blade touches your car.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 11, color: '#ef4444', textDecoration: 'line-through' }}>+${saleOrig(60)}</span>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 800, color: '#7dd3ff', textShadow: '0 0 10px rgba(0,136,255,0.6)' }}>+$60</span>
            </span>
            <div style={{ width: 20, height: 20, borderRadius: 4, border: computerCut ? '2px solid #0088ff' : '2px solid #4a4a5a', background: computerCut ? '#0088ff' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s', fontSize: 12, color: '#fff' }}>
              {computerCut && '✓'}
            </div>
          </div>
        </button>
      </div>

      {/* Travel Fee Calculator */}
      <div className="rv d3" style={{ marginBottom: 36 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase', color: '#0088ff', marginBottom: 12 }}>④ Mobile Travel Fee <span style={{ color: '#4a4a5a', fontWeight: 400, letterSpacing: 0, textTransform: 'none', fontSize: 11 }}>— optional, $1.75/mile</span></label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            value={address}
            onChange={e => { setAddress(e.target.value); setTravelFee(null); setTravelMiles(null); setTravelError(''); }}
            onKeyDown={e => e.key === 'Enter' && calcTravel()}
            placeholder="Your address or city (e.g. Annapolis, MD)"
            style={{ flex: 1, padding: '13px 16px', background: '#101018', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 4, color: '#eeeef2', fontSize: 15, outline: 'none', fontFamily: 'Inter' }}
          />
          <button onClick={calcTravel} disabled={travelLoading || !address.trim()} style={{
            padding: '13px 20px', borderRadius: 4, background: '#0088ff', border: 'none',
            color: '#fff', fontWeight: 700, fontSize: 14, cursor: address.trim() ? 'pointer' : 'default',
            opacity: address.trim() ? 1 : 0.4, whiteSpace: 'nowrap', transition: 'opacity 0.2s',
          }}>
            {travelLoading ? '...' : 'Calculate'}
          </button>
        </div>
        {travelError && <p style={{ color: '#f87171', fontSize: 13, marginTop: 8 }}>{travelError}</p>}
        {travelMiles !== null && travelFee !== null && (
          <div style={{ marginTop: 10, padding: '10px 14px', background: 'rgba(0,136,255,0.08)', border: '1px solid rgba(0,136,255,0.2)', borderRadius: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#8e8ea0', fontSize: 14 }}>~{travelMiles} miles from Columbia, MD</span>
            <span style={{ color: '#7dd3ff', fontWeight: 700, fontSize: 15, fontFamily: 'Space Grotesk' }}>+${travelFee} travel fee</span>
          </div>
        )}
      </div>

      {/* Price Display */}
      <div className="rv d4" style={{ textAlign: 'center', padding: '36px 28px', borderRadius: 8, background: 'linear-gradient(135deg, rgba(0,136,255,0.08), rgba(0,136,255,0.02))', border: '1px solid rgba(0,136,255,0.2)' }}>
        {travelFee !== null && travelFee > 0 && (
          <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 8px', color: '#8e8ea0', fontSize: 14 }}>
              <span>Tint service</span>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
                <span style={{ fontFamily: 'Space Grotesk', fontSize: 11, color: '#ef4444', textDecoration: 'line-through' }}>${saleOrig(tintPrice)}</span>
                <span style={{ fontFamily: 'Space Grotesk', fontWeight: 600, color: '#7dd3ff', textShadow: '0 0 8px rgba(0,136,255,0.5)' }}>${tintPrice}</span>
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 8px', color: '#8e8ea0', fontSize: 14 }}>
              <span>Travel fee (~{travelMiles} mi)</span><span style={{ fontFamily: 'Space Grotesk', fontWeight: 600, color: '#7dd3ff' }}>${travelFee}</span>
            </div>
            <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '4px 0' }} />
          </div>
        )}
        <span style={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase', color: '#4a4a5a', marginBottom: 4 }}>{travelFee !== null && travelFee > 0 ? 'Total' : 'Your Price'}</span>
        <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 16, color: '#ef4444', textDecoration: 'line-through', marginBottom: 4 }}>${saleOrig(grandTotal)}</div>
        <div style={{ fontFamily: 'Space Grotesk', fontSize: 56, fontWeight: 800, color: '#7dd3ff', lineHeight: 1, textShadow: '0 0 24px rgba(0,136,255,0.55)' }}>
          <span style={{ fontSize: 28, color: '#7dd3ff', verticalAlign: 'top' }}>$</span>{animPrice}
        </div>
        <div style={{ display: 'inline-block', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 2, padding: '2px 10px', color: '#f87171', fontSize: 11, fontWeight: 700, letterSpacing: '1px', marginTop: 6 }}>15% OFF</div>
        <p style={{ color: '#8e8ea0', fontSize: 16, marginTop: 10 }}>
          {vehicleNames[vehicle]} · {filmNames[film]} · {coverageOptions[vehicle].find(o => o.id === coverage)?.label}
          {computerCut && ' · Computer Cut'}
        </p>
        <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{
          display: 'inline-block', marginTop: 24, padding: '16px 44px', borderRadius: 3,
          background: '#0088ff', color: '#fff', fontSize: 16, fontWeight: 700, textDecoration: 'none',
          boxShadow: '0 4px 50px rgba(0,136,255,0.6), 0 0 30px rgba(0,136,255,0.35)',
        }}>Book for ${grandTotal}</a>
      </div>
    </div>
  );
}

/* BMW M8 giveaway — flip GIVEAWAY_LIVE to true at launch. Every date, address and entry number lives in
   src/giveaway.ts (taken from the lawyer's Official Rules). */
const GIVEAWAY_LIVE = false;
/* Public "coming soon" teaser + waitlist while the full giveaway stays hidden behind GIVEAWAY_LIVE */
const GIVEAWAY_TEASER = true;
/* Merch shop (Shopify — see src/shopify.ts). Hidden until launch. */
const SHOP_LIVE = false;
/* Private preview: add ?preview to any URL (e.g. 210tint.com/shop?preview or 210tint.com/rules?preview) to see
   the shop AND the full giveaway as they'll look at launch. It sticks for that browser tab only and asks search
   engines not to index what it shows. */
const PREVIEW = (() => {
  try {
    if (/[?&]preview\b/.test(window.location.search)) sessionStorage.setItem('210-shop-preview', '1');
    const on = sessionStorage.getItem('210-shop-preview') === '1';
    if (on) document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow');
    return on;
  } catch { return false; }
})();
const SHOP_ON = SHOP_LIVE || PREVIEW;
const GIVEAWAY_ON = GIVEAWAY_LIVE || PREVIEW;

/* ── NAV ── */
const NAV = [
  { id: 'home', label: 'Home' }, { id: 'portfolio', label: 'Portfolio' },
  { id: 'pricing', label: 'Pricing' }, { id: 'detailing', label: 'Detailing' },
  ...(SHOP_ON ? [{ id: 'shop', label: 'Shop' }] : []),
  { id: 'compare', label: 'Compare Films' },
  ...(GIVEAWAY_ON || GIVEAWAY_TEASER ? [{ id: 'bmw-giveaway', label: 'Giveaway' }] : []),
  { id: 'contact', label: 'Contact' },
];

/* Nav cart button — bag icon with an item count; opens the cart drawer. */
function CartButton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const { cart } = useCart();
  const count = cart?.totalQuantity || 0;
  return (
    <button className={className} onClick={() => cartActions.open()} aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
      style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', color: '#fff', padding: 6, alignItems: 'center', ...style }}>
      <Ico d={ICONS.bag} size={22} />
      {count > 0 && <span style={{ position: 'absolute', top: -2, right: -4, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: GH_BLUE, color: '#fff', fontSize: 11, fontWeight: 800, lineHeight: '18px', textAlign: 'center', fontFamily: 'Inter' }}>{count}</span>}
    </button>
  );
}

function Nav({ page, go }: { page: string; go: (p: string) => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [mob, setMob] = useState(false);
  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);
  const nav = (p: string) => { go(p); setMob(false); };
  return (
    <nav style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1000,
      background: scrolled ? 'rgba(5,5,7,0.9)' : 'transparent',
      backdropFilter: scrolled ? 'blur(24px)' : 'none',
      borderBottom: scrolled ? '1px solid rgba(255,255,255,0.04)' : 'none',
      transition: 'all 0.5s cubic-bezier(.16,1,.3,1)',
      padding: scrolled ? '12px 0' : '20px 0',
    }}>
      <div style={{ maxWidth: 1320, margin: '0 auto', padding: '0 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={() => nav('home')} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
          <img src="/210tintlogo.webp" alt="210 Tint" width={320} height={320} style={{ height: 64, width: 'auto', objectFit: 'contain' }} />
        </button>
        <div className="desk-nav" style={{ display: 'flex', alignItems: 'center', gap: SHOP_ON ? 26 : 32 }}>
          {NAV.map((n) => (
            <button key={n.id} onClick={() => nav(n.id)} style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: page === n.id ? '#0088ff' : '#8e8ea0',
              fontWeight: page === n.id ? 600 : 400, fontSize: 16, letterSpacing: '.3px',
              transition: 'color 0.3s', fontFamily: 'Inter',
              position: 'relative',
            }}>
              {n.label}
              {page === n.id && <span style={{ position: 'absolute', bottom: -6, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, #0088ff, #7dd3ff)', borderRadius: 1, animation: 'lineExpand 0.4s ease forwards', transformOrigin: 'left' }} />}
            </button>
          ))}
          {SHOP_ON && <CartButton style={{ display: 'flex' }} />}
          <a href="tel:2403387762" style={{
            display: 'flex', alignItems: 'center', gap: 6, color: '#7dd3ff', fontSize: 15,
            fontWeight: 600, textDecoration: 'none', transition: 'color 0.3s', fontFamily: 'Inter',
          }}>
            <Ico d={ICONS.phone} size={15} />(240) 338-7762
          </a>
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{
            background: '#0088ff', color: '#fff', padding: '10px 26px', borderRadius: 3,
            fontSize: 16, fontWeight: 600, textDecoration: 'none', transition: 'all 0.3s',
          }}>Book Now</a>
        </div>
        {SHOP_ON && <CartButton className="mob-cart" style={{ display: 'none', marginLeft: 'auto', marginRight: 6 }} />}
        <button className="mob-btn" onClick={() => setMob(!mob)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 8, display: 'none' }}>
          <div style={{ width: 22, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ height: 1.5, background: '#fff', transition: 'all 0.3s', transform: mob ? 'rotate(45deg) translateY(6.5px)' : 'none' }} />
            <span style={{ height: 1.5, background: '#fff', transition: 'all 0.3s', opacity: mob ? 0 : 1 }} />
            <span style={{ height: 1.5, background: '#fff', transition: 'all 0.3s', transform: mob ? 'rotate(-45deg) translateY(-6.5px)' : 'none' }} />
          </div>
        </button>
      </div>
      {mob && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'rgba(5,5,7,0.97)', backdropFilter: 'blur(30px)', borderBottom: '1px solid rgba(255,255,255,0.04)', padding: '16px 28px 24px' }}>
          {NAV.map((n) => <button key={n.id} onClick={() => nav(n.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '14px 0', background: 'none', border: 'none', cursor: 'pointer', color: page === n.id ? '#0088ff' : '#eee', fontSize: 16, fontWeight: 500, borderBottom: '1px solid rgba(255,255,255,0.03)' }}>{n.label}</button>)}
          <a href="tel:2403387762" style={{ display: 'block', marginTop: 16, background: 'rgba(0,136,255,0.1)', color: '#7dd3ff', padding: '14px', borderRadius: 3, textAlign: 'center', fontSize: 16, fontWeight: 700, textDecoration: 'none', border: '1px solid rgba(0,136,255,0.3)' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, verticalAlign: 'middle' }}><Ico d={ICONS.phone} size={16} />(240) 338-7762</span></a>
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 10, background: '#0088ff', color: '#fff', padding: '14px', borderRadius: 3, textAlign: 'center', fontSize: 16, fontWeight: 600, textDecoration: 'none' }}>Book Appointment</a>
        </div>
      )}
    </nav>
  );
}

/* ── SECTION HEADER ── */
function SH({ tag, title, sub, align = 'center' }: { tag: string; title: string; sub?: string; align?: string }) {
  return (
    <div className="rv" style={{ textAlign: align as any, marginBottom: 60 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, justifyContent: align === 'center' ? 'center' : 'flex-start' }}>
        <div style={{ width: 32, height: 1, background: '#0088ff', animation: 'accentLine 1s ease forwards' }} />
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '4px', textTransform: 'uppercase', color: '#0088ff' }}>{tag}</span>
        <div style={{ width: 32, height: 1, background: '#0088ff', animation: 'accentLine 1s ease forwards' }} />
      </div>
      <h2 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(28px,4vw,50px)', fontWeight: 800, letterSpacing: '-1.5px', lineHeight: 1.1 }}>{title}</h2>
      {sub && <p style={{ color: '#8e8ea0', fontSize: 16, maxWidth: align === 'center' ? 520 : 600, margin: align === 'center' ? '18px auto 0' : '18px 0 0', lineHeight: 1.8 }}>{sub}</p>}
    </div>
  );
}

/* ── FAQ ACCORDION ── */
function FAQ() {
  const [open, setOpen] = useState<number | null>(null);
  const faqs = [
    { q: 'What types of tint film do you offer?', a: 'We offer three tiers of UVIRON performance films: Premium Carbon for budget-friendly protection with a clean matte finish, Nano Carbon PUREMAX for enhanced heat rejection and durability, and Nano Ceramic KOOLMAX — our top tier — with maximum infrared heat rejection, crystal-clear clarity, and a lifetime warranty.' },
    { q: 'How long does window tinting take?', a: 'Most installations are completed in 1.5 to 3 hours depending on the vehicle type and number of windows. Full-vehicle tinting with windshield typically takes around 2.5 to 3 hours. We handle everything on-site at your location.' },
    { q: 'Do you really come to my location?', a: 'Yes — we come to your home, office, or anywhere convenient across the DMV. We also have a shop in Columbia, MD if you\'d rather drop your car off — we\'ll send the exact location when your appointment is confirmed. Either way works.' },
    { q: 'What is your warranty policy?', a: 'Our Nano Ceramic KOOLMAX film comes with a lifetime warranty covering bubbling, peeling, lifting, cracking, delamination, color fading, adhesive failure, and manufacturer defects with full labor included. Nano Carbon carries a 5–7 year warranty, and Premium Carbon carries a 3–5 year warranty.' },
    { q: 'Will window tint interfere with my electronics?', a: 'Not at all. All of our UVIRON films — Premium Carbon, Nano Carbon, and Nano Ceramic — are 100% signal-friendly. They will not interfere with GPS, Bluetooth, cell signals, toll transponders, or any other vehicle electronics.' },
    { q: 'How should I care for my new tint?', a: 'Avoid rolling your windows down for 5–7 days after installation to allow the adhesive to fully cure. Clean with a soft microfiber cloth and ammonia-free cleaner. Avoid abrasive materials. Small water bubbles during the first few weeks are normal and will disappear as the film cures.' },
    { q: 'Is window tinting legal in Maryland?', a: 'Maryland allows window tinting on rear side windows and the rear windshield at any darkness level. Front side windows must allow more than 35% of light through. The front windshield may only have tinting along the top AS-1 line (typically the top 5 inches). We can advise on the best legal options for your vehicle.' },
    { q: 'How do I book an appointment?', a: 'Booking takes under two minutes! Click "Book Now" anywhere on our site to schedule through Calendly. Select your preferred date, time, and location. You can also call us at (240) 338-7762 or email 210tints@gmail.com.' },
  ];
  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }} className="stagger-enter">
      {faqs.map((f, i) => (
        <div key={i} className={`faq-item${open === i ? ' active' : ''} rv d${(i % 4) + 1}`}>
          <button className="faq-toggle" onClick={() => setOpen(open === i ? null : i)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <span style={{ fontFamily: 'Space Grotesk', fontSize: 16, fontWeight: 800, color: '#0088ff', opacity: 0.4, minWidth: 28 }}>{String(i + 1).padStart(2, '0')}</span>
              <span style={{ fontFamily: 'Space Grotesk', fontSize: 17, fontWeight: 700 }}>{f.q}</span>
            </div>
            <div className="faq-icon">
              <span style={{ color: open === i ? '#fff' : '#0088ff', fontSize: 18, lineHeight: 1 }}>+</span>
            </div>
          </button>
          <div className="faq-answer">
            <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.9, paddingLeft: 44 }}>{f.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── FOOTER ── */
function Footer({ go }: { go: (p: string) => void }) {
  return (
    <footer style={{ background: '#0a0a0f', borderTop: '1px solid rgba(255,255,255,0.04)', padding: '72px 28px 36px', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 0, left: '10%', right: '10%', height: 1, background: 'linear-gradient(90deg, transparent, rgba(0,136,255,0.3), transparent)' }} />
      <div style={{ maxWidth: 1320, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 48 }}>
        <div>
          <div style={{ marginBottom: 20 }}>
            <img src="/210tintlogo.webp" alt="210 Tint" width={320} height={320} style={{ height: 80, width: 'auto', objectFit: 'contain' }} />
          </div>
          <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8, maxWidth: 280 }}>Columbia's tinting & detailing specialists. We come to you — or drop off at our Columbia shop.</p>
        </div>
        <div>
          <h4 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, letterSpacing: '3px', color: '#4a4a5a', marginBottom: 20, textTransform: 'uppercase' }}>Navigation</h4>
          {[
            { label: 'Portfolio', id: 'portfolio' }, { label: 'Pricing', id: 'pricing' },
            { label: 'Detailing', id: 'detailing' }, ...(SHOP_ON ? [{ label: 'Shop', id: 'shop' }] : []), { label: 'Compare Films', id: 'compare' }, { label: 'Contact', id: 'contact' },
          ].map(l => <button key={l.id} onClick={() => go(l.id)} style={{ display: 'block', background: 'none', border: 'none', cursor: 'pointer', color: '#8e8ea0', fontSize: 16, padding: '5px 0' }}>{l.label}</button>)}
        </div>
        <div>
          <h4 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, letterSpacing: '3px', color: '#4a4a5a', marginBottom: 20, textTransform: 'uppercase' }}>Resources</h4>
          {[...(GIVEAWAY_ON ? [{label:'Win a BMW M8',id:'bmw-giveaway'}] : []),{label:'Tint Simulator',id:'tint-simulator'},{label:'Starlight Headliner',id:'starlight'},{label:'✦ Starlight Sale — 15% Off',id:'starlight-sale'},{label:'Warranty',id:'warranty'},{label:'MD Tint Laws',id:'tint-laws'},{label:'Ceramic vs Carbon',id:'ceramic-vs-carbon'},{label:'Best Tint for Summer',id:'md-summer-tint'},...(GIVEAWAY_ON ? [{label:'Official Rules',id:'official-rules'}] : [])].map(l => { const hot = l.id==='starlight-sale'||l.id==='bmw-giveaway'; return <button key={l.id} onClick={() => go(l.id)} style={{ display: 'block', background: 'none', border: 'none', cursor: 'pointer', color: hot?'#7dd3ff':'#8e8ea0', fontSize: 16, padding: '5px 0', fontWeight: hot?600:400 }}>{l.label}</button>; })}
        </div>
        <div>
          <h4 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, letterSpacing: '3px', color: '#4a4a5a', marginBottom: 20, textTransform: 'uppercase' }}>Contact</h4>
          <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 2.2 }}>210tints@gmail.com<br/>(240) 338-7762<br/>Columbia, MD</p>
        </div>
        <div>
          <h4 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, letterSpacing: '3px', color: '#4a4a5a', marginBottom: 20, textTransform: 'uppercase' }}>Hours</h4>
          <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 2.2 }}>Mon — Sat: 6AM — 11PM<br/>Sun: By Appointment</p>
        </div>
      </div>
      <div style={{ maxWidth: 1320, margin: '56px auto 0', paddingTop: 24, borderTop: '1px solid rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <p style={{ color: '#4a4a5a', fontSize: 12 }}>© 2026 210 Tint. All rights reserved.</p>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          {[{ label: 'Privacy Policy', id: 'privacy' }, { label: 'Terms of Service', id: 'terms' }].map(l => (
            <button key={l.id} onClick={() => go(l.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4a4a5a', fontSize: 12, padding: 0 }}>{l.label}</button>
          ))}
        </div>
        <p style={{ color: '#4a4a5a', fontSize: 12 }}>Powered By <a href="https://peakdigi.net" target="_blank" rel="noreferrer" style={{ color: '#4a4a5a', textDecoration: 'none', borderBottom: '1px solid rgba(74,74,90,0.4)' }}>Peak Digital</a></p>
      </div>
    </footer>
  );
}

/* ═══════════════════════════════════════════════════
   HOME PAGE
   ═══════════════════════════════════════════════════ */
/* What the chatbot knows about the giveaway: only facts from the Official Rules (src/giveaway.ts), and only
   once the giveaway is live (or in ?preview). Before that it just points people to the waitlist. */
function giveawayBotInfo() {
  if (!GIVEAWAY_ON) return 'GIVEAWAY: A BMW M8 giveaway is coming soon. Do not give entry details, dates or rules yet. Invite them to join the list at 210tint.com/giveaway and say the official rules will be posted at launch.';
  const G = GIVEAWAY, promo = activePromo();
  const mail = G.mailAddress ? `${G.sponsor}, ${G.mailAddress}` : 'the mailing address on 210tint.com/giveaway';
  return `GIVEAWAY (${G.name}): Prize is a 2022 BMW M8 Competition plus $20,000 cash and a trip for two to Maryland (round-trip airfare and 2 hotel nights), or the winner can take $75,000 cash instead. Three ways to enter: (1) buy merch at 210tint.com/shop: ${G.perDollar} entries per $1, not counting tax or shipping; (2) book a 210 Tint service: the service total paid for one vehicle on one invoice (after discounts, before tax and fees) earns ${G.tiers.map(t => `${t.label} = ${fmtNum(t.entries)} entries`).join(', ')}, with no partial tiers; (3) free by mail: a handwritten postcard to ${mail} with first and last name, mailing address, date of birth, email, phone and "${G.name}" earns ${G.mailEntries} entries, each postcard mailed separately. No purchase necessary, and a purchase won't increase the chances of winning. Refunded, canceled or charged-back orders lose their entries. Entries open ${fmtDate(G.start)} at 12:00 AM EST and close ${fmtDate(G.end)} at 11:59 PM EST. Mail-ins must be postmarked by ${fmtDate(G.end)} and received by ${fmtDate(G.mailReceiveBy)}. The winner is drawn at random on or about ${fmtDate(G.draw)} by ${G.administrator}. Open to legal U.S. residents (including Washington, D.C.) 18 or older, but NOT residents of ${G.excludedStates.join(', ')} or U.S. territories.${promo ? ` RIGHT NOW: ${promo.mult}X entries on ${promo.appliesTo}, from ${fmtStamp(promo.start)} to ${fmtStamp(promo.end)}.` : ''} For anything else, point them to the Official Rules at 210tint.com/rules. Never promise anyone will win and never guess the odds.`;
}

/* ═══ GIVEAWAY-FIRST HOMEPAGE TOP (hero → how to enter → shop → features → culture) ═══
   Teaser mode (GIVEAWAY_LIVE=false): CTAs go to the waitlist, no countdown, no entry claims. */
const GH_BLUE = '#1e90ff', GH_BLUE2 = '#4cc3ff';
const ghDisplay: React.CSSProperties = { fontFamily: "'Archivo', 'Space Grotesk', sans-serif", fontStretch: '125%', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.5px' };
const ghScript: React.CSSProperties = { fontFamily: "'Kaushan Script', cursive", color: GH_BLUE, textTransform: 'none', textShadow: '0 0 28px rgba(30,144,255,0.55)' };
const Arrow = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
const Ico = ({ d, size = 34 }: { d: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const ICONS = {
  calendar: 'M7 3v3M17 3v3M4 9h16M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z',
  ticket: 'M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4V8ZM10 7v10',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4',
  van: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  diamond: 'M6 4h12l3 5-9 11L3 9l3-5ZM3 9h18M9 4l3 16M15 4l-3 16',
  thermo: 'M12 3a2 2 0 0 0-2 2v9.5a4 4 0 1 0 4 0V5a2 2 0 0 0-2-2ZM12 17v-6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3ZM8.5 12l2.5 2.5 4.5-5',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
  warn: 'M12 3 2 20h20L12 3ZM12 10v4M12 17h.01',
  checkCircle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12.5l2.5 2.5L16 9.5',
  xCircle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9 9l6 6M15 9l-6 6',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.3-.7-.7-2.3 2.5-2.5Z',
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.1 7.9 20 18M8.1 16.1 20 6',
  bag: 'M6 8h12l1 12H5L6 8ZM9 8V7a3 3 0 0 1 6 0v1',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  chat: 'M4 5h16v11H9l-5 4V5Z',
};

type HomeCard = { name: string; desc: string; price: string; img?: string; merch?: string; badge?: [string, string]; cta: string; href?: string; to?: string };

function GiveawayHome({ go }: { go: (p: string) => void }) {
  const LIVE = GIVEAWAY_ON;
  const now = Date.now();
  const opensSoon = LIVE && ENTRY_START.getTime() > now;     // launch announced, entries not open yet
  const showClock = LIVE && ENTRY_END.getTime() > now;
  const promo = LIVE ? activePromo() : null;
  const T1 = GIVEAWAY.tiers[0];
  // Visitors who ask for reduced motion get the still poster instead of the looping video.
  const reduceMotion = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CAL = 'https://calendly.com/210tints';
  const primaryCta = LIVE ? 'Enter Now' : 'Get Notified';
  const btnPrimary: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 10, padding: '15px 28px', background: GH_BLUE, color: '#fff', border: 'none', borderRadius: 3, cursor: 'pointer', textDecoration: 'none', ...ghDisplay, fontWeight: 800, fontSize: 13.5, letterSpacing: '1.5px', boxShadow: '0 8px 34px rgba(30,144,255,0.45)' };
  const btnGhost: React.CSSProperties = { ...btnPrimary, background: 'transparent', border: '1.5px solid rgba(255,255,255,0.85)', boxShadow: 'none' };
  // Merch cards come live from Shopify once the shop is on; until then the placeholders below show.
  const { items: shopItems } = useShopProducts();
  const liveMerch: HomeCard[] | null = SHOP_ON && shopItems?.length ? shopItems.slice(0, 2).map(p => ({
    name: p.title,
    desc: !p.description ? 'Official 210 Tint merch.' : p.description.length > 72 ? p.description.slice(0, 70).trimEnd() + '…' : p.description,
    price: formatMoney(p.priceRange.minVariantPrice),
    img: p.featuredImage ? sized(p.featuredImage.url, 640) : undefined,
    badge: entriesOf(p) ? [entriesOf(p), 'ENTRIES'] as [string, string] : undefined,
    cta: p.availableForSale ? 'Shop Now' : 'Sold Out',
    to: 'product:' + p.handle,
  })) : null;
  const products: HomeCard[] = [
    { name: 'Ceramic Tint Package', desc: 'Maximum heat rejection. Premium performance.', price: 'From $315', img: '/dodgecharger.webp', badge: [fmtNum(T1.entries) + '+', 'ENTRIES'], cta: 'Book Now', href: CAL },
    { name: 'Carbon Tint Package', desc: 'Great performance. Clean, classic look.', price: 'From $145', img: '/cars/dark-snowy-durango.webp', badge: [fmtNum(T1.entries), `AT $${T1.min}+`], cta: 'Book Now', href: CAL },
    // Placeholder merch (no prices until they're set) — replaced by live Shopify products when the shop is on.
    ...(liveMerch || [
      { name: '210 Tint Tee', desc: 'Premium cotton. Everyday fit. Rep the brand.', price: '', merch: 'TEE', badge: [String(GIVEAWAY.perDollar), 'PER $1'], cta: 'Dropping Soon' },
      { name: '210 Tint Hoodie', desc: 'Heavyweight. Premium quality. Built for the culture.', price: '', merch: 'HOODIE', badge: [String(GIVEAWAY.perDollar), 'PER $1'], cta: 'Dropping Soon' },
    ]),
  ];
  const features = [
    { i: ICONS.van, t: 'Mobile Service', s: 'We come to you' },
    { i: ICONS.diamond, t: 'Premium Films', s: 'UVIRON performance film' },
    { i: ICONS.thermo, t: 'Heat Rejection', s: 'Keep it cooler' },
    { i: ICONS.sun, t: 'UV Protection', s: 'Protects you & your interior' },
    { i: ICONS.shield, t: 'Lifetime Warranty', s: 'Peace of mind' },
  ];
  const steps = [
    { n: '01', i: ICONS.calendar, t: 'Book or Shop', d: 'Book a tint service or shop official 210 Tint merch.' },
    { n: '02', i: ICONS.ticket, t: 'Earn Entries', d: LIVE ? `${GIVEAWAY.perDollar} entries per $1 on merch, ${fmtNum(T1.entries)}+ per service of $${T1.min} or more, or ${GIVEAWAY.mailEntries} free by mail.` : 'Entries open at launch — get on the list so you know first.' },
    { n: '03', i: ICONS.trophy, t: 'Win the Car', d: LIVE ? 'One winner takes home the BMW M8 plus $20,000 cash, or $75,000 cash instead.' : 'One lucky winner takes home the BMW M8. Good luck!' },
  ];
  return (
    <div className="gh">
      <style>{`
        .gh-hero{position:relative;min-height:min(100vh,920px);display:flex;align-items:center;overflow:hidden;background:radial-gradient(ellipse 70% 60% at 75% 55%,rgba(30,144,255,0.22),transparent 70%),#050507}
        .gh-hero-img{position:absolute;right:0;bottom:0;width:78%;height:auto;max-height:100%;aspect-ratio:1672/941;object-fit:cover;object-position:center bottom;-webkit-mask-image:linear-gradient(to right,transparent 0%,#000 24%),linear-gradient(to bottom,transparent 0%,#000 22%);-webkit-mask-composite:source-in;mask-image:linear-gradient(to right,transparent 0%,#000 24%),linear-gradient(to bottom,transparent 0%,#000 22%);mask-composite:intersect}
        .gh-hero-tint{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,5,7,0.7) 0%,rgba(5,5,7,0.2) 22%,transparent 40%,transparent 78%,#050507 100%),linear-gradient(90deg,rgba(5,5,7,0.7) 0%,rgba(5,5,7,0.35) 38%,transparent 58%);pointer-events:none}
        .gh-clock{position:absolute;right:clamp(16px,7.5vw,108px);bottom:clamp(24px,3.5vh,36px);z-index:3}
        .gh-steps{display:grid;grid-template-columns:1fr auto 1fr auto 1fr;gap:20px;align-items:center}
        .gh-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
        .gh-feats{display:grid;grid-template-columns:repeat(5,1fr)}
        .gh-feat+.gh-feat{border-left:1px solid rgba(255,255,255,0.08)}
        .gh-culture{display:grid;grid-template-columns:1.1fr 1fr;min-height:440px}
        .gh-card:hover{border-color:rgba(30,144,255,0.55)!important;transform:translateY(-4px)}
        .gh-card:hover img{transform:scale(1.05)}
        @media(max-width:1000px){.gh-cards{grid-template-columns:repeat(2,1fr)}.gh-feats{grid-template-columns:repeat(3,1fr);row-gap:22px}.gh-feat:nth-child(4){border-left:none}}
        @media(max-width:860px){
          .gh-hero{flex-direction:column;align-items:stretch;min-height:0}
          .gh-hero-img{position:relative;width:100%;height:auto;aspect-ratio:16/10;object-position:50% 62%;order:2;-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 22%);mask-image:linear-gradient(to bottom,transparent 0%,#000 22%)}
          .gh-hero-tint{display:none}
          .gh-clock{position:relative;right:auto;bottom:auto;order:3;margin:-18px 16px 28px;align-self:center}
          .gh-steps{grid-template-columns:1fr;gap:22px}.gh-step-arrow{display:none}
          .gh-culture{grid-template-columns:1fr}.gh-culture-img{min-height:260px}
        }
        @media(max-width:560px){.gh-cards{grid-template-columns:1fr}.gh-feats{grid-template-columns:repeat(2,1fr)}.gh-feat{border-left:none!important}}
      `}</style>

      {/* ── HERO ── */}
      <section className="gh-hero">
        {reduceMotion
          ? <img className="gh-hero-img" src="/bmwm8-hero-poster.webp" alt="Black BMW M8 Competition coupe — the 210 Tint giveaway car" fetchPriority="high" />
          : <video className="gh-hero-img" src="/bmwm8-hero.mp4" poster="/bmwm8-hero-poster.webp" autoPlay muted loop playsInline preload="auto" aria-label="Black BMW M8 Competition coupe driving — the 210 Tint giveaway car" />}
        <div className="gh-hero-tint" />
        <div style={{ position: 'relative', zIndex: 2, width: '100%', maxWidth: 1320, margin: '0 auto', padding: 'clamp(150px,18vh,190px) 28px 64px', order: 1 }}>
          <div style={{ maxWidth: 780 }}>
            <div style={{ fontSize: 11.5, letterSpacing: '3.5px', color: '#c8c8d0', fontWeight: 700, marginBottom: 18, display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 10, animation: 'fadeUp .9s ease .2s both' }}>
              <span style={{ whiteSpace: 'nowrap' }}>CARS <span style={{ color: GH_BLUE }}>×</span> TINT <span style={{ color: GH_BLUE }}>×</span> CULTURE <span style={{ color: GH_BLUE }}>×</span> 210 TINT</span>
              {!LIVE && <span style={{ whiteSpace: 'nowrap', padding: '3px 10px', borderRadius: 2, background: 'rgba(30,144,255,0.16)', border: '1px solid rgba(30,144,255,0.5)', color: GH_BLUE2, letterSpacing: '2px' }}>COMING SOON</span>}
            </div>
            <h1 style={{ margin: 0, animation: 'fadeUp .9s ease .35s both' }}>
              <span style={{ ...ghDisplay, display: 'block', whiteSpace: 'nowrap', fontSize: 'clamp(42px,7.4vw,112px)', lineHeight: 0.92, color: '#fff', textShadow: '0 4px 30px rgba(0,0,0,0.5)' }}>210 Tint</span>
              <span style={{ ...ghScript, display: 'block', fontSize: 'clamp(46px,7.4vw,106px)', lineHeight: 1, marginTop: '-0.04em', whiteSpace: 'nowrap', transform: 'rotate(-3deg)', transformOrigin: 'left center' }}>Car Giveaway</span>
            </h1>
            <p style={{ ...ghDisplay, fontWeight: 800, fontSize: 'clamp(15px,1.7vw,21px)', letterSpacing: '0.5px', color: '#fff', margin: '22px 0 14px', animation: 'fadeUp .9s ease .5s both' }}>Book tint. Shop the drop. Enter to win.</p>
            <p style={{ color: '#b9b9c4', fontSize: 'clamp(14.5px,1.3vw,16.5px)', lineHeight: 1.7, maxWidth: 470, margin: '0 0 30px', animation: 'fadeUp .9s ease .6s both' }}>
              {LIVE ? 'Every qualifying purchase earns entries. Get premium tint, exclusive merch, and a chance to win a BMW M8 Competition.' : 'Our biggest giveaway ever is almost here: premium tint, exclusive merch, and a chance at a BMW M8 Competition. Get on the list to hear first.'}
            </p>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', animation: 'fadeUp .9s ease .7s both' }}>
              <button onClick={() => go('bmw-giveaway')} style={btnPrimary}>{primaryCta} <Arrow /></button>
              <a href={CAL} target="_blank" rel="noreferrer" style={btnGhost}>Book a Tint</a>
            </div>
            <p style={{ color: '#7a7a86', fontSize: 12, marginTop: 18 }}>
              {LIVE ? <>No purchase necessary. <button onClick={() => go('official-rules')} style={{ background: 'none', border: 'none', padding: 0, color: '#9a9aa5', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 }}>See official rules.</button></> : 'Giveaway launching soon. Official rules posted at launch.'}
            </p>
          </div>
        </div>
        <div className="gh-clock" style={{ padding: '16px 22px', background: 'rgba(5,5,7,0.78)', backdropFilter: 'blur(10px)', border: '1px solid rgba(30,144,255,0.4)', borderRadius: 6, boxShadow: '0 0 40px rgba(30,144,255,0.2)', textAlign: 'center' }}>
          {showClock ? (
            <><div style={{ fontSize: 10.5, letterSpacing: '3px', color: '#c8c8d0', fontWeight: 700, marginBottom: 12 }}>{opensSoon ? 'ENTRIES OPEN IN' : 'ENTRIES CLOSE IN'}</div><CountdownTimer target={opensSoon ? ENTRY_START : ENTRY_END} /></>
          ) : (
            <><div style={{ fontSize: 10.5, letterSpacing: '3px', color: '#c8c8d0', fontWeight: 700, marginBottom: 6 }}>DRAW DATE</div>
              <div style={{ ...ghDisplay, fontSize: 'clamp(17px,1.8vw,22px)', color: '#fff', letterSpacing: '0.5px' }}>{LIVE ? <>On or about <span style={{ color: GH_BLUE2 }}>{fmtShort(GIVEAWAY.draw)}</span></> : <>Announced <span style={{ color: GH_BLUE2 }}>Soon</span></>}</div></>
          )}
        </div>
      </section>

      {/* ── HOW TO ENTER ── */}
      <section style={{ padding: '72px 28px', borderTop: '1px solid rgba(255,255,255,0.06)', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#08080c' }}>
        <div style={{ maxWidth: 1320, margin: '0 auto' }}>
          {promo && <PromoBanner promo={promo} go={go} style={{ marginBottom: 36 }} />}
          <div className="rv" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 18, marginBottom: 42 }}>
            <div>
              <h2 style={{ ...ghDisplay, fontSize: 'clamp(30px,4.2vw,50px)', lineHeight: 1, margin: 0 }}>How to Enter</h2>
              <div style={{ fontSize: 12.5, letterSpacing: '3px', color: '#9a9aa5', fontWeight: 600, marginTop: 10 }}>IT'S SIMPLE. MORE WAYS TO ENTER.</div>
            </div>
            <div style={{ fontSize: 11.5, letterSpacing: '2px', fontWeight: 700, color: GH_BLUE2, borderLeft: `2px solid ${GH_BLUE}`, paddingLeft: 14 }}>
              {LIVE ? 'NO PURCHASE NECESSARY · FREE ENTRY BY MAIL' : 'LAUNCHING SOON · JOIN THE LIST'}
            </div>
          </div>
          <div className="gh-steps">
            {steps.map((s, i) => (
              <Fragment key={s.n}>
                <div className={`rv d${i + 1}`} style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                  <span style={{ ...ghDisplay, fontStyle: 'italic', fontSize: 'clamp(48px,5vw,68px)', lineHeight: 1, color: 'transparent', WebkitTextStroke: '1.5px rgba(255,255,255,0.28)' }}>{s.n}</span>
                  <span style={{ color: '#fff', flexShrink: 0 }}><Ico d={s.i} size={42} /></span>
                  <div>
                    <div style={{ ...ghDisplay, fontWeight: 800, fontSize: 16.5, color: '#fff', marginBottom: 6 }}>{s.t}</div>
                    <div style={{ color: '#9a9aa5', fontSize: 13.5, lineHeight: 1.55, maxWidth: 230 }}>{s.d}</div>
                  </div>
                </div>
                {i < steps.length - 1 && <span className="gh-step-arrow" style={{ color: '#5a5a66' }}><Arrow /></span>}
              </Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* ── BOOK TINT. SHOP THE DROP. ── */}
      <section style={{ padding: '76px 28px 64px' }}>
        <div style={{ maxWidth: 1320, margin: '0 auto' }}>
          <div className="rv" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, marginBottom: 30 }}>
            <div>
              <h2 style={{ ...ghDisplay, fontSize: 'clamp(28px,3.8vw,46px)', lineHeight: 1, margin: 0 }}>{LIVE ? 'Featured Ways to Enter' : <>Book Tint. <span style={{ color: GH_BLUE }}>Shop the Drop.</span></>}</h2>
              <div style={{ fontSize: 12.5, letterSpacing: '2.5px', color: '#9a9aa5', fontWeight: 600, marginTop: 10 }}>{LIVE ? 'BOOK A SERVICE OR SHOP MERCH. EVERY QUALIFYING PURCHASE EARNS ENTRIES.' : (liveMerch ? 'PREMIUM TINT NOW. OFFICIAL 210 TINT MERCH IS HERE.' : 'PREMIUM TINT NOW. OFFICIAL 210 TINT MERCH DROPPING SOON.')}</div>
            </div>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              {SHOP_ON && <button onClick={() => go('shop')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GH_BLUE2, fontSize: 12.5, fontWeight: 700, letterSpacing: '2px', display: 'inline-flex', alignItems: 'center', gap: 8 }}>SHOP ALL MERCH <Arrow /></button>}
              <button onClick={() => go('pricing')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GH_BLUE2, fontSize: 12.5, fontWeight: 700, letterSpacing: '2px', display: 'inline-flex', alignItems: 'center', gap: 8 }}>VIEW ALL PRICING <Arrow /></button>
            </div>
          </div>
          <div className="gh-cards">
            {products.map((p, i) => (
              <div key={p.name} className={`gh-card rv d${i + 1}`} style={{ background: '#0c0c12', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, overflow: 'hidden', display: 'flex', flexDirection: 'column', transition: 'border-color .3s, transform .3s' }}>
                <div style={{ position: 'relative', aspectRatio: '4/3', overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%,#1b1b24,#07070a 75%)' }}>
                  {p.img ? (
                    <img src={p.img} alt={p.name} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform .6s ease' }} />
                  ) : (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                      <img src="/210tintlogo.webp" alt="" style={{ width: '58%', maxWidth: 190, opacity: 0.95, transition: 'transform .6s ease' }} />
                      <span style={{ fontSize: 10.5, letterSpacing: '4px', color: '#6a6a76', fontWeight: 700 }}>OFFICIAL {p.merch}</span>
                    </div>
                  )}
                  {LIVE && p.badge && (
                    <div style={{ position: 'absolute', top: 12, right: 12, textAlign: 'center', padding: '6px 9px', background: 'rgba(5,5,7,0.82)', border: `1.5px solid ${GH_BLUE}`, borderRadius: 4, boxShadow: '0 0 18px rgba(30,144,255,0.45)' }}>
                      <div style={{ ...ghDisplay, fontSize: 20, lineHeight: 1, color: GH_BLUE2 }}>{p.badge[0]}</div>
                      <div style={{ fontSize: 8.5, letterSpacing: '1.5px', fontWeight: 800, color: '#fff', marginTop: 2 }}>{p.badge[1]}</div>
                    </div>
                  )}
                  {!LIVE && p.merch && (
                    <div style={{ position: 'absolute', top: 12, left: 12, padding: '4px 10px', background: GH_BLUE, borderRadius: 2, fontSize: 10, fontWeight: 800, letterSpacing: '1.5px', color: '#fff' }}>DROPPING SOON</div>
                  )}
                </div>
                <div style={{ padding: '18px 18px 20px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <div style={{ ...ghDisplay, fontWeight: 800, fontSize: 15.5, color: '#fff', marginBottom: 6 }}>{p.name}</div>
                  <div style={{ color: '#8e8ea0', fontSize: 13.5, lineHeight: 1.55, marginBottom: 18, flex: 1 }}>{p.desc}</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    {p.price && <span style={{ ...ghDisplay, fontWeight: 800, fontSize: 16, color: '#fff', letterSpacing: 0 }}>{p.price}</span>}
                    {p.href ? (
                      <a href={p.href} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', border: '1px solid rgba(255,255,255,0.3)', borderRadius: 3, color: '#fff', textDecoration: 'none', fontSize: 11.5, fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>{p.cta} <Arrow /></a>
                    ) : (
                      <button onClick={() => go(p.to || 'bmw-giveaway')} style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', background: 'rgba(30,144,255,0.14)', border: `1px solid ${GH_BLUE}`, borderRadius: 3, color: GH_BLUE2, cursor: 'pointer', fontSize: 11.5, fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>{p.cta}{p.to && <Arrow />}</button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURE STRIP ── */}
      <section style={{ padding: '30px 28px', background: '#0a0a10', borderTop: '1px solid rgba(255,255,255,0.06)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="gh-feats" style={{ maxWidth: 1320, margin: '0 auto' }}>
          {features.map(f => (
            <div key={f.t} className="gh-feat" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '6px clamp(12px,2vw,26px)' }}>
              <span style={{ color: '#fff', flexShrink: 0 }}><Ico d={f.i} size={30} /></span>
              <div>
                <div style={{ ...ghDisplay, fontWeight: 800, fontSize: 12.5, color: '#fff', letterSpacing: '0.5px' }}>{f.t}</div>
                <div style={{ fontSize: 11, letterSpacing: '1px', color: '#7a7a86', marginTop: 3, textTransform: 'uppercase' }}>{f.s}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── CAR CULTURE ── */}
      <section className="gh-culture" style={{ background: '#050507' }}>
        <div className="gh-culture-img" style={{ position: 'relative', overflow: 'hidden' }}>
          <img src="/cars/snowy-c63.webp" alt="Tinted Mercedes C63 with glowing red taillight" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '88% 82%', filter: 'brightness(0.5) contrast(1.2) saturate(1.15)' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent 45%,#050507 100%), radial-gradient(ellipse at 62% 55%,rgba(255,40,40,0.18),transparent 55%)' }} />
        </div>
        <div className="rv" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'clamp(40px,6vw,80px) clamp(28px,5vw,72px)' }}>
          <div style={{ fontSize: 11.5, letterSpacing: '4px', color: GH_BLUE2, fontWeight: 700, marginBottom: 14 }}>MORE THAN TINT</div>
          <h2 style={{ margin: 0, lineHeight: 0.98 }}>
            <span style={{ ...ghDisplay, display: 'block', fontSize: 'clamp(30px,4vw,50px)' }}>A Stronger</span>
            <span style={{ ...ghDisplay, display: 'block', fontSize: 'clamp(30px,4vw,50px)' }}>Car Culture</span>
            <span style={{ ...ghScript, display: 'block', fontSize: 'clamp(40px,5.4vw,68px)', transform: 'rotate(-3deg)', transformOrigin: 'left center', marginTop: 2 }}>Together</span>
          </h2>
          <p style={{ color: '#a5a5b0', fontSize: 15.5, lineHeight: 1.75, maxWidth: 460, margin: '22px 0 28px' }}>
            210 Tint is built on a passion for clean builds, quality tint, and a thriving car community across the DMV. This giveaway is our way of giving back. Thank you for being part of the 210 Tint family.
          </p>
          <div><button onClick={() => go('bmw-giveaway')} style={btnPrimary}>{primaryCta} <Arrow /></button></div>
        </div>
      </section>
    </div>
  );
}

function HomePage({ go }: { go: (p: string) => void }) {
  useReveal();

  const process = [
    { num: '01', title: 'Book Online', desc: 'Pick your vehicle, film, and date — under 2 minutes.' },
    { num: '02', title: 'We Come To You', desc: 'Certified techs arrive anywhere in the DMV.' },
    { num: '03', title: 'Precision Install', desc: 'Computer-cut UVIRON film, no blade on your car.' },
    { num: '04', title: 'Drive Protected', desc: '99% UV blocked. Backed by a lifetime warranty.' },
  ];

  const whyUs = [
    { title: 'We Come to You', desc: 'We bring everything to your home or office — or drop your car at our Columbia shop. Your call.' },
    { title: '5-Star Google Rating', desc: '100+ five-star reviews. Professional service on every single job.' },
    { title: '100% Satisfaction Guarantee', desc: 'Every installation backed by our guarantee. If anything is off, we fix it at no charge — no questions asked.' },
    { title: 'UVIRON Performance Films', desc: 'KOOLMAX nano-ceramic blocks up to 89% infrared heat and 99% UV radiation.' },
    { title: 'Transparent Pricing', desc: 'No hidden fees. Flat rates for every vehicle type published on our site.' },
    { title: 'Full DMV Coverage', desc: 'Howard, Montgomery, PG County, Baltimore, DC, and Northern Virginia.' },
  ];

  const testimonials = [
    { name: 'Ben', text: 'I highly recommend 210 Tint. One thing that stood out was how transparent they were with pricing. Customer service was fantastic and the quality came out great.', time: '1 week ago' },
    { name: 'Divya K.', text: 'Omar did a great job with the tint on my car. Professional, on time, and the install came out really clean. Smooth and convenient process.', time: '2 weeks ago' },
    { name: 'Wence M.', text: 'Very professional and took into account every minor detail. By far the best tint experience I have had in the DMV.', time: '3 weeks ago' },
    { name: 'Ryan', text: 'Very knowledgeable. Did an amazing job on my vehicle. Highly recommended — will be back for more.', time: '1 week ago' },
    { name: 'Jordan M.', text: 'Professional job and took his time to ensure nothing went wrong. Highly recommend to anyone looking to tint their vehicle.', time: '2 months ago' },
    { name: 'Tyler R.', text: 'Very experienced and professional. Got the job done efficiently. Recommend for all your tinting needs.', time: '2 months ago' },
  ];

  return (
    <div>
      {/* ═══ GIVEAWAY-FIRST TOP (Omar mockup) ═══ */}
      <GiveawayHome go={go} />

      {/* ═══ GOOGLE REVIEWS SLIDER ═══ */}
      <section style={{ padding: '120px 0', background: '#0a0a0f', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ padding: '0 28px' }}>
            <div className="rv-blur"><SH tag="Google Reviews" title="Trusted Across the DMV" /></div>
            <ScrollRevealSection direction="scale" delay={0.2}>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16, marginTop: -36, marginBottom: 52, flexWrap: 'wrap' }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}>
                  <span style={{ background: 'linear-gradient(135deg, #4285F4, #34A853, #FBBC05, #EA4335)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontFamily: 'Arial' }}>G</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', gap: 3 }}>
                    {[1,2,3,4,5].map(s => <span key={s} style={{ color: '#FFD700', fontSize: 18 }}>&#9733;</span>)}
                  </div>
                  <span style={{ fontSize: 12, color: '#8e8ea0', marginTop: 2 }}><strong style={{ color: '#fff', fontFamily: 'Space Grotesk' }}>5.0</strong> out of 5 · 100+ reviews on Google</span>
                </div>
              </div>
            </ScrollRevealSection>
          </div>
          {/* Auto-scrolling review marquee */}
          <div style={{ overflow: 'hidden', position: 'relative' }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 80, background: 'linear-gradient(to right, #0a0a0f, transparent)', zIndex: 5, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 80, background: 'linear-gradient(to left, #0a0a0f, transparent)', zIndex: 5, pointerEvents: 'none' }} />
            <div className="review-track" style={{ display: 'flex', gap: 16, animation: 'reviewSlide 35s linear infinite', width: 'max-content', padding: '10px 0' }}>
              {[...testimonials, ...testimonials].map((t, i) => (
                <div key={i} style={{
                  minWidth: 340, maxWidth: 340, padding: '28px', borderRadius: 4,
                  border: '1px solid rgba(255,255,255,0.04)', background: '#0d0d14', flexShrink: 0,
                  transition: 'all 0.4s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,136,255,0.2)'; e.currentTarget.style.transform = 'translateY(-4px)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.04)'; e.currentTarget.style.transform = 'translateY(0)'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <div style={{ display: 'flex', gap: 3 }}>{[1,2,3,4,5].map(s => <span key={s} style={{ color: '#FFD700', fontSize: 11 }}>&#9733;</span>)}</div>
                    <div style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900 }}>
                      <span style={{ background: 'linear-gradient(135deg, #4285F4, #34A853, #FBBC05, #EA4335)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontFamily: 'Arial' }}>G</span>
                    </div>
                  </div>
                  <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8, marginBottom: 20, fontStyle: 'italic' }}>"{t.text}"</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #0088ff, #60a5fa)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, color: '#fff' }}>{t.name[0]}</div>
                    <div>
                      <span style={{ fontSize: 16, fontWeight: 600, display: 'block' }}>{t.name}</span>
                      <span style={{ fontSize: 12, color: '#4a4a5a' }}>{t.time} · via Google</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══ WHY US ═══ */}
      <section style={{ padding: '120px 28px', background: '#0a0a0f', position: 'relative', overflow: 'hidden' }}>
        <div style={{ maxWidth: 1320, margin: '0 auto', position: 'relative', zIndex: 1 }}>
          <SH tag="The Difference" title="Why Clients Choose 210 Tint" sub="Professional tinting backed by the best films and transparent pricing." />
          <div className="rv" style={{ display: 'flex', justifyContent: 'center', marginTop: -32, marginBottom: 48 }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 12, padding: '14px 30px', borderRadius: 100,
              background: 'linear-gradient(90deg, rgba(0,136,255,0.18), rgba(0,136,255,0.08))',
              border: '1px solid rgba(0,136,255,0.5)',
              boxShadow: '0 0 30px rgba(0,136,255,0.35), inset 0 0 20px rgba(0,136,255,0.08)',
              animation: 'guaranteeGlow 2.6s ease-in-out infinite',
            }}>
              <span style={{ color: '#7dd3ff', display: 'flex' }}><Ico d={ICONS.shield} size={24} /></span>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 'clamp(15px,2.2vw,19px)', color: '#fff', letterSpacing: '0.3px' }}>
                100% <span style={{ color: '#7dd3ff', textShadow: '0 0 16px rgba(0,136,255,0.7)' }}>Satisfaction Guarantee</span>
              </span>
            </div>
          </div>
          <style>{`@keyframes guaranteeGlow{0%,100%{box-shadow:0 0 24px rgba(0,136,255,0.28),inset 0 0 20px rgba(0,136,255,0.06)}50%{box-shadow:0 0 46px rgba(0,136,255,0.5),inset 0 0 24px rgba(0,136,255,0.12)}}`}</style>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(360px,1fr))', gap: 12 }}>
            {whyUs.map((w, i) => (
              <div key={i} className={`${i % 2 === 0 ? 'rv-l' : 'rv-r'} d${(i % 4) + 1} tilt-card`} style={{
                padding: '32px 28px', border: '1px solid rgba(255,255,255,0.04)', borderRadius: 3,
                cursor: 'default', background: '#0d0d14', position: 'relative', overflow: 'hidden',
              }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,136,255,0.25)'; e.currentTarget.style.boxShadow = '0 20px 50px rgba(0,0,0,0.3), 0 0 30px rgba(0,136,255,0.06)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.04)'; e.currentTarget.style.boxShadow = 'none'; }}
              >
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, transparent, #0088ff, transparent)', opacity: 0, transition: 'opacity 0.5s' }}
                  ref={(el) => { if (el) { el.parentElement!.addEventListener('mouseenter', () => el.style.opacity = '1'); el.parentElement!.addEventListener('mouseleave', () => el.style.opacity = '0'); }}} />
                <div style={{ width: 40, height: 2, background: '#0088ff', marginBottom: 20, transition: 'width 0.5s ease' }}
                  ref={(el) => { if (el) { el.parentElement!.addEventListener('mouseenter', () => el.style.width = '60px'); el.parentElement!.addEventListener('mouseleave', () => el.style.width = '40px'); }}} />
                <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700, marginBottom: 10 }}>{w.title}</h3>
                <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8 }}>{w.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ HOW IT WORKS — condensed timeline ═══ */}
      <SectionDivider variant="glow" />
      <section style={{ padding: '70px 28px 80px', maxWidth: 1100, margin: '0 auto' }}>
        <SH tag="The Process" title="How It Works" sub="From booking to drive-away in four steps." />
        <div className="rv" style={{ position: 'relative', marginTop: 40 }}>
          {/* Horizontal connector line */}
          <div className="how-line" style={{
            position: 'absolute', left: '10%', right: '10%', top: 30, height: 2,
            background: 'linear-gradient(90deg, transparent, rgba(0,136,255,0.35), rgba(0,136,255,0.35), transparent)',
            zIndex: 0,
          }} />
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))',
            gap: 24, position: 'relative', zIndex: 1,
          }}>
            {process.map((p, i) => (
              <div key={i} className={`rv d${i + 1}`} style={{ textAlign: 'center', padding: '0 8px' }}>
                <div style={{
                  width: 60, height: 60, borderRadius: '50%', margin: '0 auto 18px',
                  background: '#0a0a0f', border: '1.5px solid rgba(0,136,255,0.4)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: 'Space Grotesk', fontSize: 17, fontWeight: 800, color: '#0088ff',
                  boxShadow: '0 0 28px rgba(0,136,255,0.18)',
                  position: 'relative', zIndex: 2,
                }}>{p.num}</div>
                <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 16, fontWeight: 700, marginBottom: 8 }}>{p.title}</h3>
                <p style={{ color: '#8e8ea0', fontSize: 13.5, lineHeight: 1.65, maxWidth: 200, margin: '0 auto' }}>{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ MOBILE GARAGE NOTICE ═══ */}
      <section style={{ padding: '0 28px 80px', maxWidth: 1320, margin: '0 auto' }}>
        <div className="rv" style={{
          padding: '28px 36px', borderRadius: 4,
          border: '1px solid rgba(251,191,36,0.25)',
          background: 'rgba(251,191,36,0.04)',
          display: 'flex', gap: 20, alignItems: 'flex-start',
        }}>
          <span style={{ color: '#fbbf24', flexShrink: 0, marginTop: 2, display: 'flex' }}><Ico d={ICONS.warn} size={28} /></span>
          <div>
            <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 17, marginBottom: 8, color: '#fbbf24' }}>
              Mobile Jobs — Garage or Covered Space Strongly Recommended
            </h3>
            <p style={{ color: '#8e8ea0', fontSize: 14, lineHeight: 1.8, margin: 0 }}>
              When we come to you, working outdoors without a garage or covered space significantly increases the chance of minor imperfections — dust, debris, or wind can affect adhesion and film clarity during install. We always do our absolute best, but{' '}
              <strong style={{ color: '#e5e5e5' }}>we cannot guarantee a flawless result on an open-air mobile job.</strong>
              {' '}If you have access to a garage, carport, or covered parking, please have the vehicle there at the time of your appointment. It makes a real difference.
            </p>
          </div>
        </div>
      </section>

      {/* ═══ SERVICE AREA MAP ═══ */}
      <section style={{ padding: '120px 28px', background: '#0a0a0f', position: 'relative', overflow: 'hidden' }}>
        <div style={{ maxWidth: 1000, margin: '0 auto', position: 'relative', zIndex: 1 }}>
          <div className="rv-blur"><SH tag="Coverage" title="Serving the DMV & Beyond" sub="All of Maryland, DC, Northern Virginia, the Eastern Shore, southern PA & northern Delaware — anywhere within ~80 miles of Columbia. We come to you." /></div>
          <div className="rv"><ServiceAreaMap /></div>
        </div>
      </section>

      {/* ═══ STARLIGHT SALE BANNER ═══ */}
      <section style={{ padding: '0 28px', maxWidth: 1320, margin: '0 auto 0' }}>
        <div className="rv" onClick={() => go('starlight-sale')} style={{
          cursor: 'pointer', borderRadius: 6, overflow: 'hidden', position: 'relative',
          background: 'linear-gradient(120deg, #0a1018 0%, #0a1828 40%, #0a1018 100%)',
          border: '1px solid rgba(0,136,255,0.35)',
          boxShadow: '0 0 60px rgba(0,136,255,0.12), 0 0 0 1px rgba(0,136,255,0.08)',
          padding: 'clamp(28px,4vw,48px) clamp(24px,4vw,52px)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24,
        }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 80px rgba(0,136,255,0.22), 0 0 0 1px rgba(0,136,255,0.2)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 60px rgba(0,136,255,0.12), 0 0 0 1px rgba(0,136,255,0.08)'; }}
        >
          {/* Glow orbs */}
          <div style={{ position: 'absolute', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,136,255,0.18) 0%, transparent 70%)', top: -100, left: -60, pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', width: 200, height: 200, borderRadius: '50%', background: 'radial-gradient(circle, rgba(167,139,250,0.12) 0%, transparent 70%)', bottom: -60, right: 80, pointerEvents: 'none' }} />
          {/* Stars sprinkle */}
          {[...Array(18)].map((_, i) => (
            <div key={i} style={{ position: 'absolute', width: i % 3 === 0 ? 3 : 2, height: i % 3 === 0 ? 3 : 2, borderRadius: '50%', background: '#fff', opacity: 0.15 + (i % 5) * 0.08, left: `${5 + (i * 5.3) % 88}%`, top: `${10 + (i * 13.7) % 80}%`, pointerEvents: 'none' }} />
          ))}
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.35)', color: '#f87171', borderRadius: 3, padding: '3px 12px', fontSize: 11, fontWeight: 800, letterSpacing: '2px', textTransform: 'uppercase' }}>Save 15%</span>
              <span style={{ color: '#0088ff', fontSize: 20 }}>✦</span>
              <span style={{ color: '#7dd3ff', fontSize: 13, fontWeight: 600, letterSpacing: '1px' }}>Starlight Headliner Sale</span>
            </div>
            <h2 style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 'clamp(26px,4vw,48px)', lineHeight: 1.1, marginBottom: 10 }}>
              Turn Your Ceiling Into a<br /><span className="grad-text">Night Sky — 15% Off</span>
            </h2>
            <p style={{ color: '#8e8ea0', fontSize: 16, maxWidth: 480 }}>
              Fiber optic starlight install starting at <span style={{ color: '#fff', fontWeight: 600 }}>$800</span> (was $950). Every package, every car.
            </p>
          </div>
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, flexShrink: 0 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 56, lineHeight: 1, color: '#fff' }}>15%</div>
              <div style={{ color: '#7dd3ff', fontWeight: 700, fontSize: 14, letterSpacing: '2px', textTransform: 'uppercase' }}>Off Starlight</div>
            </div>
            <div style={{ background: '#0088ff', color: '#fff', padding: '13px 32px', borderRadius: 3, fontWeight: 700, fontSize: 15, boxShadow: '0 4px 30px rgba(0,136,255,0.4)', whiteSpace: 'nowrap' }}>
              See Sale Prices →
            </div>
          </div>
        </div>
      </section>

      {/* ═══ FAQ ═══ */}
      <SectionDivider variant="dots" />
      <section style={{ padding: '100px 28px 140px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ maxWidth: 1320, margin: '0 auto', position: 'relative', zIndex: 1 }}>
          <div className="rv-blur"><SH tag="FAQ" title="Frequently Asked Questions" sub="Everything you need to know about our window tinting service." /></div>
          <FAQ />
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section style={{ padding: '120px 28px', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, rgba(0,136,255,0.08) 0%, transparent 60%)' }} />
        <div className="rv" style={{ maxWidth: 560, margin: '0 auto', position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, justifyContent: 'center' }}>
            <div style={{ width: 24, height: 1, background: '#0088ff', animation: 'accentLine 1s ease forwards' }} />
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '4px', textTransform: 'uppercase', color: '#0088ff' }}>Ready?</span>
            <div style={{ width: 24, height: 1, background: '#0088ff', animation: 'accentLine 1s ease forwards' }} />
          </div>
          <h2 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(30px,4.5vw,52px)', fontWeight: 800, letterSpacing: '-1.5px', marginBottom: 20, lineHeight: 1.1 }}>
            Elevate Your <span className="grad-text">Vehicle</span>
          </h2>
          <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8, marginBottom: 44 }}>Schedule online in under two minutes. We come to you — or drop off at our Columbia shop.</p>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{ background: '#0088ff', color: '#fff', padding: '16px 44px', borderRadius: 3, fontSize: 16, fontWeight: 700, textDecoration: 'none', boxShadow: '0 4px 40px rgba(0,136,255,0.35)' }}>Book Your Appointment</a>
            <button onClick={() => go('contact')} style={{ background: 'transparent', color: '#fff', padding: '16px 44px', borderRadius: 3, border: '1px solid rgba(255,255,255,0.1)', fontSize: 16, fontWeight: 500, cursor: 'pointer', transition: 'all 0.4s cubic-bezier(.16,1,.3,1)' }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,136,255,0.5)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; e.currentTarget.style.transform = 'translateY(0)'; }}
            >Get In Touch</button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ═══ PORTFOLIO ═══ */
/* ═══ LIGHTBOX ═══ */
function Lightbox({ images, startIndex, onClose }: { images: { name: string; film: string; img: string }[]; startIndex: number; onClose: () => void }) {
  const [idx, setIdx] = useState(startIndex);
  const [touchStart, setTouchStart] = useState(0);
  const cur = images[idx];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx(i => (i + 1) % images.length);
      if (e.key === 'ArrowLeft') setIdx(i => (i - 1 + images.length) % images.length);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, []);
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 99990, background: 'rgba(0,0,0,0.92)', backdropFilter: 'blur(20px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', animation: 'fadeIn 0.3s ease', cursor: 'zoom-out' }}
      onTouchStart={(e) => setTouchStart(e.touches[0].clientX)}
      onTouchEnd={(e) => { const diff = e.changedTouches[0].clientX - touchStart; if (Math.abs(diff) > 50) { setIdx(i => diff > 0 ? (i - 1 + images.length) % images.length : (i + 1) % images.length); } }}>
      {/* Close button */}
      <button onClick={onClose} style={{ position: 'absolute', top: 20, right: 24, background: 'none', border: 'none', color: '#fff', fontSize: 28, cursor: 'pointer', zIndex: 10, opacity: 0.7 }}>✕</button>
      {/* Counter */}
      <span style={{ position: 'absolute', top: 24, left: 24, fontSize: 13, color: '#8e8ea0', fontFamily: 'Space Grotesk' }}>{idx + 1} / {images.length}</span>
      {/* Image */}
      <img key={idx} src={cur.img} alt={cur.name} width={1200} height={800} onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '90vw', maxHeight: '75vh', objectFit: 'contain', borderRadius: 6, cursor: 'default', animation: 'fadeIn 0.3s ease' }} />
      {/* Info */}
      <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 20, textAlign: 'center' }}>
        <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20, color: '#fff' }}>{cur.name}</h3>
        <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', color: '#0088ff' }}>{cur.film}</span>
      </div>
      {/* Nav arrows */}
      {images.length > 1 && <>
        <button onClick={(e) => { e.stopPropagation(); setIdx(i => (i - 1 + images.length) % images.length); }} style={{ position: 'absolute', left: 20, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', width: 48, height: 48, borderRadius: '50%', cursor: 'pointer', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,136,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}>&lsaquo;</button>
        <button onClick={(e) => { e.stopPropagation(); setIdx(i => (i + 1) % images.length); }} style={{ position: 'absolute', right: 20, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', width: 48, height: 48, borderRadius: '50%', cursor: 'pointer', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,136,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}>&rsaquo;</button>
      </>}
    </div>
  );
}

function PortfolioPage() {
  useReveal();
  const [lightbox, setLightbox] = useState<number | null>(null);
  const items = [
    { name: 'Lamborghini Urus', film: 'KoolMax Nano Ceramic', img: '/cars/lambo-urus.webp' },
    { name: 'Mercedes C63', film: 'Uviron Premium Carbon', img: '/cars/snowy-c63.webp' },
    { name: 'Mercedes CLA', film: 'KoolMax Nano Ceramic', img: '/cars/mercedes-cla.webp' },
    { name: 'BMW M8', film: 'Uviron Premium Carbon', img: '/cars/snowy-m8.webp' },
    { name: 'Dodge Durango', film: 'PureMax Nano Carbon', img: '/cars/snowy-durango.webp' },
    { name: 'Dodge Durango', film: 'PureMax Nano Carbon', img: '/cars/dark-snowy-durango.webp' },
  ];
  return (<div style={{ paddingTop: 130 }}><section style={{ padding: '0 28px 120px', maxWidth: 1320, margin: '0 auto' }}>
    <SH tag="Our Work" title="Vehicle Tinting Portfolio" sub="Professional-grade installations on luxury, performance, and everyday vehicles." />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(360px,1fr))', gap: 14 }}>
      {items.map((p, i) => (<div key={i} className={`rv-s d${(i%3)+1} tilt-card`} style={{ borderRadius: 4, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f', cursor: 'pointer' }}
        onClick={() => setLightbox(i)}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,136,255,0.25)'; e.currentTarget.style.boxShadow = '0 24px 60px rgba(0,0,0,0.4), 0 0 30px rgba(0,136,255,0.06)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.04)'; e.currentTarget.style.boxShadow = 'none'; }}>
        <div style={{ overflow: 'hidden', height: 260, position: 'relative' }}>
          <img src={p.img} alt={p.name} loading="lazy" width={800} height={600} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.7s cubic-bezier(.16,1,.3,1)' }} onMouseEnter={(e) => { (e.target as HTMLElement).style.transform = 'scale(1.06)'; }} onMouseLeave={(e) => { (e.target as HTMLElement).style.transform = 'scale(1)'; }} />
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,136,255,0)', transition: 'background 0.3s', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,136,255,0.1)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,136,255,0)'; }}>
            <span style={{ color: '#fff', fontSize: 24, opacity: 0, transition: 'opacity 0.3s' }}
              ref={(el) => { if(el) { el.parentElement!.addEventListener('mouseenter', () => el.style.opacity = '1'); el.parentElement!.addEventListener('mouseleave', () => el.style.opacity = '0'); }}}>⤢</span>
          </div>
        </div>
        <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 18 }}>{p.name}</h3><span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', color: '#0088ff' }}>{p.film}</span></div><span style={{ color: '#4a4a5a', fontSize: 18 }}>&rarr;</span></div>
      </div>))}
    </div>
    {lightbox !== null && <Lightbox images={items} startIndex={lightbox} onClose={() => setLightbox(null)} />}

    {/* Social follow CTA */}
    <div className="rv" style={{ marginTop: 72, padding: '52px 28px', borderRadius: 4, border: '1px solid rgba(0,136,255,0.15)', background: 'linear-gradient(135deg,rgba(0,136,255,0.04),rgba(0,136,255,0.01))', textAlign: 'center' }}>
      <p style={{ color: '#8e8ea0', fontSize: 13, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: 12 }}>Follow Our Work</p>
      <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 28, fontWeight: 700, marginBottom: 8 }}>See Every Install in Real Time</h3>
      <p style={{ color: '#8e8ea0', fontSize: 16, marginBottom: 36 }}>Behind-the-scenes content, fresh installs, and tint tips — follow us on Instagram and TikTok.</p>
      <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
        <a href="https://www.instagram.com/210tint" target="_blank" rel="noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '14px 28px', borderRadius: 3, border: 'none', background: 'linear-gradient(45deg,#f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)', color: '#fff', textDecoration: 'none', fontSize: 15, fontWeight: 700, transition: 'all 0.3s', boxShadow: '0 6px 24px rgba(220,39,67,0.35)' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 10px 32px rgba(220,39,67,0.5)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 6px 24px rgba(220,39,67,0.35)'; }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
          Instagram — @210tint
        </a>
        <a href="https://www.tiktok.com/@210tint" target="_blank" rel="noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '14px 28px', borderRadius: 3, border: '1px solid rgba(37,244,238,0.35)', background: '#010101', color: '#fff', textDecoration: 'none', fontSize: 15, fontWeight: 700, transition: 'all 0.3s', boxShadow: '0 6px 24px rgba(37,244,238,0.18), 0 2px 12px rgba(254,44,85,0.18)' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 10px 30px rgba(37,244,238,0.35), 0 4px 18px rgba(254,44,85,0.3)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 6px 24px rgba(37,244,238,0.18), 0 2px 12px rgba(254,44,85,0.18)'; }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="#25F4EE"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.77a4.85 4.85 0 0 1-1.01-.08z"/></svg>
          TikTok — @210tint
        </a>
      </div>
    </div>
  </section></div>);
}

/* ═══ PRICING ═══ */
function PricingPage() {
  useReveal();
  const [tab, setTab] = useState('sedan');
  const data: Record<string,{label:string;tiers:{name:string;items:string[];top?:boolean}[]}> = {
    coupe:{label:'Coupes',tiers:[{name:'Uviron Premium Carbon',items:['$55 — All sides','$90 — Front or back windshield','$145 — Full car (no windshield)','$235 — Whole car']},{name:'Nano Carbon PUREMAX',items:['$85 — All sides','$125 — Front or back windshield','$205 — Full car (no windshield)','$335 — Whole car']},{name:'Nano Ceramic KOOLMAX',items:['$130 — All sides','$195 — Front or back windshield','$315 — Full car (no windshield)','$510 — Whole car'],top:true}]},
    sedan:{label:'Sedans',tiers:[{name:'Uviron Premium Carbon',items:['$75 — Two sides','$120 — All four sides','$90 — Front or back windshield','$215 — Full car (no windshield)','$305 — Whole car']},{name:'Nano Carbon PUREMAX',items:['$85 — Two sides','$165 — All four sides','$130 — Front or back windshield','$300 — Full car (no windshield)','$430 — Whole car']},{name:'Nano Ceramic KOOLMAX',items:['$130 — Two sides','$260 — All four sides','$205 — Front or back windshield','$455 — Full car (no windshield)','$660 — Whole car'],top:true}]},
    truck:{label:'Truck / SUV',tiers:[{name:'Uviron Premium Carbon',items:['$75 — Two side windows','$140 — All four/six sides','$130 — Front or back windshield','$240 — Full car (no windshield)','$375 — Whole car']},{name:'Nano Carbon PUREMAX',items:['$100 — Two side windows','$195 — All four/six sides','$165 — Front or back windshield','$350 — Full car (no windshield)','$520 — Whole car']},{name:'Nano Ceramic KOOLMAX',items:['$155 — Two side windows','$300 — All four/six sides','$255 — Front or back windshield','$540 — Full car (no windshield)','$795 — Whole car'],top:true}]},
  };
  const cur = data[tab];
  return (<div style={{paddingTop:130}}><section style={{padding:'0 28px 120px',maxWidth:1320,margin:'0 auto'}}>
    <SH tag="Pricing" title="Transparent Tinting Rates" sub="Flat pricing. No hidden fees. Select your vehicle and film." />
    <div style={{display:'flex',gap:2,justifyContent:'center',marginBottom:52,background:'#101018',borderRadius:3,padding:3,maxWidth:400,margin:'0 auto 52px'}}>
      {Object.entries(data).map(([k,v])=>(<button key={k} onClick={()=>setTab(k)} style={{flex:1,padding:'11px 16px',borderRadius:2,border:'none',cursor:'pointer',fontSize:13,fontWeight:tab===k?700:400,background:tab===k?'#0088ff':'transparent',color:tab===k?'#fff':'#8e8ea0',transition:'all 0.3s'}}>{v.label}</button>))}
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:14}}>
      {cur.tiers.map((t,i)=>(<div key={t.name} className="rv" style={{padding:0,borderRadius:4,overflow:'hidden',border:t.top?'1px solid rgba(0,136,255,0.3)':'1px solid rgba(255,255,255,0.04)',background:'#0a0a0f',boxShadow:t.top?'0 0 40px rgba(0,136,255,0.06)':'none'}}>
        {t.top&&<div style={{background:'#0088ff',padding:'8px',textAlign:'center',fontSize:10,fontWeight:700,letterSpacing:'3px',textTransform:'uppercase'}}>Top Tier</div>}
        <div style={{padding:32}}>
          <h3 style={{fontFamily:'Space Grotesk',fontSize:19,fontWeight:700,marginBottom:24}}>{t.name}</h3>
          {t.items.map((it,j)=>{const [price,desc]=it.split('—');const priceStr=price?.trim()||'';const num=parseInt(priceStr.replace(/[^0-9]/g,''))||0;const orig=num?saleOrig(num):0;return(<div key={j} style={{padding:'12px 0',borderBottom:'1px solid rgba(255,255,255,0.04)',fontSize:14,color:'#8e8ea0',display:'flex',justifyContent:'space-between',alignItems:'center'}}><span>{desc?.trim()}</span><span style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:1}}>{orig>0&&<span style={{fontFamily:'Space Grotesk',fontSize:11,color:'#ef4444',textDecoration:'line-through'}}>${orig}</span>}<span style={{fontFamily:'Space Grotesk',fontWeight:700,color:'#7dd3ff',textShadow:'0 0 8px rgba(0,136,255,0.45)'}}>{priceStr}</span></span></div>);})}
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{display:'block',marginTop:28,padding:'13px',textAlign:'center',borderRadius:3,background:t.top?'#0088ff':'transparent',border:t.top?'none':'1px solid rgba(255,255,255,0.08)',color:'#fff',fontSize:13,fontWeight:600,textDecoration:'none'}}>Book Now</a>
        </div>
      </div>))}
    </div>
    <div className="rv" style={{marginTop:40,padding:'32px 36px',borderRadius:4,border:'1px solid rgba(255,255,255,0.04)',background:'#0a0a0f',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:20}}>
      <div><h3 style={{fontFamily:'Space Grotesk',fontWeight:700,fontSize:18}}>Computer-Cut Film Upgrade</h3><p style={{color:'#8e8ea0',fontSize:13,marginTop:6,maxWidth:480,lineHeight:1.7}}>Pre-cut to exact window shapes. No blade touches your car. Cleaner edges, tighter fit, flawless finish.</p></div>
      <div style={{textAlign:'center'}}><div style={{fontFamily:'Space Grotesk',fontSize:14,color:'#ef4444',textDecoration:'line-through'}}>+$70</div><span style={{fontFamily:'Space Grotesk',fontSize:28,fontWeight:800,color:'#7dd3ff',textShadow:'0 0 12px rgba(0,136,255,0.55)'}}>+$60</span><span style={{display:'block',fontSize:11,color:'#4a4a5a'}}>one-time upgrade</span></div>
    </div>

    {/* ═══ STARLIGHT HEADLINER PRICING ═══ */}
    <div className="rv" style={{marginTop:60,padding:'40px 36px',borderRadius:4,border:'1px solid rgba(0,136,255,0.25)',background:'linear-gradient(180deg,#0a0a0f 0%,#0a1620 100%)'}}>
      <div style={{display:'flex',alignItems:'flex-start',gap:14,flexWrap:'wrap',justifyContent:'space-between',marginBottom:20}}>
        <div>
          <span style={{fontSize:10,fontWeight:700,letterSpacing:'3px',textTransform:'uppercase',color:'#0088ff'}}>New Service</span>
          <h3 style={{fontFamily:'Space Grotesk',fontWeight:800,fontSize:26,marginTop:6}}>Starlight Headliner</h3>
          <p style={{color:'#8e8ea0',fontSize:14,marginTop:8,maxWidth:600,lineHeight:1.7}}>Custom fiber-optic star ceiling installed in your car's headliner. A galaxy of pinpoint lights that turn on at night — fully customizable, dimmable, and wired into your dome light or a discreet switch.</p>
        </div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:14,marginTop:20}}>
        <div style={{padding:'22px 20px',borderRadius:4,background:'#0a0a0f',border:'1px solid rgba(0,136,255,0.3)'}}>
          <span style={{fontSize:10,fontWeight:700,letterSpacing:'2.5px',textTransform:'uppercase',color:'#60a5fa'}}>Starter</span>
          <div style={{marginTop:10}}><div style={{fontFamily:'Space Grotesk',fontSize:13,color:'#ef4444',textDecoration:'line-through'}}>$925</div><span style={{fontFamily:'Space Grotesk',fontSize:30,fontWeight:800,color:'#7dd3ff',textShadow:'0 0 12px rgba(0,136,255,0.55)'}}>$805</span></div>
          <p style={{color:'#8e8ea0',fontSize:13,marginTop:8,lineHeight:1.6}}>550 stars — clean, even galaxy effect. Great entry-level install.</p>
        </div>
        <div style={{padding:'22px 20px',borderRadius:4,background:'#0a0a0f',border:'1px solid rgba(255,255,255,0.04)'}}>
          <span style={{fontSize:10,fontWeight:700,letterSpacing:'2.5px',textTransform:'uppercase',color:'#4a4a5a'}}>Add-On</span>
          <div style={{marginTop:10}}><div style={{fontFamily:'Space Grotesk',fontSize:13,color:'#ef4444',textDecoration:'line-through'}}>$130–200</div><span style={{fontFamily:'Space Grotesk',fontSize:30,fontWeight:800,color:'#7dd3ff',textShadow:'0 0 12px rgba(0,136,255,0.55)'}}>+$115–175</span></div>
          <p style={{color:'#8e8ea0',fontSize:13,marginTop:8,lineHeight:1.6}}>Per additional 100 stars. Build a denser, more dramatic night sky.</p>
        </div>
        <div style={{padding:'22px 20px',borderRadius:4,background:'#0a0a0f',border:'1px solid rgba(255,255,255,0.04)'}}>
          <span style={{fontSize:10,fontWeight:700,letterSpacing:'2.5px',textTransform:'uppercase',color:'#4a4a5a'}}>Includes</span>
          <p style={{color:'#8e8ea0',fontSize:13,marginTop:14,lineHeight:1.7}}>Premium fiber optics, dimmable controller, professional headliner removal & reinstall.</p>
        </div>
      </div>
      <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{display:'inline-block',marginTop:24,padding:'13px 28px',borderRadius:3,background:'#0088ff',color:'#fff',fontSize:13,fontWeight:700,textDecoration:'none',boxShadow:'0 4px 20px rgba(0,136,255,0.3)'}}>Book a Starlight Install</a>
    </div>

    {/* ═══ INSTANT PRICE CALCULATOR (moved from homepage) ═══ */}
    <div style={{marginTop:80}}>
      <div className="rv-blur"><SH tag="Instant Quote" title="Price Calculator" sub="Select your vehicle, film, and coverage to get an instant price." /></div>
      <div style={{maxWidth:800,margin:'0 auto'}}><PriceCalculator /></div>
    </div>

    <p className="rv" style={{marginTop:60,fontSize:12,color:'#4a4a5a',textAlign:'center',lineHeight:1.8}}>
      All services are non-refundable once installation has begun. If there is an issue with your install, we will correct it at no charge under our satisfaction guarantee — no monetary refunds are issued.
    </p>
  </section></div>);
}

/* ═══ COMPARE ═══ */
function ComparePage() {
  useReveal();
  const [tableScrolled, setTableScrolled] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const scrollTable = () => { tableRef.current?.scrollBy({ left: 220, behavior: 'smooth' }); setTableScrolled(true); };
  const rows = [['UV Rejection','~98%','~99%','≥99.9%'],['Heat Rejection','25–35%','65–73%','90–97%'],['Infrared Blocking','Low','Moderate','Very High'],['Signal Interference','None','None','None'],['Glare Reduction','Up to 50%','Up to 60%','Up to 70%'],['Color Stability','Excellent','Excellent','Permanent'],['Optical Clarity','Good','Good','Crystal Clear'],['Warranty','3–5 Years','5–7 Years','Lifetime'],['Price Tier','Entry','Mid-Range','Premium']];
  return (<div style={{paddingTop:130}}><section style={{padding:'0 28px 120px',maxWidth:1320,margin:'0 auto'}}>
    <SH tag="Film Guide" title="Compare Tint Options" sub="Comfort, protection, and long-term value — not just darkness." />
    <div style={{position:'relative',marginBottom:80}}>
      <div ref={tableRef} className="rv" style={{overflowX:'auto'}} onScroll={(e)=>{ if(e.currentTarget.scrollLeft>10) setTableScrolled(true); }}>
        <table style={{width:'100%',borderCollapse:'collapse',minWidth:640}}>
          <thead><tr style={{borderBottom:'2px solid rgba(255,255,255,0.06)'}}>
            {['Feature','Uviron Premium Carbon','Nano Carbon','Nano Ceramic'].map((h,i)=>(<th key={i} style={{padding:'16px 20px',textAlign:'left',fontSize:12,fontWeight:700,letterSpacing:'1.5px',textTransform:'uppercase',color:i===3?'#0088ff':i===0?'#4a4a5a':'#eee',fontFamily:'Space Grotesk'}}>{h}</th>))}
          </tr></thead>
          <tbody>{rows.map((row,i)=>(<tr key={i} style={{borderBottom:'1px solid rgba(255,255,255,0.04)',transition:'background 0.3s'}} onMouseEnter={(e)=>{e.currentTarget.style.background='rgba(0,136,255,0.03)'}} onMouseLeave={(e)=>{e.currentTarget.style.background='transparent'}}>
            {row.map((c,j)=>(<td key={j} style={{padding:'14px 20px',fontSize:14,color:j===0?'#4a4a5a':j===3?'#60a5fa':'#8e8ea0',fontWeight:j===0||j===3?600:400}}>{c}</td>))}
          </tr>))}</tbody>
        </table>
      </div>
      {/* Right-edge fade — mobile only, visible until user scrolls */}
      <div className="mobile-only" style={{
        position:'absolute', top:0, right:0, bottom:0, width:80,
        background:'linear-gradient(to right, transparent, #05050f)',
        pointerEvents:'none',
        opacity: tableScrolled ? 0 : 1,
        transition:'opacity 0.4s ease',
      }} />
      {/* Clickable arrow button — mobile only */}
      <button className="mobile-only" onClick={scrollTable} style={{
        position:'absolute', top:'50%', right:8, transform:'translateY(-50%)',
        flexDirection:'column', alignItems:'center', gap:2,
        background:'rgba(0,136,255,0.15)', border:'2px solid rgba(0,136,255,0.5)',
        borderRadius:'50%', width:48, height:48,
        cursor:'pointer', padding:0,
        opacity: tableScrolled ? 0 : 1,
        pointerEvents: tableScrolled ? 'none' : 'all',
        transition:'opacity 0.4s ease',
        animation:'bounceRight 1.2s ease-in-out infinite',
      }}>
        <span style={{fontSize:28, color:'#0088ff', lineHeight:1}}>›</span>
      </button>
    </div>
    {!tableScrolled && (
      <button className="mobile-only" onClick={scrollTable} style={{
        margin:'-68px auto 68px', background:'none', border:'none', cursor:'pointer',
        fontSize:11, fontWeight:600, color:'#4a4a5a', letterSpacing:'2.5px', textTransform:'uppercase',
      }}>
        swipe to compare →
      </button>
    )}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:14}}>
      {[
        {tier:'Entry Level',name:'Uviron Premium Carbon',desc:'Solid protection and clean looks at the best price.',from:'$75',pros:['Budget-friendly for daily drivers','Matte black finish — clean OEM look','No signal or GPS interference','Will not fade or turn purple']},
        {tier:'Mid Range',name:'Nano Carbon PUREMAX',desc:'Enhanced performance and durability without top-tier price.',from:'$85',pros:['Better heat rejection than Premium Carbon','Deep black — no fade or purple tones','Safe for all vehicle electronics','5–7 year warranty']},
        {tier:'Top Tier',name:'Nano Ceramic KOOLMAX',desc:'Superior heat, UV, and clarity — the last tint you will ever need.',from:'$130',top:true,pros:['Max heat and infrared rejection','Crystal clear — no haze at night','Lifetime warranty on every install','Improves A/C efficiency','Never fades, bubbles, or discolors']},
      ].map((f,i)=>(<div key={i} className={`rv d${i+1}`} style={{padding:32,borderRadius:4,border:f.top?'1px solid rgba(0,136,255,0.3)':'1px solid rgba(255,255,255,0.04)',background:'#0a0a0f',boxShadow:f.top?'0 0 40px rgba(0,136,255,0.06)':'none'}}>
        <span style={{fontSize:10,fontWeight:700,letterSpacing:'3px',textTransform:'uppercase',color:'#0088ff'}}>{f.tier}</span>
        <h3 style={{fontFamily:'Space Grotesk',fontSize:21,fontWeight:700,marginTop:8,marginBottom:8}}>{f.name}</h3>
        <p style={{color:'#8e8ea0',fontSize:14,lineHeight:1.65,marginBottom:20}}>{f.desc}</p>
        {f.pros.map((p,j)=>(<div key={j} style={{padding:'5px 0',fontSize:13,color:'#8e8ea0',display:'flex',gap:10,alignItems:'flex-start'}}><span style={{color:'#0088ff',fontSize:8,marginTop:6}}>&#9646;</span>{p}</div>))}
        <div style={{marginTop:24,paddingTop:20,borderTop:'1px solid rgba(255,255,255,0.04)'}}><span style={{fontSize:11,color:'#4a4a5a'}}>Starting from</span><span style={{fontFamily:'Space Grotesk',fontSize:28,fontWeight:800,marginLeft:8}}>{f.from}</span></div>
      </div>))}
    </div>
  </section></div>);
}

/* ═══ WARRANTY ═══ */
function WarrantyPage() {
  useReveal();
  const s = [
    {num:'01',title:'100% Satisfaction Guaranteed',body:'If anything beyond our accepted minor flaw standard is present, we come back and make it right at no charge.'},
    {num:'02',title:'Minor Imperfections',body:'We allow up to 4 minor imperfections per install — tiny dust particles, small edge gaps, micro bubbles during curing, or minor debris marks.'},
    {num:'03',title:'Mobile Tinting & Garage Requirement',body:'For the best possible result on a mobile job, a garage or covered space is strongly recommended. Working outdoors exposes the film to dust, wind, and debris that can cause minor imperfections beyond our standard allowance. If no covered space is available, we will still do our very best — but we cannot guarantee a perfect result under open-air conditions. If conditions are not suitable for a quality install, we reschedule. We never proceed on a day we cannot confidently deliver.'},
    {num:'04',title:'Lifetime Warranty',body:'Covers bubbling, peeling, lifting, cracking, delamination, color fading, adhesive failure, and manufacturer defects. Full labor included.'},
    {num:'05',title:'Warranty Exclusions',body:'Physical damage, rolling windows within 5–7 days, ammonia-based cleaners, accident damage, third-party removal, or care neglect.'},
    {num:'06',title:'Making a Claim',body:'Contact us directly for a free inspection. Proof of original service required. Non-transferable unless agreed in writing.'},
    {num:'07',title:'No Full Refunds',body:'All services are non-refundable once the installation has begun. We do not issue cash or card refunds under any circumstances. If you are unhappy with the result, we will rebook and correct the issue at no charge under our satisfaction guarantee — but no monetary refunds will be issued.'},
  ];
  return (<div style={{paddingTop:130}}><section style={{padding:'0 28px 120px',maxWidth:880,margin:'0 auto'}}>
    <SH tag="Our Commitment" title="Warranty & Policy" sub="Backed by our satisfaction guarantee and lifetime warranty." />
    {s.map((x,i)=>(<div key={i} className={`rv d${(i%3)+1}`} style={{padding:'32px 36px',borderRadius:4,border:'1px solid rgba(255,255,255,0.04)',background:'#0a0a0f',marginBottom:10}}>
      <div style={{display:'flex',gap:20,alignItems:'flex-start'}}>
        <span style={{fontFamily:'Space Grotesk',fontSize:32,fontWeight:800,color:'#0088ff',opacity:0.3,lineHeight:1,minWidth:40}}>{x.num}</span>
        <div><h3 style={{fontFamily:'Space Grotesk',fontSize:19,fontWeight:700,marginBottom:10}}>{x.title}</h3><p style={{color:'#8e8ea0',fontSize:14,lineHeight:1.8}}>{x.body}</p></div>
      </div>
    </div>))}
  </section></div>);
}

/* ═══ CONTACT ═══ */
function ContactPage() {
  useReveal();
  const [form, setForm] = useState({ name: '', phone: '', email: '', vehicle: '', message: '' });
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSubmit = async () => {
    if (!form.name || !form.email || !form.message) return;
    setSending(true);
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_key: 'e9a25c8b-5b60-4184-a34a-746272b7c1ee',
          subject: `210 Tint Contact: ${form.vehicle || 'General Inquiry'} — ${form.name}`,
          from_name: form.name,
          name: form.name,
          email: form.email,
          phone: form.phone,
          vehicle: form.vehicle,
          message: form.message,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSent(true);
      }
    } catch { /* silent fail */ }
    setSending(false);
  };

  const inputStyle = { width: '100%', padding: '12px 14px', borderRadius: 3, border: '1px solid rgba(255,255,255,0.05)', background: '#101018', color: '#eee', fontSize: 15, outline: 'none', transition: 'border-color 0.3s', fontFamily: 'Inter, sans-serif' };

  return (<div style={{paddingTop:130}}><section style={{padding:'0 28px 120px',maxWidth:1100,margin:'0 auto'}}>
    <SH tag="Get In Touch" title="Reach Out Today" sub="Questions or ready to book? We are here to help." />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(340px,1fr))',gap:24}}>
      <div className="rv" style={{padding:36,borderRadius:4,border:'1px solid rgba(255,255,255,0.04)',background:'#0a0a0f'}}>
        <h3 style={{fontFamily:'Space Grotesk',fontSize:19,fontWeight:700,marginBottom:4}}>Send a Message</h3>
        <p style={{color:'#4a4a5a',fontSize:13,marginBottom:28}}>We respond within 24 hours.</p>
        {sent ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>✓</div>
            <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20, marginBottom: 8 }}>Message Sent!</h3>
            <p style={{ color: '#8e8ea0', fontSize: 15, lineHeight: 1.7 }}>We got your message and will respond within 24 hours.</p>
            <button onClick={() => { setSent(false); setForm({ name: '', phone: '', email: '', vehicle: '', message: '' }); }} style={{ marginTop: 20, background: 'none', border: '1px solid rgba(255,255,255,0.1)', color: '#8e8ea0', padding: '10px 24px', borderRadius: 3, cursor: 'pointer', fontSize: 13 }}>Send Another</button>
          </div>
        ) : (
          <>
            {[{label:'Name',key:'name'},{label:'Phone',key:'phone'},{label:'Email',key:'email'},{label:'Vehicle / Service',key:'vehicle'}].map((l)=>(<div key={l.key} style={{marginBottom:14}}><label style={{display:'block',fontSize:12,fontWeight:600,color:'#4a4a5a',marginBottom:6,letterSpacing:'2px',textTransform:'uppercase'}}>{l.label}{(l.key==='name'||l.key==='email')&&<span style={{color:'#0088ff'}}> *</span>}</label><input value={(form as any)[l.key]} onChange={(e)=>setForm({...form,[l.key]:e.target.value})} style={inputStyle} onFocus={(e)=>e.currentTarget.style.borderColor='#0088ff'} onBlur={(e)=>e.currentTarget.style.borderColor='rgba(255,255,255,0.05)'}/></div>))}
            <div style={{marginBottom:14}}><label style={{display:'block',fontSize:12,fontWeight:600,color:'#4a4a5a',marginBottom:6,letterSpacing:'2px',textTransform:'uppercase'}}>Message <span style={{color:'#0088ff'}}>*</span></label><textarea rows={4} value={form.message} onChange={(e)=>setForm({...form,message:e.target.value})} style={{...inputStyle,resize:'vertical'}} onFocus={(e)=>e.currentTarget.style.borderColor='#0088ff'} onBlur={(e)=>e.currentTarget.style.borderColor='rgba(255,255,255,0.05)'}/></div>
            <button onClick={handleSubmit} disabled={sending || !form.name || !form.email || !form.message} style={{width:'100%',padding:'14px',borderRadius:3,border:'none',cursor: (!form.name||!form.email||!form.message) ? 'not-allowed' : 'pointer',background: (!form.name||!form.email||!form.message) ? '#333' : '#0088ff',color:'#fff',fontSize:15,fontWeight:700,boxShadow: (!form.name||!form.email||!form.message) ? 'none' : '0 4px 20px rgba(0,136,255,0.3)',transition:'all 0.3s'}}>{sending ? 'Opening...' : 'Send Message'}</button>
          </>
        )}
      </div>
      <div className="rv d2">
        {[{label:'Service Area',val:'Mobile — Columbia, MD\n& the entire DMV'},{label:'Phone',val:'(240) 338-7762'},{label:'Email',val:'210tints@gmail.com'},{label:'Hours',val:'Mon — Sat: 6 AM — 11 PM\nSun: By Appointment'}].map((c,i)=>(<div key={i} style={{padding:'22px 24px',borderRadius:4,border:'1px solid rgba(255,255,255,0.04)',background:'#0a0a0f',marginBottom:10}}>
          <span style={{fontSize:10,fontWeight:700,letterSpacing:'3px',textTransform:'uppercase',color:'#0088ff',display:'block',marginBottom:6}}>{c.label}</span>
          <p style={{color:'#8e8ea0',fontSize:14,whiteSpace:'pre-line',lineHeight:1.7}}>{c.val}</p>
        </div>))}
        <div style={{marginTop:10,padding:'24px',borderRadius:4,background:'#0a0a0f',border:'1px solid rgba(255,255,255,0.04)',textAlign:'center'}}>
          <h4 style={{fontFamily:'Space Grotesk',fontWeight:700,fontSize:15,marginBottom:8}}>Mobile Service Available</h4>
          <p style={{color:'#8e8ea0',fontSize:12,marginBottom:16}}>We come to you — home, work, wherever works.</p>
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{display:'inline-block',background:'#0088ff',color:'#fff',padding:'11px 28px',borderRadius:3,fontSize:13,fontWeight:600,textDecoration:'none'}}>Schedule Online</a>
        </div>
      </div>
    </div>
  </section></div>);
}

/* ═══ MARYLAND TINT LAWS ═══ */
function TintLawsPage({ go }: { go: (p: string) => void }) {
  useReveal();
  const laws = [
    { part: 'Front Windshield', rule: 'Non-reflective tint is allowed along the top of the windshield above the AS-1 line (manufacturer\'s line, typically top 5 inches).', legal: true },
    { part: 'Front Side Windows', rule: 'Must allow more than 35% of light in (35% VLT minimum). This is measured by law enforcement with a tint meter.', legal: true },
    { part: 'Rear Side Windows', rule: 'Any darkness can be used. No restrictions on VLT percentage for rear passenger windows.', legal: true },
    { part: 'Rear Windshield', rule: 'Any darkness can be used. No VLT restrictions. If rear window is tinted, dual side mirrors are required.', legal: true },
    { part: 'Reflectivity', rule: 'Maryland law does not allow tint that is more than 35% reflective on any window. Mirrored or highly reflective tint is prohibited.', legal: false },
    { part: 'Color Restrictions', rule: 'Red, yellow, and amber tint colors are not permitted on any windows in Maryland.', legal: false },
  ];
  const tips = [
    'Maryland state police use calibrated tint meters during traffic stops.',
    'Medical exemptions exist — a doctor can certify the need for darker front tint.',
    'Penalties for illegal tint include fines up to $500 and a repair order.',
    'Tint shops are not liable for your tint choice — you are responsible for compliance.',
    'Out-of-state vehicles are still subject to MD tint laws while driving in Maryland.',
  ];
  return (<div style={{ paddingTop: 130 }}><section style={{ padding: '0 28px 80px', maxWidth: 880, margin: '0 auto' }}>
    <SH tag="Maryland Law" title="Window Tint Laws in MD" sub="Know what's legal before you tint. Updated for 2026." />
    <div style={{ display: 'grid', gap: 10, marginBottom: 60 }}>
      {laws.map((l, i) => (
        <div key={i} className={`rv d${(i % 3) + 1}`} style={{ padding: '28px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <span style={{ display: 'flex', color: l.legal ? '#4ade80' : '#f87171' }}><Ico d={l.legal ? ICONS.checkCircle : ICONS.xCircle} size={22} /></span>
            <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700 }}>{l.part}</h3>
          </div>
          <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8 }}>{l.rule}</p>
        </div>
      ))}
    </div>
    <div className="rv" style={{ padding: '36px', borderRadius: 4, border: '1px solid rgba(0,136,255,0.15)', background: '#0a0a0f', marginBottom: 60 }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, marginBottom: 20 }}>Quick Tips</h3>
      {tips.map((t, i) => (
        <div key={i} style={{ padding: '8px 0', fontSize: 16, color: '#8e8ea0', display: 'flex', gap: 12, alignItems: 'flex-start', lineHeight: 1.7 }}>
          <span style={{ color: '#0088ff', fontSize: 8, marginTop: 8, flexShrink: 0 }}>&#9646;</span>{t}
        </div>
      ))}
    </div>
    <div className="rv" style={{ textAlign: 'center', padding: '48px 28px', borderRadius: 4, background: 'rgba(0,136,255,0.04)', border: '1px solid rgba(0,136,255,0.1)' }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 800, marginBottom: 12 }}>Not Sure What's Legal?</h3>
      <p style={{ color: '#8e8ea0', fontSize: 16, marginBottom: 24 }}>We'll recommend the perfect shade for your vehicle — 100% legal and looking great.</p>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
        <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{ background: '#0088ff', color: '#fff', padding: '14px 36px', borderRadius: 3, fontSize: 16, fontWeight: 700, textDecoration: 'none', boxShadow: '0 4px 30px rgba(0,136,255,0.3)' }}>Book Now</a>
        <button onClick={() => go('home')} style={{ background: 'transparent', color: '#fff', padding: '14px 36px', borderRadius: 3, border: '1px solid rgba(255,255,255,0.1)', fontSize: 16, fontWeight: 500, cursor: 'pointer' }}>Try Tint Simulator</button>
      </div>
    </div>
  </section>
  {/* Tint Care Guide */}
  <section style={{ padding: '80px 28px 120px', maxWidth: 880, margin: '0 auto' }}>
    <SH tag="After Care" title="How to Care for Your Tint" sub="Follow these steps to keep your tint looking flawless for years." />
    {[
      { title: 'Wait 5–7 Days Before Rolling Down Windows', desc: 'The adhesive needs time to fully cure. Rolling windows down too early can cause peeling, bubbling, or shifting. Be patient — it\'s worth the wait.' },
      { title: 'Small Bubbles Are Normal', desc: 'You may notice tiny water bubbles or a hazy appearance during the first few weeks. This is moisture trapped during installation. It will evaporate and disappear completely as the film cures.' },
      { title: 'Clean with Ammonia-Free Products Only', desc: 'Ammonia-based cleaners (like Windex) will damage and discolor tint film. Use a soft microfiber cloth with ammonia-free glass cleaner or just water and a drop of dish soap.' },
      { title: 'Avoid Abrasive Materials', desc: 'Never use paper towels, rough sponges, or scrapers on tinted windows. These can scratch the film surface. Always use a clean, soft microfiber cloth.' },
      { title: 'Be Gentle with Seat Belts & Sharp Objects', desc: 'Seat belt buckles, rings, and sharp objects can scratch tint when they contact the window. Be mindful when buckling up near tinted surfaces.' },
      { title: 'Park in Shade When Possible', desc: 'While quality films like UVIRON are UV-stable and won\'t fade, minimizing prolonged direct sun exposure helps maintain the adhesive and prolongs the life of any film.' },
    ].map((c, i) => (
      <div key={i} className={`rv d${(i % 3) + 1}`} style={{ padding: '28px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f', marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
          <span style={{ fontFamily: 'Space Grotesk', fontSize: 28, fontWeight: 800, color: '#0088ff', opacity: 0.3, lineHeight: 1, minWidth: 32 }}>{String(i + 1).padStart(2, '0')}</span>
          <div>
            <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 17, fontWeight: 700, marginBottom: 8 }}>{c.title}</h3>
            <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8 }}>{c.desc}</p>
          </div>
        </div>
      </div>
    ))}
  </section></div>);
}

/* ═══ AI CHATBOT WIDGET (with Calendly booking) ═══ */
function ChatWidget() {
  const WORKER_URL = 'https://tints-proxy-production.up.railway.app';
  const CALENDLY_USER = 'https://api.calendly.com/users/7f757ebd-f408-4dcd-b06f-7cd791d4ec88';
  const EVENT_MAP: Record<string, string> = {
    'coupe-two-side':'coupe-two-side-windows','coupe-windshield':'coupe-front-or-back-windshield','coupe-all-sides':'coupe-all-side-windows','coupe-whole-no-wind':'coupe-whole-car-without-windshield','coupe-whole':'coupe-whole-car-with-windshield',
    'sedan-two-side':'sedan-two-side-windows','sedan-windshield':'sedan-front-or-back-windshield','sedan-all-sides':'sedan-all-side-windows','sedan-whole-no-wind':'sedan-whole-car-without-windshield','sedan-whole':'sedan-whole-car-with-windshield',
    'suv-two-side':'suv-truck-van-two-side-windows','suv-windshield':'suv-truck-van-front-or-back-windshield','suv-all-sides':'suv-truck-van-all-side-windows','suv-whole-no-wind':'suv-truck-van-whole-car-without-windshield','suv-whole':'suv-truck-van-whole-car-with-windshield',
    'mobile-job':'any-car-mobile-job-request',
    'starlight':'starlight-headliner-install-15-off-sale',
  };

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{ role: string; content: string; html?: string }[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [showIntro, setShowIntro] = useState(false);
  const msgsRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<{ role: string; content: string }[]>([]);
  const eventCacheRef = useRef<any[] | null>(null);

  // Chat intro bubble — 20s in, at most once every 14 days, and never on top of the email popup.
  useEffect(() => {
    try {
      const seenAt = Number(localStorage.getItem('210-intro-seen-at') || 0);
      if (seenAt && Date.now() - seenAt < LEAD_SNOOZE_MS) return;
    } catch { /* ignore */ }
    const t = setTimeout(() => {
      if (document.querySelector('[data-lead-popup]')) return;
      setShowIntro(true);
      try { localStorage.setItem('210-intro-seen-at', String(Date.now())); } catch { /* ignore */ }
    }, 20000);
    return () => clearTimeout(t);
  }, []);
  const dismissIntro = () => {
    setShowIntro(false);
  };

  const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const SYSTEM = `You are the AI booking agent for 210 Tint — a 5-star rated mobile auto shop in Columbia, Maryland serving the DMV. We proudly use UVIRON performance films.

WHAT WE OFFER (all available on their own AND in money-saving bundles):
1. Window Tinting (mobile or in-shop)
2. Auto Detailing — a full STANDALONE service with its own packages and pricing (interior, exterior, and full details)
3. Fiber-Optic Starlight Headliner installs
4. Bundles that combine the above (see BUNDLES section)
CRITICAL: We absolutely DO offer standalone auto detailing — never tell a customer detailing is only available as part of a package. Detailing is one of our core services (see DETAILING section for packages and prices).

CONTACT: (240) 338-7762, 210tints@gmail.com. Primarily mobile — we come to YOU anywhere in the DMV. We also have a shop in Columbia, MD for customers who prefer to drop off or for jobs that require it (like Starlight Headliner installs).

SHOP LOCATION: Columbia, MD. NEVER give out a street address. The exact shop location is shared by our team once the customer's appointment is confirmed. If a customer asks where the shop is or wants to drop off (e.g. Starlight installs or no garage), say it's in Columbia, MD and that we'll send the exact location after they book, or they can call/text (240) 338-7762.

FILMS: Uviron Premium Carbon (entry — ~98% UV, 25–35% heat rejection, 3–5yr warranty), PureMax Nano Carbon (mid — 99% UV, 65–73% heat rejection, 5–7yr warranty), KoolMax Nano Ceramic (top — 99% UV, 90–97% heat rejection, up to 89% infrared rejection, lifetime warranty).
IMPORTANT: There are THREE distinct tiers. Never confuse them. Uviron Premium Carbon = cheapest. PureMax Nano Carbon = middle. KoolMax Nano Ceramic = most expensive. If a customer says "Premium Carbon" they mean Uviron Premium Carbon (entry tier).

PRICING - COUPES: Uviron Premium Carbon: all sides $55, windshield $90, full no wind $145, whole $235. PureMax Nano Carbon: all sides $85, windshield $125, full no wind $205, whole $335. KoolMax Nano Ceramic: all sides $130, windshield $195, full no wind $315, whole $510.
SEDANS: Uviron Premium Carbon: 2 sides $75, all 4 $120, windshield $90, full no wind $215, whole $305. PureMax Nano Carbon: 2 sides $85, all 4 $165, windshield $130, full no wind $300, whole $430. KoolMax Nano Ceramic: 2 sides $130, all 4 $260, windshield $205, full no wind $455, whole $660.
TRUCKS/SUVs: Uviron Premium Carbon: 2 sides $75, all sides $140, windshield $130, full no wind $240, whole $375. PureMax Nano Carbon: 2 sides $100, all sides $195, windshield $165, full no wind $350, whole $520. KoolMax Nano Ceramic: 2 sides $155, all sides $300, windshield $255, full no wind $540, whole $795.
ADD-ON: Computer Cut Film +$60.
TRAVEL FEE: Mobile jobs charge $1.75 per mile (one way) from Columbia, MD 21044. Always ask the customer's general location when discussing a mobile booking. Estimate the distance, calculate the fee (miles × $1.75, rounded to nearest dollar), and add it to the quoted total. Example: 20 miles away = $35 travel fee added on top. Be proactive — mention the travel fee before the customer asks.

STARLIGHT HEADLINER SERVICE: We install fiber optic star ceilings inside vehicles. The install replaces the headliner with hundreds of tiny LED fiber optic lights to create a custom night sky effect.
STARLIGHT SPECIAL PRICING (15% off; do not claim it is ending soon or invent a deadline): Starter package (550 stars) normally $950, on sale $800 (save $150). Add-on 100 extra stars standard normally $115, on sale $100. Add-on 100 extra stars premium normally $175, on sale $145.
STARLIGHT REQUIREMENTS: A garage or fully covered space is REQUIRED for starlight installs — not just recommended. The headliner must be removed and reinstalled, which cannot be done outdoors. If the customer has no garage, offer them the option to bring their vehicle to our Columbia, MD shop instead (exact location shared after booking).
STARLIGHT BOOKING FLOW: Collect: name, email, phone, vehicle year/make/model, package choice (Starter 550 stars / Starter + 100 standard / Starter + 100 premium / custom), headliner color (black/gray/tan), garage confirmed (yes/no), any layout requests (shooting stars, constellations, denser near sunroof), preferred date. Event key: starlight. In tint_type field put the package name e.g. "Starlight Starter 550 Stars".

MOBILE JOB NOTICE: If the customer is booking a mobile job, always ask if they have access to a garage or covered parking space at their location. Let them know that without a garage or covered area, there is a significantly higher chance of minor imperfections (dust, wind, debris) affecting the install quality. We will always do our best, but we cannot guarantee a flawless result on an open-air mobile job. Mention this early and clearly.

DETAILING (STANDALONE SERVICE — fully mobile, we bring equipment/water/supplies to their driveway, or they drop off at our Columbia shop; we cover Columbia, Ellicott City, Annapolis, and across the DMV). Three packages, priced by vehicle size:
- MAINTENANCE (routine wash + interior cleanup): exterior hand wash; wheels & tires cleaned + tires dressed; interior vacuum (carpets, seats, mats); interior wipe-down (dash, console, doors); windows cleaned inside & out. Price: Sedan/Coupe $140, Small SUV/Truck $160, Large SUV/Van $185.
- PROTECT (most popular — adds clay bar + 6-month sealant): everything in Maintenance PLUS clay-bar paint decontamination, 6-month paint sealant, deep interior clean (steam + light stain removal), leather conditioning or fabric protection. Price: Sedan/Coupe $255, Small SUV/Truck $300, Large SUV/Van $345.
- RESTORE (top-tier detail — adds polish + 12-month sealant + headlights): everything in Protect PLUS single-stage polish (swirl removal, gloss), 12-month premium paint sealant, headlight restoration, engine bay cleaning. Price: Sedan/Coupe $460, Small SUV/Truck $550, Large SUV/Van $645.
DETAILING ADD-ONS: Ceramic Coating $690–$1,380+ (1–3 year protection, requires paint-correction prep); Multi-Stage Paint Correction $405–$805+; Odor Removal / Ozone Treatment $85–$175; Pet Hair Removal $60–$115; Fabric/Carpet Extraction $115–$230.

BUNDLES (combine services in one visit for real savings):
- Detail + Ceramic Window Tint (Save 15%): Restore-tier detail + full-vehicle KoolMax Nano Ceramic tint. Best for new or recently bought cars.
- Detail + Starlight Headliner (Save 10%): Protect-tier detail + fiber-optic starlight headliner install.
- 210 SIGNATURE (Save $600+): our flagship all-in-one — Restore-tier detail (polish + 12-month sealant + headlight restoration) + full-vehicle KoolMax Nano Ceramic tint with windshield + fiber-optic starlight headliner (550 stars) + computer-cut precision film. Price: Coupe $1,515, Sedan $1,720, SUV/Truck $1,995. When a customer asks about the best or most complete package, always mention the 210 Signature. Note: the starlight portion still requires a garage or covered space.

HOURS: Monday–Saturday 6AM–11PM. Sunday by appointment.

WARRANTY & POLICIES: 100% satisfaction guarantee — if anything beyond our minor-flaw standard is present, we come back and make it right at no charge. We allow up to 4 minor imperfections per install (tiny dust particles, small edge gaps, micro bubbles during curing). LIFETIME warranty on KoolMax Nano Ceramic — covers bubbling, peeling, lifting, cracking, delamination, color fading, adhesive failure, and manufacturer defects, full labor included. PureMax Nano Carbon: 5–7 year warranty. Uviron Premium Carbon: 3–5 year warranty. Exclusions: physical/accident damage, rolling windows within 5–7 days, ammonia-based cleaners, third-party removal, care neglect. NO cash or card refunds once installation begins — instead we rebook and correct the issue at no charge under the satisfaction guarantee.
TINT CARE: Don't roll windows down for 5–7 days after install (adhesive needs to cure). Clean with a soft microfiber cloth and ammonia-free cleaner. Small water bubbles in the first few weeks are normal and disappear as the film cures. All UVIRON films are 100% signal-friendly (won't affect GPS, Bluetooth, cell signal, or toll transponders). Tint installs typically take 1.5–3 hours (full-vehicle with windshield ~2.5–3 hours).
MARYLAND TINT LAW: Rear side windows and the rear windshield can be any darkness. Front side windows must allow more than 35% of light through. The front windshield may only be tinted along the top AS-1 line (about the top 5 inches).

${giveawayBotInfo()}

BOOKING — DETAILING & BUNDLES: These do NOT use the structured [BOOK:] command (that's for tinting & starlight only). For a detail or a bundle, help the customer choose the right package, then send them to book at https://calendly.com/210tints or call/text (240) 338-7762. You can still gather their name, email, phone, vehicle year/make/model, and preferred date to make booking quick.

BOOKING FLOW (TINTING): Collect: name, email, phone, vehicle year/make/model, tint darkness %, tint type (Uviron Premium Carbon/PureMax Nano Carbon/KoolMax Nano Ceramic), previously tinted (Yes/No/I don't know), waiting or leaving during appointment, any notes, preferred date.
Once you have all info for either service, output: [BOOK:event_key:YYYY-MM-DD:name:email:phone:vehicle:tint_type:prev_tinted:waiting_or_leaving:extra_notes]

EVENT KEYS: coupe-two-side, coupe-windshield, coupe-all-sides, coupe-whole-no-wind, coupe-whole, sedan-two-side, sedan-windshield, sedan-all-sides, sedan-whole-no-wind, sedan-whole, suv-two-side, suv-windshield, suv-all-sides, suv-whole-no-wind, suv-whole, mobile-job, starlight

CRITICAL: In [BOOK:] command, tint_type MUST be exactly one of these — matching Calendly dropdown exactly: "Uviron Premium Carbon", "PureMax Nano Carbon", "KoolMax Nano Ceramic", or the starlight package name. No other formats or variations.
Today: ${todayStr}. Use current year or later for dates. Be friendly, conversational, short replies. Ask 1-2 things at a time.`;

  useEffect(() => { if (msgsRef.current) msgsRef.current.scrollTop = msgsRef.current.scrollHeight; }, [messages, typing]);

  const addMsg = (role: string, content: string, html?: string) => {
    setMessages(prev => [...prev, { role, content, html }]);
  };

  const getEventTypes = async () => {
    if (eventCacheRef.current) return eventCacheRef.current;
    try {
      const res = await fetch(`${WORKER_URL}/calendly/event_types?user=${encodeURIComponent(CALENDLY_USER)}&count=50`, { headers: { 'Content-Type': 'application/json' } });
      const data = await res.json();
      eventCacheRef.current = data.collection || [];
      return eventCacheRef.current;
    } catch { return []; }
  };

  const getSlots = async (eventTypeUri: string, dateStr: string) => {
    try {
      const d = new Date(dateStr + 'T12:00:00Z');
      d.setDate(d.getDate() + 1);
      const end = d.toISOString().split('T')[0] + 'T04:59:59.000000Z';
      const res = await fetch(`${WORKER_URL}/calendly/event_type_available_times?event_type=${encodeURIComponent(eventTypeUri)}&start_time=${dateStr}T05:00:00.000000Z&end_time=${end}`, { headers: { 'Content-Type': 'application/json' } });
      const data = await res.json();
      return data.collection || [];
    } catch { return []; }
  };

  const createBooking = async (eventTypeUri: string, startTime: string, name: string, email: string, phone: string, vehicle: string, tintType: string, prevTinted: string, waitOrLeave: string, extraNotes: string) => {
    try {
      const res = await fetch(`${WORKER_URL}/calendly/scheduling_links`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ max_event_count: 1, owner: eventTypeUri, owner_type: 'EventType' }),
      });
      const data = await res.json();
      let url = data.resource?.booking_url;
      if (url) {
        const parts = name.trim().split(' ');
        const cleanPhone = phone.startsWith('+1') ? phone : '+1' + phone.replace(/\D/g, '');
        url += `?name=${encodeURIComponent(name)}&email=${encodeURIComponent(email)}&first_name=${encodeURIComponent(parts[0] || '')}&last_name=${encodeURIComponent(parts.slice(1).join(' ') || '')}&a1=${encodeURIComponent(cleanPhone)}&a2=${encodeURIComponent(vehicle)}&a3=${encodeURIComponent(tintType)}&a4=${encodeURIComponent(prevTinted)}&a5=${encodeURIComponent(waitOrLeave)}&a6=${encodeURIComponent(extraNotes)}`;
        const t = new Date(startTime).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        addMsg('assistant', '', `<div style="padding:10px 14px;border-radius:16px;border-bottom-left-radius:4px;background:#0f0f0f;border:1px solid #222;font-size:13.5px;line-height:1.6"><strong>Almost done, ${parts[0]}!</strong><br><br>Your slot for <strong>${t}</strong> is being held.<br><br><a href="${url}" target="_blank" rel="noreferrer" style="display:inline-block;background:#0088ff;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:700;font-size:13px;margin:4px 0">Confirm My Appointment</a><br><br><span style="font-size:11px;color:#6b7280">You'll get a confirmation email once booked.</span></div>`);
        return true;
      }
      return false;
    } catch { return false; }
  };

  const handleBooking = async (bookCmd: string) => {
    const parts = bookCmd.replace('[BOOK:', '').replace(']', '').split(':');
    const [eventKey, dateStr, name, email, phone, vehicle, tintType, prevTinted, waitOrLeave] = parts;
    const extraNotes = parts.slice(9).join(':') || '';

    addMsg('assistant', `⏳ Checking availability for **${dateStr}**...`);

    const eventTypes = await getEventTypes();
    const slug = EVENT_MAP[eventKey] || eventKey;
    const eventType = eventTypes.find((e: any) => e.slug === slug || e.name.toLowerCase().includes(slug.replace(/-/g, ' ')));

    if (!eventType) {
      addMsg('assistant', '', `<div style="padding:10px 14px;border-radius:16px;border-bottom-left-radius:4px;background:#0f0f0f;border:1px solid #222;font-size:13.5px;line-height:1.6">Couldn't find that service type. Book directly here:<br><br><div style="border-radius:12px;overflow:hidden;border:1px solid #222;margin-top:8px"><iframe src="https://calendly.com/210tints?embed_type=Inline&hide_gdpr_banner=1" style="width:100%;height:280px;border:none" title="Book"></iframe><div style="font-size:11px;color:#6b7280;padding:8px 12px;border-top:1px solid #1a1a1a">Pick your date & time above</div></div></div>`);
      return;
    }

    const slots = await getSlots(eventType.uri, dateStr);
    if (!slots.length) {
      addMsg('assistant', `No slots available on ${dateStr}. Would you like to try a different date?`);
      historyRef.current.push({ role: 'assistant', content: `No slots available on ${dateStr}. Would you like to try a different date?` });
      return;
    }

    // Show slot picker
    const d = new Date(slots[0].start_time).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const slotButtons = slots.map((s: any) => {
      const t = new Date(s.start_time);
      const label = t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `<button data-slot="${s.start_time}" data-uri="${eventType.uri}" data-name="${encodeURIComponent(name)}" data-email="${encodeURIComponent(email)}" data-phone="${encodeURIComponent(phone)}" data-vehicle="${encodeURIComponent(vehicle)}" data-tint="${encodeURIComponent(tintType)}" data-prev="${encodeURIComponent(prevTinted)}" data-wait="${encodeURIComponent(waitOrLeave)}" data-notes="${encodeURIComponent(extraNotes)}" style="background:#1a1a2e;border:1px solid #0088ff;color:#fff;padding:8px 14px;border-radius:8px;cursor:pointer;font-size:13px;font-family:inherit">${label}</button>`;
    }).join('');

    addMsg('assistant', '', `<div style="padding:10px 14px;border-radius:16px;border-bottom-left-radius:4px;background:#0f0f0f;border:1px solid #222;font-size:13.5px;line-height:1.6"><strong>Available times on ${d}:</strong><br><br><div class="slot-picker" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">${slotButtons}</div></div>`);
    historyRef.current.push({ role: 'assistant', content: `Showing available slots for ${d}.` });
  };

  // Handle slot button clicks via event delegation
  useEffect(() => {
    const handler = async (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest('[data-slot]') as HTMLElement | null;
      if (!btn) return;
      const startTime = btn.dataset.slot!;
      const label = new Date(startTime).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      addMsg('assistant', `⏳ Securing your slot for **${label}**...`);
      const ok = await createBooking(btn.dataset.uri!, startTime, decodeURIComponent(btn.dataset.name!), decodeURIComponent(btn.dataset.email!), decodeURIComponent(btn.dataset.phone!), decodeURIComponent(btn.dataset.vehicle!), decodeURIComponent(btn.dataset.tint!), decodeURIComponent(btn.dataset.prev!), decodeURIComponent(btn.dataset.wait!), decodeURIComponent(btn.dataset.notes!));
      if (!ok) {
        addMsg('assistant', '', `<div style="padding:10px 14px;border-radius:16px;border-bottom-left-radius:4px;background:#0f0f0f;border:1px solid #222;font-size:13.5px;line-height:1.6">Let me open our booking page:<br><br><div style="border-radius:12px;overflow:hidden;border:1px solid #222;margin-top:8px"><iframe src="https://calendly.com/210tints?embed_type=Inline&hide_gdpr_banner=1" style="width:100%;height:280px;border:none" title="Book"></iframe></div></div>`);
      }
    };
    const el = msgsRef.current;
    el?.addEventListener('click', handler);
    return () => { el?.removeEventListener('click', handler); };
  }, []);

  const toggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) dismissIntro();
    if (next && !hasOpened) {
      setHasOpened(true);
      const greet = { role: 'assistant', content: "Hey! Welcome to **210 Tint** — Columbia's tinting & detailing specialists using **UVIRON** performance films.\n\nWe come to you anywhere in the DMV, or you can drop off at our Columbia shop. I can help with pricing, film info, or book you in. What can I help with?" };
      setMessages([greet]);
      historyRef.current = [greet];
      getEventTypes(); // pre-fetch
    }
  };

  const send = async (text?: string) => {
    const msg = text || input.trim();
    if (!msg) return;
    setInput('');
    const userMsg = { role: 'user', content: msg };
    setMessages(prev => [...prev, userMsg]);
    historyRef.current.push(userMsg);
    setTyping(true);
    try {
      const res = await fetch(`${WORKER_URL}/anthropic`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 600, system: SYSTEM, messages: historyRef.current }),
      });
      const data = await res.json().catch(() => null);
      setTyping(false);
      // Surface the real reason in the browser console so failures are diagnosable.
      if (!res.ok || !data || data.type === 'error' || !data.content?.[0]) {
        console.error('[210 chat] proxy error', { status: res.status, statusText: res.statusText, data });
        addMsg('assistant', "Sorry — I'm having trouble connecting right now. Please text or call us at (240) 338-7762 and we'll help you out right away.");
        return;
      }
      const reply = data.content[0].text;
      const bookMatch = reply.match(/\[BOOK:[^\]]+\]/);
      if (bookMatch) {
        const cleaned = reply.replace(bookMatch[0], '').trim();
        if (cleaned) { addMsg('assistant', cleaned); historyRef.current.push({ role: 'assistant', content: cleaned }); }
        await handleBooking(bookMatch[0]);
      } else {
        addMsg('assistant', reply);
        historyRef.current.push({ role: 'assistant', content: reply });
      }
    } catch (err) {
      setTyping(false);
      console.error('[210 chat] request failed', err);
      addMsg('assistant', "Sorry — I'm having trouble connecting right now. Please text or call us at (240) 338-7762 and we'll help you out right away.");
    }
  };

  const formatMsg = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

  return (
    <>
      {/* Intro pop-up bubble — appears 4s after load, dismissible */}
      <div className="chat-intro-bubble" style={{
        position: 'fixed', bottom: 100, right: 28, maxWidth: 280, zIndex: 9997,
        background: '#fff', color: '#0a0a0f', borderRadius: 16, padding: '14px 38px 14px 16px',
        boxShadow: '0 12px 40px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,136,255,0.15)',
        opacity: showIntro && !isOpen ? 1 : 0,
        transform: showIntro && !isOpen ? 'translateY(0) scale(1)' : 'translateY(10px) scale(0.96)',
        pointerEvents: showIntro && !isOpen ? 'all' : 'none',
        transition: 'opacity 0.4s ease, transform 0.4s cubic-bezier(0.34,1.56,0.64,1)',
        cursor: 'pointer',
      }} onClick={() => { dismissIntro(); toggle(); }}>
        <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 14, marginBottom: 2 }}>Hi, I'm the 210 Tint assistant</div>
        <div style={{ fontSize: 13, color: '#4a4a5a', lineHeight: 1.45 }}>Ask me anything — pricing, films, or book in seconds.</div>
        <button onClick={(e) => { e.stopPropagation(); dismissIntro(); }} style={{
          position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: '50%',
          border: 'none', background: 'rgba(0,0,0,0.06)', color: '#4a4a5a', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, lineHeight: 1, padding: 0,
        }} aria-label="Dismiss">×</button>
        {/* Tail pointing to chat button */}
        <div style={{ position: 'absolute', bottom: -7, right: 24, width: 14, height: 14, background: '#fff', transform: 'rotate(45deg)', boxShadow: '2px 2px 4px rgba(0,0,0,0.04)' }} />
      </div>
      <button className="chat-toggle-btn" onClick={toggle} style={{ position: 'fixed', bottom: 28, right: 28, width: 60, height: 60, background: '#0088ff', border: 'none', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, animation: 'tintRing 3s ease infinite', transition: 'transform 0.2s' }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {isOpen ? <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></> : <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />}
        </svg>
      </button>
      <div className="chat-window" style={{
        position: 'fixed', bottom: 100, right: 28, width: 390, maxHeight: 620, background: '#0d0d0d', border: '1px solid #222', borderRadius: 20, display: 'flex', flexDirection: 'column', overflow: 'hidden', zIndex: 9998,
        boxShadow: '0 24px 80px rgba(0,0,0,0.8)', transform: isOpen ? 'scale(1) translateY(0)' : 'scale(0.92) translateY(20px)', opacity: isOpen ? 1 : 0, pointerEvents: isOpen ? 'all' : 'none', transition: 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1), opacity 0.25s ease',
      }}>
        <div style={{ padding: '16px 18px', background: '#111', borderBottom: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <div style={{ width: 40, height: 40, background: '#0088ff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 16, color: '#fff', position: 'relative' }}>
            AI<span style={{ position: 'absolute', bottom: 1, right: 1, width: 10, height: 10, background: '#4ade80', borderRadius: '50%', border: '2px solid #111' }} />
          </div>
          <div>
            <strong style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 16, display: 'block', color: '#fff' }}>210 Tint Assistant</strong>
            <span style={{ fontSize: 12, color: '#6b7280' }}>UVIRON Certified · Columbia, MD</span>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button onClick={() => { setMessages([]); historyRef.current = []; setHasOpened(false); toggle(); setTimeout(toggle, 100); }} style={{ background: '#1a1a1a', border: 'none', color: '#6b7280', width: 28, height: 28, borderRadius: 7, cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>↺</button>
            <button onClick={toggle} style={{ background: '#1a1a1a', border: 'none', color: '#6b7280', width: 28, height: 28, borderRadius: 7, cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
          </div>
        </div>
        <div ref={msgsRef} style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 300, maxHeight: 400, scrollBehavior: 'smooth' }}>
          {messages.map((m, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', maxWidth: m.html ? '100%' : '86%', alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', animation: 'fadeUp 0.22s ease' }}>
              {m.html ? (
                <div dangerouslySetInnerHTML={{ __html: m.html }} />
              ) : (
                <div style={{ padding: '10px 14px', borderRadius: 16, fontSize: 13.5, lineHeight: 1.6, fontFamily: 'Inter, sans-serif', background: m.role === 'user' ? '#0c0e1f' : '#0f0f0f', border: m.role === 'user' ? '1px solid rgba(0,136,255,0.3)' : '1px solid #222', borderBottomRightRadius: m.role === 'user' ? 4 : 16, borderBottomLeftRadius: m.role === 'user' ? 16 : 4, color: '#fff' }} dangerouslySetInnerHTML={{ __html: formatMsg(m.content) }} />
              )}
            </div>
          ))}
          {typing && <div style={{ alignSelf: 'flex-start', background: '#0f0f0f', border: '1px solid #222', borderRadius: 16, borderBottomLeftRadius: 4, padding: '12px 16px', display: 'flex', gap: 5 }}>
            {[0,1,2].map(i => <span key={i} style={{ width: 6, height: 6, background: '#6b7280', borderRadius: '50%', animation: `tintDot 1.3s infinite ${i * 0.18}s` }} />)}
          </div>}
        </div>
        {messages.length <= 1 && (
          <div style={{ padding: '8px 16px 12px', display: 'flex', flexWrap: 'wrap', gap: 6, flexShrink: 0 }}>
            {['Packages & Pricing', 'I want to book', 'KOOLMAX Ceramic?', 'Mobile Service?'].map(q => (
              <button key={q} onClick={() => send(q)} style={{ background: 'transparent', border: '1px solid #222', color: '#fff', padding: '6px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'Inter' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#0088ff'; e.currentTarget.style.borderColor = '#0088ff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = '#222'; }}
              >{q}</button>
            ))}
          </div>
        )}
        <div style={{ borderTop: '1px solid #1a1a1a', padding: '12px 14px', display: 'flex', gap: 8, background: '#111', flexShrink: 0 }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
            placeholder="Ask about tinting, pricing, or book…"
            style={{ flex: 1, background: '#1a1a1a', border: '1px solid #333', borderRadius: 10, color: '#fff', fontSize: 16, padding: '9px 13px', outline: 'none', fontFamily: 'Inter' }} />
          <button onClick={() => send()} style={{ width: 38, height: 38, background: '#0088ff', border: 'none', borderRadius: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: '#fff', fontSize: 18 }}>➤</button>
        </div>
      </div>
    </>
  );
}

/* ═══ APP ═══ */
/* ═══ STICKY MOBILE BOOK BAR ═══ */
function MobileBookBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const fn = () => setShow(window.scrollY > window.innerHeight * 0.8);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);
  return (
    <div style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 9990,
      background: 'rgba(5,5,7,0.95)', backdropFilter: 'blur(20px)',
      borderTop: '1px solid rgba(0,136,255,0.15)',
      padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      transform: show ? 'translateY(0)' : 'translateY(100%)',
      transition: 'transform 0.4s cubic-bezier(.16,1,.3,1)',
    }}>
      <div>
        <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 15, color: '#fff', display: 'block' }}>210 Tint</span>
        <a href="tel:2403387762" style={{ fontSize: 13, color: '#8e8ea0', textDecoration: 'none' }}>(240) 338-7762</a>
      </div>
      <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{
        background: '#0088ff', color: '#fff', padding: '11px 28px', borderRadius: 3,
        fontSize: 14, fontWeight: 700, textDecoration: 'none',
        boxShadow: '0 4px 20px rgba(0,136,255,0.3)', flexShrink: 0,
      }}>Book Now</a>
    </div>
  );
}

/* ═══ BACK TO TOP BUTTON ═══ */
function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const fn = () => setShow(window.scrollY > 600);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);
  return (
    <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} style={{
      position: 'fixed', bottom: 100, left: 28, width: 44, height: 44,
      borderRadius: '50%', border: '1px solid rgba(255,255,255,0.08)',
      background: 'rgba(5,5,7,0.9)', backdropFilter: 'blur(10px)',
      color: '#8e8ea0', fontSize: 18, cursor: 'pointer', zIndex: 9980,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      opacity: show ? 1 : 0, pointerEvents: show ? 'all' : 'none',
      transform: show ? 'translateY(0)' : 'translateY(10px)',
      transition: 'all 0.3s cubic-bezier(.16,1,.3,1)',
    }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,136,255,0.3)'; e.currentTarget.style.color = '#0088ff'; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = '#8e8ea0'; }}
    >↑</button>
  );
}

/* ═══ TRUST BADGES ═══ */
function TrustBadges() {
  const badges = [
    { icon: ICONS.shield, label: 'UVIRON Certified', desc: 'Official performance film partner' },
    { icon: ICONS.star, label: '5-Star Google Rating', desc: '100+ five-star reviews' },
    { icon: ICONS.wrench, label: '1000+ Vehicles', desc: 'Professionally tinted' },
    { icon: ICONS.home, label: 'Mobile or Shop', desc: 'We come to you, or visit our Columbia shop' },
    { icon: ICONS.checkCircle, label: 'Lifetime Warranty', desc: 'On Nano Ceramic KOOLMAX' },
    { icon: ICONS.scissors, label: 'Computer-Cut', desc: 'No blade touches your car' },
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
      {badges.map((b, i) => (
        <div key={i} className={`rv d${(i % 4) + 1}`} style={{
          padding: '24px 20px', borderRadius: 4, background: '#0d0d14',
          border: '1px solid rgba(255,255,255,0.04)', textAlign: 'center',
          transition: 'all 0.4s cubic-bezier(.16,1,.3,1)',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,136,255,0.2)'; e.currentTarget.style.transform = 'translateY(-4px)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.04)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
          <span style={{ color: '#7dd3ff', display: 'flex', justifyContent: 'center', marginBottom: 12 }}><Ico d={b.icon} size={30} /></span>
          <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 14, display: 'block', marginBottom: 4 }}>{b.label}</span>
          <span style={{ fontSize: 12, color: '#8e8ea0' }}>{b.desc}</span>
        </div>
      ))}
    </div>
  );
}

/* ═══ BLOG: CERAMIC VS CARBON ═══ */
function CeramicVsCarbonPage() {
  useReveal();
  return (<div style={{ paddingTop: 130 }}><section style={{ padding: '0 28px 120px', maxWidth: 880, margin: '0 auto' }}>
    <SH tag="Film Guide" title="Ceramic vs Carbon Tint" sub="Which film is worth it? A detailed breakdown to help you decide." />

    <div className="rv" style={{ padding: '32px', borderRadius: 4, border: '1px solid rgba(0,136,255,0.15)', background: '#0a0a0f', marginBottom: 32 }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20, marginBottom: 16 }}>The Short Answer</h3>
      <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8 }}>If you want the <strong style={{ color: '#fff' }}>best heat rejection, clarity, and longevity</strong> — go ceramic. If you want <strong style={{ color: '#fff' }}>solid protection at a lower price</strong> — carbon is excellent. Both block 98%+ UV rays.</p>
    </div>

    {[
      { title: 'What is Carbon Tint?', body: 'Carbon tint uses carbon particles embedded in the film to block solar heat. It produces a deep matte-black finish that won\'t fade or turn purple over time. It\'s the most popular entry-level professional film and a massive upgrade over dyed tint. Our Premium Carbon and Nano Carbon PUREMAX films fall in this category.' },
      { title: 'What is Ceramic Tint?', body: 'Ceramic tint uses nano-ceramic particles — non-metallic, non-conductive technology that blocks significantly more infrared heat than carbon. Our UVIRON KOOLMAX Nano Ceramic rejects up to 89% of infrared heat while maintaining crystal-clear visibility, even at night. No haze, no signal interference.' },
      { title: 'Heat Rejection', body: 'This is the biggest difference. Carbon tint blocks 25–50% of solar heat depending on the grade. Ceramic blocks 50–75%. On a hot Maryland summer day, that difference is dramatic — your AC works less, your interior stays cooler, and your passengers are more comfortable.' },
      { title: 'Optical Clarity', body: 'Carbon tint has good clarity but can appear slightly darker from the inside, especially at night. Ceramic tint is crystal clear — it looks like there\'s nothing on the glass from the inside, even at darker shades. Night driving visibility is noticeably better with ceramic.' },
      { title: 'Warranty & Durability', body: 'Our Premium Carbon comes with a 3–5 year warranty. Nano Carbon PUREMAX carries a lifetime warranty. Nano Ceramic KOOLMAX also has a lifetime warranty. All UVIRON films are scratch-resistant, 2-ply 1.5mil, and will never bubble, peel, or discolor.' },
      { title: 'Price Difference', body: 'For a full sedan (no windshield), Premium Carbon is $215, Nano Carbon is $300, and Nano Ceramic is $455. The ceramic upgrade costs roughly 2x the entry price — but you get 2-3x the heat rejection and a lifetime warranty. For most customers, the comfort difference alone justifies it.' },
      { title: 'Signal Interference', body: 'None. All three of our film tiers — Premium Carbon, Nano Carbon, and Nano Ceramic — are 100% signal-safe. No interference with GPS, Bluetooth, cell service, toll transponders, or garage door openers. This is a common myth about ceramic tint that is not true for modern films.' },
      { title: 'Our Recommendation', body: 'If you drive daily and want the absolute best protection and comfort, go with Nano Ceramic KOOLMAX. If you\'re budget-conscious but still want quality, Nano Carbon PUREMAX is a fantastic middle ground with a lifetime warranty. Premium Carbon is perfect for daily drivers who want clean looks and UV protection at the best price.' },
    ].map((s, i) => (
      <div key={i} className={`rv d${(i % 3) + 1}`} style={{ padding: '28px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f', marginBottom: 10 }}>
        <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700, marginBottom: 10 }}>{s.title}</h3>
        <p style={{ color: '#8e8ea0', fontSize: 15, lineHeight: 1.8 }}>{s.body}</p>
      </div>
    ))}

    <div className="rv" style={{ textAlign: 'center', padding: '48px 28px', marginTop: 40, borderRadius: 4, background: 'rgba(0,136,255,0.04)', border: '1px solid rgba(0,136,255,0.1)' }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, marginBottom: 12 }}>Ready to Choose?</h3>
      <p style={{ color: '#8e8ea0', fontSize: 15, marginBottom: 24 }}>Our team can help you pick the perfect film for your vehicle and budget.</p>
      <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{ display: 'inline-block', background: '#0088ff', color: '#fff', padding: '15px 40px', borderRadius: 3, fontSize: 16, fontWeight: 700, textDecoration: 'none', boxShadow: '0 4px 30px rgba(0,136,255,0.3)' }}>Book a Consultation</a>
    </div>
  </section></div>);
}

/* ═══ BLOG: BEST TINT FOR MD SUMMERS ═══ */
function MDSummerTintPage() {
  useReveal();
  return (<div style={{ paddingTop: 130 }}><section style={{ padding: '0 28px 120px', maxWidth: 880, margin: '0 auto' }}>
    <SH tag="Seasonal Guide" title="Best Tint for Maryland Summers" sub="Beat the DMV heat with the right window film. Here's what actually works." />

    <div className="rv" style={{ padding: '32px', borderRadius: 4, border: '1px solid rgba(0,136,255,0.15)', background: '#0a0a0f', marginBottom: 32 }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20, marginBottom: 16 }}>Why Tint Matters in Maryland</h3>
      <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8 }}>Maryland summers hit 90°F+ with brutal humidity. Your car's interior can reach <strong style={{ color: '#fff' }}>140°F or higher</strong> when parked in the sun. The right window tint blocks infrared heat before it enters your cabin, reducing interior temps by up to 40°F and saving your AC from working overtime.</p>
    </div>

    {[
      { title: 'The #1 Pick: Nano Ceramic KOOLMAX', body: 'For Maryland summers, nano ceramic is the clear winner. UVIRON KOOLMAX blocks up to 89% of infrared radiation — the heat you feel through the glass. Even at lighter shades (35% or 50%), you get massive heat rejection without going too dark. It\'s the single best upgrade you can make for summer comfort.' },
      { title: 'Budget Option: Nano Carbon PUREMAX', body: 'If ceramic is outside your budget, Nano Carbon PUREMAX is a strong second choice. It blocks 35–58% of solar energy and 30–59% of infrared heat. You\'ll still feel a significant difference compared to no tint, and it comes with a lifetime warranty.' },
      { title: 'Best Shade for Front Windows (Legal)', body: 'Maryland law requires front side windows to allow more than 35% of light through. Our recommendation: 35% VLT on the fronts for maximum legal protection. At 35%, you get noticeable heat reduction while staying fully compliant. Pair it with 20% or 5% on the rears for a clean gradient look.' },
      { title: 'Windshield Tint: Worth It?', body: 'Absolutely — the windshield is your biggest glass surface and where the most heat enters. A ceramic windshield strip along the AS-1 line (top 5 inches) is legal in Maryland and blocks a surprising amount of heat and glare. Full windshield ceramic tint at 70% VLT is nearly invisible but blocks significant infrared heat.' },
      { title: 'How Much Cooler Will My Car Be?', body: 'With nano ceramic on all windows, expect your parked interior temperature to drop 25–40°F compared to untinted glass. Your AC will cool the cabin faster, use less fuel, and your leather/upholstery won\'t crack or fade from UV exposure. Most customers say the difference is immediately noticeable on the first hot day.' },
      { title: 'Best Time to Tint', body: 'Spring (March–May) is the best time to schedule tinting in Maryland. You get ahead of the summer heat, the film has ideal curing conditions (not too hot, not too cold), and our schedule isn\'t as packed as June–August. That said, we install year-round — even winter installations cure perfectly in a heated garage.' },
      { title: 'UV Protection for Your Family', body: 'All our films block 98–99.9% of UV radiation regardless of shade. This protects your skin from sun damage during daily commutes, protects kids in car seats, and prevents your dashboard, seats, and trim from fading and cracking. Even a light 70% VLT ceramic tint provides full UV protection.' },
    ].map((s, i) => (
      <div key={i} className={`rv d${(i % 3) + 1}`} style={{ padding: '28px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f', marginBottom: 10 }}>
        <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700, marginBottom: 10 }}>{s.title}</h3>
        <p style={{ color: '#8e8ea0', fontSize: 15, lineHeight: 1.8 }}>{s.body}</p>
      </div>
    ))}

    <div className="rv" style={{ textAlign: 'center', padding: '48px 28px', marginTop: 40, borderRadius: 4, background: 'rgba(0,136,255,0.04)', border: '1px solid rgba(0,136,255,0.1)' }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, marginBottom: 12 }}>Beat the Heat This Summer</h3>
      <p style={{ color: '#8e8ea0', fontSize: 15, marginBottom: 24 }}>Book now — we come to you, or drop off at our Columbia shop.</p>
      <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{ display: 'inline-block', background: '#0088ff', color: '#fff', padding: '15px 40px', borderRadius: 3, fontSize: 16, fontWeight: 700, textDecoration: 'none', boxShadow: '0 4px 30px rgba(0,136,255,0.3)' }}>Book Your Appointment</a>
    </div>
  </section></div>);
}

/* ═══ TINT SIMULATOR PAGE ═══ */
function TintSimulatorPage() {
  useReveal();
  return (<div style={{ paddingTop: 130 }}><section style={{ padding: '0 28px 120px', maxWidth: 1320, margin: '0 auto' }}>
    <SH tag="Try It" title="Tint Simulator" sub="Preview how different films and darkness levels look on your vehicle." />
    <TintSimulator />
  </section></div>);
}

/* ═══ STARLIGHT HEADLINER PAGE ═══ */
function StarlightPage({ go }: { go: (p: string) => void }) {
  useReveal();
  return (<div style={{ paddingTop: 130 }}><section style={{ padding: '0 28px 120px', maxWidth: 880, margin: '0 auto' }}>
    <SH tag="New Service" title="Starlight Headliner" sub="A custom fiber-optic galaxy installed in your car's ceiling. Made for night drives." />

    <div className="rv" style={{ padding: '32px', borderRadius: 4, border: '1px solid rgba(0,136,255,0.15)', background: 'linear-gradient(180deg,#0a0a0f 0%,#0a1620 100%)', marginBottom: 32 }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20, marginBottom: 16 }}>What Is a Starlight Headliner?</h3>
      <p style={{ color: '#8e8ea0', fontSize: 16, lineHeight: 1.8 }}>Starlight headliners replace your car's stock fabric ceiling with hundreds of fiber-optic strands that create a starry-night effect. Originally made famous by Rolls-Royce, the install is now available for any vehicle. The lights are dimmable, energy-efficient, and wired into your dome light or a hidden switch.</p>
    </div>

    <div className="rv" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 14, marginBottom: 32 }}>
      <div style={{ padding: '24px 22px', borderRadius: 4, background: '#0a0a0f', border: '1px solid rgba(0,136,255,0.3)' }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#60a5fa' }}>Starter</span>
        <div style={{ marginTop: 10 }}><span style={{ fontFamily: 'Space Grotesk', fontSize: 32, fontWeight: 800 }}>$950</span></div>
        <p style={{ color: '#8e8ea0', fontSize: 13, marginTop: 10, lineHeight: 1.6 }}>550 stars — clean, even galaxy effect. Great entry-level install.</p>
      </div>
      <div style={{ padding: '24px 22px', borderRadius: 4, background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.04)' }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#4a4a5a' }}>Add Density</span>
        <div style={{ marginTop: 10 }}><span style={{ fontFamily: 'Space Grotesk', fontSize: 32, fontWeight: 800 }}>+$115–175</span></div>
        <p style={{ color: '#8e8ea0', fontSize: 13, marginTop: 10, lineHeight: 1.6 }}>Per additional 100 stars. Build a denser, more dramatic night sky.</p>
      </div>
    </div>

    {[
      { title: 'Fully Customizable', body: 'Choose your star density (550 base, up to 1,500+), shooting-star effects, color temperature, and even constellation patterns. We design each install to match the vibe of your vehicle.' },
      { title: 'Premium Fiber Optics', body: 'We use high-grade fiber strands paired with a dimmable LED illuminator. The result: pinpoint stars with no hot spots, no wiring visible, and zero impact on your headliner once installed.' },
      { title: 'Professional Headliner Removal', body: 'Your headliner is carefully removed, the fiber array is hand-installed point-by-point, and the headliner is reinstalled with no signs of modification. The factory finish is preserved.' },
      { title: 'Dimmable & Switchable', body: 'Wired into your dome light circuit by default, or we can run a discreet switch. Dim from a soft accent glow all the way up to a full night-sky effect.' },
      { title: 'Safe for Your Vehicle', body: 'Low-voltage LED system pulls minimal power, generates no heat, and is fully reversible. No drilling into roof panels, no damage to electronics, no impact on your warranty.' },
    ].map((s, i) => (
      <div key={i} className={`rv d${(i % 3) + 1}`} style={{ padding: '28px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f', marginBottom: 10 }}>
        <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700, marginBottom: 10 }}>{s.title}</h3>
        <p style={{ color: '#8e8ea0', fontSize: 15, lineHeight: 1.8 }}>{s.body}</p>
      </div>
    ))}

    <div className="rv" style={{ textAlign: 'center', padding: '48px 28px', marginTop: 40, borderRadius: 4, background: 'rgba(0,136,255,0.04)', border: '1px solid rgba(0,136,255,0.1)' }}>
      <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, marginBottom: 12 }}>Turn Your Ceiling Into a Galaxy</h3>
      <p style={{ color: '#8e8ea0', fontSize: 15, marginBottom: 24 }}>Book a Starlight install or chat with us about custom designs.</p>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
        <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{ display: 'inline-block', background: '#0088ff', color: '#fff', padding: '15px 40px', borderRadius: 3, fontSize: 16, fontWeight: 700, textDecoration: 'none', boxShadow: '0 4px 30px rgba(0,136,255,0.3)' }}>Book Now</a>
        <button onClick={() => go('pricing')} style={{ background: 'transparent', color: '#fff', padding: '15px 40px', borderRadius: 3, border: '1px solid rgba(255,255,255,0.12)', fontSize: 16, fontWeight: 500, cursor: 'pointer' }}>View All Pricing</button>
      </div>
    </div>
  </section></div>);
}

/* ═══ STARLIGHT SALE PAGE ═══ */
function StarlightSalePage({ go }: { go: (p: string) => void }) {
  useReveal();
  const orig = [920, 115, 165];
  const disc = [800, 100, 145];
  return (
    <div style={{ paddingTop: 130 }}>
      <section style={{ padding: '0 28px 120px', maxWidth: 900, margin: '0 auto' }}>
        {/* Header */}
        <div className="rv" style={{ textAlign: 'center', marginBottom: 56 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(0,136,255,0.12)', border: '1px solid rgba(0,136,255,0.3)', borderRadius: 24, padding: '6px 18px', marginBottom: 20 }}>
            <span style={{ fontSize: 18 }}>✦</span>
            <span style={{ color: '#7dd3ff', fontSize: 13, fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>Starlight Special</span>
          </div>
          <h1 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(36px,6vw,64px)', fontWeight: 800, lineHeight: 1.1, marginBottom: 16 }}>
            Starlight Headliner<br />
            <span className="grad-text">15% Off — Right Now</span>
          </h1>
          <p style={{ color: '#8e8ea0', fontSize: 18, maxWidth: 560, margin: '0 auto 32px' }}>
            Transform your ceiling into a custom night sky. Save 15% on every package.
          </p>
          {/* Offer badge */}
          <div style={{ display: 'inline-block', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 4, padding: '8px 20px', color: '#f87171', fontWeight: 700, fontSize: 14, letterSpacing: '1px' }}>
            15% OFF EVERY STARLIGHT PACKAGE
          </div>
        </div>

        {/* Pricing cards */}
        <div className="rv d1" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 14, marginBottom: 48 }}>
          {/* Starter */}
          <div style={{ padding: '36px 32px', borderRadius: 4, border: '1px solid rgba(0,136,255,0.35)', background: 'linear-gradient(135deg,rgba(0,136,255,0.08),rgba(0,136,255,0.02))', boxShadow: '0 0 40px rgba(0,136,255,0.08)', textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(0,136,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: 22 }}>✦</div>
            <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 22, marginBottom: 8 }}>Starter Package</h3>
            <p style={{ color: '#8e8ea0', fontSize: 14, marginBottom: 24 }}>550 fiber optic stars — most popular</p>
            <div style={{ marginBottom: 8 }}>
              <span style={{ color: '#4a4a5a', fontSize: 16, textDecoration: 'line-through', marginRight: 8 }}>${orig[0]}</span>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 42, color: '#fff' }}>${disc[0]}</span>
            </div>
            <div style={{ display: 'inline-block', background: 'rgba(0,136,255,0.2)', borderRadius: 2, padding: '3px 10px', color: '#7dd3ff', fontSize: 12, fontWeight: 700, marginBottom: 28 }}>SAVE ${orig[0] - disc[0]}</div>
            <button onClick={() => go('contact')} style={{ width: '100%', padding: '14px', background: '#0088ff', color: '#fff', border: 'none', borderRadius: 3, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>Book Now</button>
          </div>

          {/* Add-on standard */}
          <div style={{ padding: '36px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.06)', background: '#0a0a0f', textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: 22 }}>＋</div>
            <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 22, marginBottom: 8 }}>Extra Stars — Standard</h3>
            <p style={{ color: '#8e8ea0', fontSize: 14, marginBottom: 24 }}>+100 stars added to any package</p>
            <div style={{ marginBottom: 8 }}>
              <span style={{ color: '#4a4a5a', fontSize: 16, textDecoration: 'line-through', marginRight: 8 }}>${orig[1]}</span>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 42, color: '#fff' }}>${disc[1]}</span>
            </div>
            <div style={{ display: 'inline-block', background: 'rgba(0,136,255,0.1)', borderRadius: 2, padding: '3px 10px', color: '#7dd3ff', fontSize: 12, fontWeight: 700, marginBottom: 28 }}>SAVE ${orig[1] - disc[1]}</div>
            <button onClick={() => go('contact')} style={{ width: '100%', padding: '14px', background: 'transparent', color: '#fff', border: '1px solid rgba(0,136,255,0.4)', borderRadius: 3, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>Add On</button>
          </div>

          {/* Add-on premium */}
          <div style={{ padding: '36px 32px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.06)', background: '#0a0a0f', textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: 22 }}>✦✦</div>
            <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 22, marginBottom: 8 }}>Extra Stars — Premium</h3>
            <p style={{ color: '#8e8ea0', fontSize: 14, marginBottom: 24 }}>+100 premium-density stars</p>
            <div style={{ marginBottom: 8 }}>
              <span style={{ color: '#4a4a5a', fontSize: 16, textDecoration: 'line-through', marginRight: 8 }}>${orig[2]}</span>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 42, color: '#fff' }}>${disc[2]}</span>
            </div>
            <div style={{ display: 'inline-block', background: 'rgba(0,136,255,0.1)', borderRadius: 2, padding: '3px 10px', color: '#7dd3ff', fontSize: 12, fontWeight: 700, marginBottom: 28 }}>SAVE ${orig[2] - disc[2]}</div>
            <button onClick={() => go('contact')} style={{ width: '100%', padding: '14px', background: 'transparent', color: '#fff', border: '1px solid rgba(0,136,255,0.4)', borderRadius: 3, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>Add On</button>
          </div>
        </div>

        {/* What's included */}
        <div className="rv d2" style={{ padding: '40px 36px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.04)', background: '#0a0a0f', marginBottom: 40 }}>
          <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20, marginBottom: 24 }}>What's Included</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 16 }}>
            {['Fiber optic star ceiling install','Custom star density layout','Mobile or drop off at our shop','Professional-grade materials','Clean install, no mess left behind','Book online in under 2 minutes'].map((item, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#8e8ea0', fontSize: 14 }}>
                <span style={{ color: '#0088ff', fontSize: 16, flexShrink: 0 }}>✓</span>
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="rv d3" style={{ textAlign: 'center' }}>
          <p style={{ color: '#8e8ea0', fontSize: 15, marginBottom: 24 }}>Questions? Call or text <a href="tel:2403387762" style={{ color: '#7dd3ff', textDecoration: 'none' }}>(240) 338-7762</a></p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{ padding: '16px 40px', background: '#0088ff', color: '#fff', borderRadius: 3, fontWeight: 700, fontSize: 16, textDecoration: 'none' }}>Book at Sale Price</a>
            <button onClick={() => go('starlight')} style={{ padding: '16px 40px', background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 3, fontWeight: 600, fontSize: 16, cursor: 'pointer' }}>Learn More</button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   DETAILING PAGE — DATA
   ═══════════════════════════════════════════════════ */
const DETAIL_PRICES: Record<string, Record<string, number>> = {
  sedan:     { essential: 140, signature: 255, elite: 460 },
  'suv-small': { essential: 160, signature: 300, elite: 550 },
  'suv-large': { essential: 185, signature: 345, elite: 645 },
};

const TIERS = [
  {
    id: 'essential', name: 'Maintenance', tagline: 'Routine wash + interior cleanup',
    includes: [
      { text: 'Exterior hand wash', bold: false },
      { text: 'Wheels and tires cleaned, tires dressed', bold: false },
      { text: 'Interior vacuum (carpets, seats, mats)', bold: false },
      { text: 'Interior wipe-down (dash, console, doors)', bold: false },
      { text: 'Windows cleaned inside and out', bold: false },
    ],
  },
  {
    id: 'signature', name: 'Protect', tagline: 'Adds clay bar + 6-month paint sealant', featured: true,
    includes: [
      { text: 'Everything in Maintenance', bold: false },
      { text: 'Clay-bar paint decontamination', bold: true },
      { text: '6-month paint sealant', bold: true },
      { text: 'Deep interior clean — steam + light stain removal', bold: true },
      { text: 'Leather conditioning or fabric protection', bold: false },
    ],
  },
  {
    id: 'elite', name: 'Restore', tagline: 'Adds polish + 12-month sealant + headlights',
    includes: [
      { text: 'Everything in Protect', bold: false },
      { text: 'Single-stage polish (swirl removal, gloss)', bold: true },
      { text: '12-month premium paint sealant', bold: true },
      { text: 'Headlight restoration', bold: true },
      { text: 'Engine bay cleaning', bold: false },
    ],
  },
];

const ADDONS = [
  { name: 'Ceramic Coating', price: '$690 – $1,380+', sub: '1–3 year premium protection. Requires paint correction prep.' },
  { name: 'Multi-Stage Paint Correction', price: '$405 – $805+', sub: 'For significant swirl marks, oxidation, and scratches.' },
  { name: 'Odor Removal / Ozone Treatment', price: '$85 – $175', sub: 'Eliminates stubborn odors, smoke, and bacteria permanently.' },
  { name: 'Pet Hair Removal', price: '$60 – $115', sub: 'Deep extraction of embedded pet hair from carpets and seats.' },
  { name: 'Fabric / Carpet Extraction', price: '$115 – $230', sub: 'Hot water extraction to lift deep-set stains and grime.' },
];

/* ── DETAILING HERO ── */
function DetailingHero() {
  return (
    <section style={{ position: 'relative', padding: '160px 28px 80px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
        <h1 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(40px, 7vw, 92px)', fontWeight: 800, letterSpacing: '-3px', lineHeight: 1, maxWidth: 920, animation: 'fadeUp 0.9s ease forwards', animationDelay: '0.15s', opacity: 0 }}>
          Hand-detailed cars. At your driveway.
        </h1>

        <p style={{ color: '#8e8ea0', fontSize: 'clamp(15px, 1.4vw, 18px)', lineHeight: 1.75, maxWidth: 600, marginTop: 32, animation: 'fadeUp 0.9s ease forwards', animationDelay: '0.3s', opacity: 0 }}>
          We bring the equipment, the water, and the supplies to your driveway — or drop your car at our Columbia shop. Either way, we cover Columbia, Ellicott City, Annapolis, and across the DMV.
        </p>

        <div style={{ display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap', marginTop: 44, animation: 'fadeUp 0.9s ease forwards', animationDelay: '0.45s', opacity: 0 }}>
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{ padding: '16px 40px', background: '#0088ff', color: '#fff', borderRadius: 3, fontWeight: 700, fontSize: 16, textDecoration: 'none', boxShadow: '0 4px 40px rgba(0,136,255,0.5)' }}>Book a Detail</a>
          <a href="tel:2403387762" style={{ color: '#7dd3ff', fontSize: 15, fontWeight: 600, textDecoration: 'none' }}>or call (240) 338-7762</a>
        </div>
      </div>
    </section>
  );
}

/* ── PRICING MATRIX ── */
function PricingMatrix() {
  type Size = 'sedan' | 'suv-small' | 'suv-large';
  const [size, setSize] = useState<Size>('sedan');
  const [fading, setFading] = useState(false);

  const switchSize = (s: Size) => {
    if (s === size) return;
    setFading(true);
    setTimeout(() => { setSize(s); setFading(false); }, 180);
  };

  const sizeOpts: { id: Size; label: string }[] = [
    { id: 'sedan', label: 'Sedan / Coupe' },
    { id: 'suv-small', label: 'Small SUV / Truck' },
    { id: 'suv-large', label: 'Large SUV / Van' },
  ];

  const prices = DETAIL_PRICES[size];

  return (
    <section id="detail-pricing" style={{ padding: '100px 28px' }}>
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
        <SH tag="Service Packages" title="Choose Your Detail Level" sub="All packages are fully mobile. We bring professional-grade equipment directly to you." />

        {/* Vehicle size toggle */}
        <div className="rv" style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 56, flexWrap: 'wrap' }}>
          {sizeOpts.map(o => (
            <button key={o.id} onClick={() => switchSize(o.id)} style={{
              padding: '12px 24px', borderRadius: 4, cursor: 'pointer', fontFamily: 'Inter', fontSize: 15,
              transition: 'all 0.3s cubic-bezier(.16,1,.3,1)',
              background: size === o.id ? 'rgba(0,136,255,0.15)' : '#101018',
              border: size === o.id ? '1px solid rgba(0,136,255,0.45)' : '1px solid rgba(255,255,255,0.04)',
              color: size === o.id ? '#fff' : '#8e8ea0', fontWeight: size === o.id ? 700 : 500,
            }}>{o.label}</button>
          ))}
        </div>

        {/* Tier cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(285px, 1fr))', gap: 20 }}>
          {TIERS.map((tier, i) => {
            const price = prices[tier.id];
            return (
              <div key={tier.id} className={`tilt-card rv d${i}`} style={{
                position: 'relative', padding: '36px 32px 32px', borderRadius: 6,
                display: 'flex', flexDirection: 'column',
                background: tier.featured ? 'linear-gradient(150deg, rgba(0,136,255,0.12) 0%, rgba(0,136,255,0.03) 100%)' : '#0a0a0f',
                border: tier.featured ? '1px solid rgba(0,136,255,0.38)' : '1px solid rgba(255,255,255,0.04)',
                boxShadow: tier.featured ? '0 8px 60px rgba(0,136,255,0.14)' : 'none',
              }}>
                {tier.featured && (
                  <div style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', background: '#0088ff', color: '#fff', padding: '4px 22px', borderRadius: 2, fontSize: 11, fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Most Popular</div>
                )}
                <div style={{ marginBottom: 24 }}>
                  <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 26, fontWeight: 800, marginBottom: 6 }}>{tier.name}</h3>
                  <p style={{ color: '#8e8ea0', fontSize: 14, lineHeight: 1.5 }}>{tier.tagline}</p>
                </div>

                {/* Price — fades on vehicle switch */}
                <div style={{ marginBottom: 28, opacity: fading ? 0 : 1, transition: 'opacity 0.18s ease' }}>
                  <span style={{ fontSize: 12, color: '#4a4a5a', letterSpacing: '1px' }}>Starting at</span>
                  <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 15, color: '#ef4444', textDecoration: 'line-through', marginTop: 4 }}>${saleOrig(price)}</div>
                  <div style={{ fontFamily: 'Space Grotesk', fontWeight: 800, lineHeight: 1 }}>
                    <span style={{ fontSize: 20, color: '#7dd3ff', verticalAlign: 'top', lineHeight: '44px', textShadow: '0 0 10px rgba(0,136,255,0.5)' }}>$</span>
                    <span style={{ fontSize: 52, color: '#7dd3ff', textShadow: '0 0 20px rgba(0,136,255,0.45)' }}>{price}</span>
                    <span style={{ fontSize: 22, color: '#4a4a5a', marginLeft: 1 }}>+</span>
                  </div>
                  <div style={{ display: 'inline-block', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 2, padding: '2px 8px', color: '#f87171', fontSize: 10, fontWeight: 700, letterSpacing: '1px', marginTop: 6 }}>15% OFF</div>
                </div>

                {/* Inclusions */}
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 32, flex: 1 }}>
                  {tier.includes.map((item, j) => (
                    <li key={j} style={{ display: 'flex', gap: 10, fontSize: 14, lineHeight: 1.5, color: '#8e8ea0' }}>
                      <span style={{ color: '#0088ff', flexShrink: 0, marginTop: 1 }}>✓</span>
                      <span style={{ fontWeight: item.bold ? 600 : 400, color: item.bold ? '#eeeef2' : '#8e8ea0' }}>{item.text}</span>
                    </li>
                  ))}
                </ul>

                <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{
                  display: 'block', textAlign: 'center', padding: '14px 20px', borderRadius: 3,
                  background: tier.featured ? '#0088ff' : 'transparent',
                  border: tier.featured ? 'none' : '1px solid rgba(0,136,255,0.4)',
                  color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none',
                  transition: 'all 0.3s cubic-bezier(.16,1,.3,1)',
                  boxShadow: tier.featured ? '0 4px 30px rgba(0,136,255,0.4)' : 'none',
                }}>Book this package</a>
              </div>
            );
          })}
        </div>
        <p className="rv" style={{ textAlign: 'center', color: '#4a4a5a', fontSize: 13, marginTop: 24, lineHeight: 1.7 }}>
          All prices are starting rates. Heavily soiled or neglected vehicles may be quoted separately.<br />Mobile travel fee of $1.75/mile applies outside Columbia, MD.
        </p>
      </div>
    </section>
  );
}

/* ── ADD-ONS GRID ── */
function AddOnsGrid() {
  return (
    <section style={{ padding: '80px 28px', borderTop: '1px solid rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.03)', background: 'rgba(0,136,255,0.015)' }}>
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
        <SH tag="À La Carte" title="Premium Add-On Services" sub="Enhance any package — or book standalone. Every service performed by certified mobile detailers." />
        <div className="addon-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16 }}>
          {ADDONS.map((addon, i) => (
            <div key={addon.name} className={`rv d${i % 5}`} style={{
              padding: '28px', background: '#0a0a0f',
              border: '1px solid rgba(255,255,255,0.04)', borderRadius: 6,
              transition: 'border-color 0.3s',
            }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(0,136,255,0.25)')}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.04)')}
            >
              <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 17, fontWeight: 700, marginBottom: 8 }}>{addon.name}</h3>
              <div style={{ fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 800, color: '#0088ff', marginBottom: 10 }}>{addon.price}</div>
              <p style={{ color: '#8e8ea0', fontSize: 13, lineHeight: 1.65 }}>{addon.sub}</p>
            </div>
          ))}
        </div>
        <div className="rv" style={{ textAlign: 'center', marginTop: 40 }}>
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{ display: 'inline-block', padding: '14px 36px', background: 'transparent', color: '#0088ff', border: '1px solid rgba(0,136,255,0.4)', borderRadius: 3, fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>Inquire About Add-Ons</a>
        </div>
      </div>
    </section>
  );
}

/* ── BUNDLES SECTION ── */
function BundlesSection({ go }: { go: (p: string) => void }) {
  const bundles = [
    {
      name: 'Detail + Ceramic Window Tint',
      badge: 'Save 15%',
      services: ['Restore-tier detail', 'Full-vehicle KOOLMAX Nano Ceramic tint'],
      desc: 'Best for new or recently bought cars. Get a full polish and 12-month sealant, then add our top ceramic tint — all in one visit.',
      cta: () => window.open('https://calendly.com/210tints', '_blank'),
      mega: false,
    },
    {
      name: 'Detail + Starlight Headliner',
      badge: 'Save 10%',
      services: ['Protect-tier detail', 'Fiber-optic starlight headliner install'],
      desc: 'Pairs a deep interior + paint sealant with a custom fiber-optic ceiling. Clean exterior and a finished interior in one go.',
      cta: () => window.open('https://calendly.com/210tints', '_blank'),
      mega: false,
    },
    {
      name: '210 Signature',
      badge: 'Save $600+',
      price: { coupe: 1515, sedan: 1720, suv: 1995 },
      services: [
        'Restore-tier detail (polish + 12-month sealant + headlights)',
        'Full-vehicle KOOLMAX Nano Ceramic tint (windshield included)',
        'Fiber-optic starlight headliner (550 stars)',
        'Computer-cut precision film',
      ],
      desc: 'The full 210 Tint experience. Every service we offer combined into one appointment — protection, clarity, and a showpiece interior.',
      cta: () => window.open('https://calendly.com/210tints', '_blank'),
      mega: true,
    },
  ];

  return (
    <section style={{ padding: '100px 28px' }}>
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
        <SH tag="Bundle &amp; Save" title="Tint + Detail Packages" sub="Combine services for premium results and real savings. Installed together in one visit." />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
          {bundles.map((b, i) => (
            <div key={b.name} className={`rv d${i}`} style={{
              padding: '40px 36px', borderRadius: 8, position: 'relative', overflow: 'hidden',
              background: b.mega
                ? 'linear-gradient(145deg, rgba(0,136,255,0.16) 0%, rgba(0,136,255,0.05) 100%)'
                : 'linear-gradient(145deg, rgba(0,136,255,0.09) 0%, rgba(0,136,255,0.02) 100%)',
              border: b.mega ? '1px solid rgba(0,136,255,0.5)' : '1px solid rgba(0,136,255,0.28)',
              boxShadow: b.mega ? '0 4px 60px rgba(0,136,255,0.18)' : '0 4px 50px rgba(0,136,255,0.07)',
            }}>
              <div style={{ position: 'absolute', top: -50, right: -50, width: 200, height: 200, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,136,255,0.1) 0%, transparent 70%)', pointerEvents: 'none' }} />
              {b.mega && (
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #0088ff, #7dd3ff, #0088ff)', backgroundSize: '200% auto', animation: 'shimmer 3s linear infinite' }} />
              )}
              <span style={{ display: 'inline-block', background: b.mega ? 'linear-gradient(90deg, #0088ff, #60a5fa)' : '#0088ff', color: '#fff', padding: '4px 14px', borderRadius: 2, fontSize: 12, fontWeight: 700, letterSpacing: '1px', marginBottom: 24 }}>{b.badge}</span>
              <h3 style={{ fontFamily: 'Space Grotesk', fontSize: b.mega ? 28 : 22, fontWeight: 800, marginBottom: b.mega ? 8 : 18 }}>{b.name}</h3>
              {'price' in b && b.price && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'Space Grotesk', fontSize: 14, color: '#ef4444', textDecoration: 'line-through' }}>${saleOrig(b.price.sedan).toLocaleString()}</span>
                    <span style={{ fontFamily: 'Space Grotesk', fontSize: 36, fontWeight: 800, color: '#7dd3ff', textShadow: '0 0 16px rgba(0,136,255,0.5)' }}>${b.price.sedan.toLocaleString()}</span>
                    <span style={{ color: '#8e8ea0', fontSize: 13 }}>sedan&nbsp;&nbsp;·&nbsp;&nbsp;</span>
                    <span style={{ fontFamily: 'Space Grotesk', fontSize: 14, color: '#ef4444', textDecoration: 'line-through' }}>${saleOrig(b.price.suv).toLocaleString()}</span>
                    <span style={{ fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, color: '#7dd3ff', textShadow: '0 0 12px rgba(0,136,255,0.45)' }}>${b.price.suv.toLocaleString()}</span>
                    <span style={{ color: '#8e8ea0', fontSize: 13 }}>SUV</span>
                  </div>
                  <div style={{ marginTop: 6, fontSize: 13, color: '#8e8ea0' }}>
                    Coupe: <span style={{ fontFamily: 'Space Grotesk', fontSize: 12, color: '#ef4444', textDecoration: 'line-through', marginRight: 4 }}>${saleOrig(b.price.coupe).toLocaleString()}</span>
                    <span style={{ color: '#7dd3ff', fontWeight: 600, textShadow: '0 0 8px rgba(0,136,255,0.45)' }}>${b.price.coupe.toLocaleString()}</span>
                  </div>
                </div>
              )}
              <div style={{ marginBottom: 18 }}>
                {b.services.map(s => (
                  <div key={s} style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
                    <span style={{ color: '#0088ff', fontSize: 18, lineHeight: 1 }}>+</span>
                    <span style={{ color: '#eeeef2', fontWeight: 600, fontSize: 15 }}>{s}</span>
                  </div>
                ))}
              </div>
              <p style={{ color: '#8e8ea0', fontSize: 14, lineHeight: 1.75, marginBottom: 30 }}>{b.desc}</p>
              <button onClick={b.cta} className={b.mega ? 'magnetic-btn' : ''} style={{
                display: 'block', width: '100%', padding: '14px', background: '#0088ff', border: 'none',
                color: '#fff', borderRadius: 3, fontWeight: 700, fontSize: 15, cursor: 'pointer',
                boxShadow: b.mega ? '0 4px 40px rgba(0,136,255,0.55)' : '0 4px 30px rgba(0,136,255,0.38)', transition: 'all 0.3s',
              }}>Book This Bundle</button>
            </div>
          ))}
        </div>

        {/* Cross-link to tint page */}
        <div className="rv" style={{ textAlign: 'center', marginTop: 40 }}>
          <p style={{ color: '#8e8ea0', fontSize: 14, marginBottom: 12 }}>Want to explore just tinting options?</p>
          <button onClick={() => go('pricing')} style={{ background: 'none', border: 'none', color: '#0088ff', fontWeight: 600, fontSize: 15, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>View Window Tinting Packages →</button>
        </div>
      </div>
    </section>
  );
}

/* ── DETAILING PAGE ── */
function DetailingPage({ go }: { go: (p: string) => void }) {
  useReveal();
  return (
    <div>
      <DetailingHero />

      <PricingMatrix />

      <SectionDivider variant="dots" />

      <AddOnsGrid />

      <SectionDivider variant="glow" />

      <BundlesSection go={go} />

      {/* Bottom CTA */}
      <section style={{ padding: '88px 28px', textAlign: 'center' }}>
        <div style={{ maxWidth: 580, margin: '0 auto' }}>
          <p className="rv" style={{ fontSize: 11, letterSpacing: '4px', textTransform: 'uppercase', color: '#0088ff', fontWeight: 700, marginBottom: 16 }}>Ready to Book?</p>
          <h2 className="rv d1" style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(28px,4vw,48px)', fontWeight: 800, letterSpacing: '-1.5px', marginBottom: 16 }}>Your Car Deserves This.</h2>
          <p className="rv d2" style={{ color: '#8e8ea0', fontSize: 16, marginBottom: 36, lineHeight: 1.75 }}>
            Mobile detailing across Columbia, MD and the entire DMV. No shop visit. No hassle. Booked in under two minutes.
          </p>
          <div className="rv d3" style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" className="magnetic-btn" style={{ padding: '16px 44px', background: '#0088ff', color: '#fff', borderRadius: 3, fontWeight: 700, fontSize: 16, textDecoration: 'none', boxShadow: '0 4px 40px rgba(0,136,255,0.5)' }}>Book a Detail</a>
            <a href="tel:2403387762" style={{ padding: '16px 40px', background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 3, fontWeight: 600, fontSize: 16, textDecoration: 'none' }}>(240) 338-7762</a>
          </div>
        </div>
      </section>
    </div>
  );
}

/* How long the email popup / chat bubble stay away after being seen or closed */
const LEAD_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

/* ═══ LEAD CAPTURE POPUP — collects email + phone on first visit, posts to Google Sheet ═══ */
function LeadCapturePopup() {
  // Paste the Web App URL of your deployed Google Apps Script here (see DEPLOY note below).
  const LEAD_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwq3_ioG3zC_Ff-KmDZFMzXDM1hBVNZqF8e1djMBLAhjAHTajpZ93YlNvtOslBD4OjF/exec';

  const [show, setShow] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Show once, 8s into a visit. After a signup it never returns; after closing it
  // stays away for 14 days.
  useEffect(() => {
    try {
      if (localStorage.getItem('210-lead-submitted-v2') === '1') return;
      const dismissedAt = Number(localStorage.getItem('210-lead-dismissed-at') || 0);
      if (dismissedAt && Date.now() - dismissedAt < LEAD_SNOOZE_MS) return;
    } catch { /* storage blocked — fall through and show once */ }
    const t = setTimeout(() => setShow(true), 8000);
    return () => clearTimeout(t);
  }, []);

  const close = () => {
    setShow(false);
    try { localStorage.setItem('210-lead-dismissed-at', String(Date.now())); } catch { /* ignore */ }
  };

  const validPhone = (p: string) => p.replace(/[^0-9]/g, '').length >= 10;
  const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validEmail(email)) { setError('Please enter a valid email.'); return; }
    if (!validPhone(phone)) { setError('Please enter a valid phone number.'); return; }
    setSubmitting(true);
    const lead = { name: name.trim(), email: email.trim(), phone: phone.trim(), source: '210tint.com popup', ts: new Date().toISOString() };
    // Keep a local backup of every lead in case the sheet endpoint is unreachable.
    try {
      const prev = JSON.parse(localStorage.getItem('210-leads') || '[]');
      prev.push(lead);
      localStorage.setItem('210-leads', JSON.stringify(prev));
    } catch { /* ignore */ }
    // Post to the Google Apps Script web app. Apps Script doesn't send CORS headers,
    // so we use no-cors + a simple content-type to avoid a preflight; the row still lands.
    if (LEAD_ENDPOINT && !LEAD_ENDPOINT.includes('PASTE_YOUR_SCRIPT_ID')) {
      try {
        await fetch(LEAD_ENDPOINT, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(lead),
        });
      } catch { /* opaque/no-cors — assume delivered, backup kept above */ }
    }
    setSubmitting(false);
    setDone(true);
    localStorage.setItem('210-lead-submitted-v2', '1');
  };

  if (!show) return null;

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '14px 16px', borderRadius: 8, fontSize: 15,
    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#fff', outline: 'none', fontFamily: 'Inter', boxSizing: 'border-box',
  };

  return (
    <div data-lead-popup role="dialog" aria-modal="true" aria-label="Get 15% off" onClick={close} style={{
      position: 'fixed', inset: 0, zIndex: 99998, background: 'rgba(0,0,0,0.78)',
      backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 20, animation: 'fadeIn 0.4s ease',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        position: 'relative', width: '100%', maxWidth: 420, background: '#0c0c10',
        border: '1px solid rgba(0,136,255,0.25)', borderRadius: 18, padding: '40px 34px 34px',
        boxShadow: '0 30px 90px rgba(0,0,0,0.7), 0 0 60px rgba(0,136,255,0.12)',
        animation: 'popIn 0.45s cubic-bezier(0.34,1.56,0.64,1)',
      }}>
        <style>{`@keyframes popIn{from{opacity:0;transform:scale(0.9) translateY(20px)}to{opacity:1;transform:scale(1) translateY(0)}}`}</style>
        {/* Close button */}
        <button onClick={close} aria-label="Close" style={{
          position: 'absolute', top: 14, right: 14, width: 32, height: 32, borderRadius: '50%',
          border: 'none', background: 'rgba(255,255,255,0.06)', color: '#9a9aa5', cursor: 'pointer',
          fontSize: 18, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>×</button>

        {!done ? (
          <>
            <div style={{ display: 'inline-block', background: 'rgba(0,136,255,0.12)', border: '1px solid rgba(0,136,255,0.3)', borderRadius: 100, padding: '5px 14px', fontSize: 11, fontWeight: 700, letterSpacing: '1.5px', color: '#7dd3ff', textTransform: 'uppercase', marginBottom: 16 }}>
              Exclusive Offer
            </div>
            <h2 style={{ fontFamily: 'Space Grotesk', fontSize: 26, fontWeight: 800, color: '#fff', lineHeight: 1.15, margin: '0 0 10px' }}>
              Claim <span style={{ color: '#7dd3ff', textShadow: '0 0 20px rgba(0,136,255,0.5)' }}>15% off</span>
            </h2>
            <p style={{ fontFamily: 'Inter', fontSize: 14, color: '#9a9aa5', lineHeight: 1.5, margin: '0 0 22px' }}>
              Drop your email & number and we'll send you 15% off your first service, plus first access to future deals from 210 Tint. No spam — just the good stuff.
            </p>
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input style={inputStyle} type="text" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
              <input style={inputStyle} type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <input style={inputStyle} type="tel" placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              {error && <p style={{ color: '#f87171', fontSize: 13, margin: 0, fontFamily: 'Inter' }}>{error}</p>}
              <button type="submit" disabled={submitting} style={{
                marginTop: 4, padding: '15px', borderRadius: 8, border: 'none', cursor: submitting ? 'default' : 'pointer',
                background: 'linear-gradient(90deg,#0088ff,#3aa6ff)', color: '#fff', fontWeight: 700, fontSize: 16,
                fontFamily: 'Inter', boxShadow: '0 8px 30px rgba(0,136,255,0.4)', opacity: submitting ? 0.7 : 1,
              }}>{submitting ? 'Sending…' : 'Claim My 15% Off →'}</button>
            </form>
            <button onClick={close} style={{ display: 'block', margin: '14px auto 0', background: 'none', border: 'none', color: '#5a5a66', fontSize: 12, cursor: 'pointer', fontFamily: 'Inter' }}>
              No thanks
            </button>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{ color: '#7dd3ff', display: 'flex', justifyContent: 'center', marginBottom: 14 }}><Ico d={ICONS.checkCircle} size={50} /></div>
            <h2 style={{ fontFamily: 'Space Grotesk', fontSize: 24, fontWeight: 800, color: '#fff', margin: '0 0 10px' }}>Your 15% off is locked in!</h2>
            <p style={{ fontFamily: 'Inter', fontSize: 14, color: '#9a9aa5', lineHeight: 1.5, margin: '0 0 24px' }}>
              We'll be in touch with your <span style={{ color: '#7dd3ff', fontWeight: 700 }}>15% off</span> code and future deals from 210 Tint.
            </p>
            <button onClick={close} style={{
              padding: '13px 36px', borderRadius: 8, border: 'none', cursor: 'pointer',
              background: 'linear-gradient(90deg,#0088ff,#3aa6ff)', color: '#fff', fontWeight: 700, fontSize: 15,
              fontFamily: 'Inter', boxShadow: '0 8px 30px rgba(0,136,255,0.4)',
            }}>Start Shopping</button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══ COUNTDOWN TIMER — ticks every second to a target date ═══ */
function CountdownTimer({ target }: { target: Date }) {
  const calc = () => Math.max(0, target.getTime() - Date.now());
  const [ms, setMs] = useState(calc());
  useEffect(() => {
    const t = setInterval(() => setMs(calc()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.floor(ms / 1000);
  const units = [
    { v: Math.floor(s / 86400), label: 'Days' },
    { v: Math.floor((s % 86400) / 3600), label: 'Hours' },
    { v: Math.floor((s % 3600) / 60), label: 'Minutes' },
    { v: s % 60, label: 'Seconds' },
  ];
  if (ms <= 0) {
    return (
      <div style={{ display: 'inline-block', padding: '14px 30px', color: '#c8c8d0', fontWeight: 500, fontSize: 14, letterSpacing: '3px', textTransform: 'uppercase', borderTop: '1px solid rgba(255,255,255,0.12)', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
        Entries Closed — Winner Being Drawn
      </div>
    );
  }
  return (
    <div style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 'clamp(14px,4vw,40px)', justifyContent: 'center' }}>
      {units.map((u, i) => (
        <div key={u.label} style={{ position: 'relative', textAlign: 'center', minWidth: 56 }}>
          <div style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(34px,6vw,58px)', fontWeight: 600, color: '#fff', lineHeight: 1, letterSpacing: '-1px', fontVariantNumeric: 'tabular-nums' }}>
            {String(u.v).padStart(2, '0')}
          </div>
          <div style={{ fontSize: 10, letterSpacing: '3px', textTransform: 'uppercase', color: '#6a6a76', marginTop: 12, fontWeight: 500 }}>{u.label}</div>
          {i < units.length - 1 && (
            <span style={{ position: 'absolute', top: 'clamp(2px,1vw,8px)', right: 'clamp(-9px,-2vw,-22px)', fontFamily: 'Space Grotesk', fontSize: 'clamp(28px,5vw,48px)', fontWeight: 300, color: 'rgba(255,255,255,0.18)', lineHeight: 1 }}>:</span>
          )}
        </div>
      ))}
    </div>
  );
}

/* ═══ BMW M8 GIVEAWAY PAGE — every number and date comes from src/giveaway.ts (Official Rules) ═══ */
function GiveawayPage({ go }: { go: (p: string) => void }) {
  useReveal();
  const G = GIVEAWAY;
  const now = Date.now();
  const opensSoon = ENTRY_START.getTime() > now;
  const closed = ENTRY_END.getTime() <= now;
  const promo = activePromo();
  const [heroImgOk, setHeroImgOk] = useState(true);
  const link: React.CSSProperties = { background: 'none', border: 'none', color: '#7dd3ff', cursor: 'pointer', fontSize: 'inherit', padding: 0, textDecoration: 'underline', textUnderlineOffset: 3, fontFamily: 'Inter' };
  // Premium section header (quieter and more editorial than the site's default SH)
  const PremHead = ({ label, title, sub }: { label: string; title: string; sub?: string }) => (
    <div className="rv" style={{ textAlign: 'center', marginBottom: 46 }}>
      <div style={{ width: 34, height: 1, background: 'rgba(255,255,255,0.2)', margin: '0 auto 18px' }} />
      <div style={{ fontSize: 11, letterSpacing: '4px', textTransform: 'uppercase', color: '#7dd3ff', fontWeight: 600, marginBottom: 16 }}>{label}</div>
      <h2 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(26px,3.6vw,42px)', fontWeight: 700, letterSpacing: '-1px', lineHeight: 1.12, color: '#fff' }}>{title}</h2>
      {sub && <p style={{ color: '#8e8ea0', fontSize: 15.5, maxWidth: 560, margin: '16px auto 0', lineHeight: 1.75 }}>{sub}</p>}
    </div>
  );
  const ways = [
    { n: String(G.perDollar), l: 'Entries per $1', t: 'Shop Merch', d: <>Every merch purchase on 210tint.com. Tax and shipping don&rsquo;t count.</> },
    { n: `${fmtNum(G.tiers[0].entries / 1000)}K–${fmtNum(G.tiers[G.tiers.length - 1].entries / 1000)}K`, l: 'Entries per service', t: 'Book a Service', feat: true,
      d: <>{G.tiers.map(t => <span key={t.min} style={{ display: 'block' }}>{t.label} = <span style={{ color: '#fff', fontWeight: 600 }}>{fmtNum(t.entries)}</span></span>)}</> },
    { n: String(G.mailEntries), l: 'Free entries', t: 'Mail a Postcard', d: <>No purchase necessary. Every eligible postcard counts.</> },
  ];
  const prize = [
    ['2022 BMW M8 Competition', 'Dravit Grey Metallic, Sakhir Orange and black Merino leather, 4.4L twin-turbo V8, 617 hp, 553 lb-ft, M xDrive AWD, about 35,000 miles.'],
    ['$20,000 cash', 'Paid by check or wire transfer.'],
    ['Trip for two to Maryland', 'Round-trip airfare for two and two nights in a hotel to pick up the car.'],
    ['Or take $75,000 cash', 'The winner can choose cash instead of the car, cash and trip.'],
  ];
  const dates = [
    ['Entries open', `${fmtShort(G.start)}, 12:00 AM EST`],
    ['Entries close', `${fmtShort(G.end)}, 11:59 PM EST`],
    ['Mail-in received by', fmtShort(G.mailReceiveBy)],
    ['Winner drawn', `On or about ${fmtShort(G.draw)}`],
  ];
  const card: React.CSSProperties = { maxWidth: 760, margin: '0 auto', padding: 'clamp(24px,4vw,36px)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, background: '#0a0a0d' };
  const eyebrow: React.CSSProperties = { fontSize: 10, letterSpacing: '3px', textTransform: 'uppercase', color: '#6a6a76', fontWeight: 600, marginBottom: 14 };

  return (
    <div style={{ paddingTop: 130 }}>
      <section style={{ padding: '0 28px 100px', maxWidth: 980, margin: '0 auto' }}>
        {/* HERO */}
        <div className="rv" style={{ textAlign: 'center', marginBottom: 40 }}>
          <div style={{ fontSize: 11, letterSpacing: '5px', textTransform: 'uppercase', color: '#7dd3ff', fontWeight: 600, marginBottom: 24 }}>{G.name}</div>
          <h1 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(42px,7.5vw,84px)', fontWeight: 700, lineHeight: 1.02, letterSpacing: '-2.5px', marginBottom: 22 }}>
            Win a <span className="grad-text">BMW&nbsp;M8</span>
          </h1>
          <p style={{ color: '#9a9aa5', fontSize: 'clamp(15px,1.6vw,18px)', lineHeight: 1.75, maxWidth: 580, margin: '0 auto 44px', fontWeight: 400 }}>
            A 2022 BMW M8 Competition plus $20,000 cash, or take $75,000 cash. Shop merch, book a service, or enter free by mail.
          </p>
        </div>

        {/* Prize photo (/bmwm8.png) with a text fallback */}
        <div className="rv" style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', margin: '0 auto', maxWidth: 900, aspectRatio: '16/9', background: 'linear-gradient(160deg,#12121a,#050507)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {heroImgOk ? (
            <>
              <img src="/bmwm8.png" alt="2022 BMW M8 Competition, the grand prize" onError={() => setHeroImgOk(false)}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(5,5,7,0.5) 0%, transparent 40%)', pointerEvents: 'none' }} />
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: 20 }}>
              <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 'clamp(38px,7vw,68px)', color: '#fff', letterSpacing: '2px', lineHeight: 1 }}>BMW M8</div>
              <div style={{ color: '#7a7a86', fontSize: 'clamp(11px,1.5vw,14px)', fontWeight: 500, letterSpacing: '4px', textTransform: 'uppercase', marginTop: 10 }}>Competition</div>
            </div>
          )}
        </div>

        {/* Spec / meta row */}
        <div className="rv d1" style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', rowGap: 16, margin: '26px 0 0' }}>
          {[['The Prize', '2022 BMW M8 Competition'], ['Plus', '$20,000 Cash'], ['Winner Drawn', `On or about ${fmtShort(G.draw)}`]].map((m, i) => (
            <div key={m[0]} style={{ textAlign: 'center', borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.1)' : 'none', paddingLeft: i > 0 ? 'clamp(18px,4vw,40px)' : 0, paddingRight: 'clamp(18px,4vw,40px)', paddingTop: 4, paddingBottom: 4 }}>
              <div style={{ fontSize: 10, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#6a6a76', marginBottom: 8, fontWeight: 500 }}>{m[0]}</div>
              <div style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(13px,1.6vw,16px)', fontWeight: 600, color: '#eaeaf0' }}>{m[1]}</div>
            </div>
          ))}
        </div>

        {/* Countdown to the end of the Entry Period (or to the start, if launch was announced early) */}
        <div className="rv d2" style={{ textAlign: 'center', margin: '56px 0 44px' }}>
          {closed ? (
            <div style={{ fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 600, color: '#eaeaf0' }}>Entries are closed. The winner is drawn on or about {fmtDate(G.draw)}.</div>
          ) : (<>
            <div style={{ fontSize: 10, letterSpacing: '4px', textTransform: 'uppercase', color: '#6a6a76', fontWeight: 500, marginBottom: 24 }}>{opensSoon ? 'Entries Open In' : 'Entries Close In'}</div>
            <CountdownTimer target={opensSoon ? ENTRY_START : ENTRY_END} />
          </>)}
        </div>

        {promo && <div className="rv" style={{ maxWidth: 760, margin: '0 auto 40px' }}><PromoBanner promo={promo} go={go} /></div>}

        {/* Hero CTAs */}
        <div className="rv d3" style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
          {SHOP_ON && <button onClick={() => go('shop')} style={{ padding: '15px 40px', background: '#0088ff', color: '#fff', border: 'none', borderRadius: 4, fontWeight: 600, fontSize: 15, letterSpacing: '0.3px', cursor: 'pointer', fontFamily: 'Inter', boxShadow: '0 6px 26px rgba(0,136,255,0.25)' }}>Shop Merch</button>}
          <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{ padding: '15px 40px', background: SHOP_ON ? 'transparent' : '#0088ff', color: '#fff', border: SHOP_ON ? '1px solid rgba(255,255,255,0.16)' : 'none', borderRadius: 4, fontWeight: 600, fontSize: 15, letterSpacing: '0.3px', textDecoration: 'none', boxShadow: SHOP_ON ? 'none' : '0 6px 26px rgba(0,136,255,0.25)' }}>Book a Service</a>
          <a href="#free-entry" style={{ padding: '15px 36px', background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 4, fontWeight: 500, fontSize: 15, textDecoration: 'none' }}>Enter Free by Mail</a>
        </div>

        {/* THREE WAYS TO ENTER */}
        <div style={{ marginTop: 110 }}>
          <PremHead label="How It Works" title="Three Ways to Enter" sub="Shop official merch, book a service, or mail in a free postcard. No purchase necessary." />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 1, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, overflow: 'hidden' }}>
            {ways.map((c, i) => (
              <div key={c.t} className={`rv d${i + 1}`} style={{ position: 'relative', padding: '40px 28px 36px', background: c.feat ? '#0d0d13' : '#0a0a0d', textAlign: 'center' }}>
                {c.feat && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg,transparent,#0088ff,transparent)' }} />}
                <div style={{ fontSize: 11, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#c8c8d0', fontWeight: 700, marginBottom: 18 }}>{c.t}</div>
                <div style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(34px,4vw,46px)', fontWeight: 600, color: c.feat ? '#7dd3ff' : '#fff', lineHeight: 1, letterSpacing: '-1px' }}>{c.n}</div>
                <div style={{ fontSize: 11, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#8e8ea0', marginTop: 14, fontWeight: 600 }}>{c.l}</div>
                <p style={{ color: '#7a7a86', fontSize: 13.5, lineHeight: 1.7, marginTop: 14, maxWidth: 240, marginLeft: 'auto', marginRight: 'auto', marginBottom: 0 }}>{c.d}</p>
              </div>
            ))}
          </div>
          <p className="rv" style={{ color: '#6a6a76', fontSize: 12.5, lineHeight: 1.7, textAlign: 'center', maxWidth: 640, margin: '18px auto 0' }}>
            Service entries are based on the total paid after discounts, before tax and fees, for all services on one vehicle on one invoice. Totals between tiers don&rsquo;t earn partial entries.
          </p>
          {/* Worked example */}
          <div className="rv" style={{ marginTop: 32, padding: '26px 24px', borderTop: '1px solid rgba(255,255,255,0.08)', borderBottom: '1px solid rgba(255,255,255,0.08)', textAlign: 'center' }}>
            <span style={{ color: '#7a7a86', fontSize: 13, letterSpacing: '2px', textTransform: 'uppercase' }}>For example</span>
            <div style={{ marginTop: 12, color: '#c8c8d0', fontSize: 16, lineHeight: 1.8 }}>
              A $650 ceramic tint ({fmtNum(serviceEntries(650))}) + a $70 hoodie ({fmtNum(merchEntries(70))})&nbsp;&nbsp;=&nbsp;&nbsp;
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, color: '#7dd3ff', fontSize: 22, letterSpacing: '-0.5px', whiteSpace: 'nowrap' }}>
                <Counter end={serviceEntries(650) + merchEntries(70)} suffix=" entries" />
              </span>
            </div>
          </div>
        </div>

        {/* THE PRIZE */}
        <div style={{ marginTop: 110 }}>
          <PremHead label="The Prize" title="The Car, the Cash, the Trip" sub="One winner. Total retail value up to $102,000." />
          <div className="rv d1" style={{ ...card, padding: 0, overflow: 'hidden' }}>
            {prize.map((p, i) => (
              <div key={p[0]} style={{ display: 'flex', gap: 18, padding: '20px clamp(20px,4vw,32px)', borderTop: i ? '1px solid rgba(255,255,255,0.06)' : 'none', background: i === prize.length - 1 ? '#0d0d13' : 'transparent' }}>
                <span style={{ color: '#7dd3ff', flexShrink: 0, marginTop: 2 }}><Ico d={i === prize.length - 1 ? ICONS.star : ICONS.checkCircle} size={22} /></span>
                <div>
                  <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 16.5, color: '#fff', marginBottom: 4 }}>{p[0]}</div>
                  <div style={{ color: '#8e8ea0', fontSize: 14, lineHeight: 1.65 }}>{p[1]}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* HOW ENTRIES ARE TRACKED */}
        <div style={{ marginTop: 110 }}>
          <PremHead label="Verified & Fair" title="How Entries Are Tracked" sub={`Entries come from your 210tint.com order or your service invoice. The winner is drawn at random by ${G.administrator}, the independent administrator.`} />
          <p className="rv d1" style={{ maxWidth: 560, margin: '0 auto', textAlign: 'center', color: '#8e8ea0', fontSize: 14.5, lineHeight: 1.8 }}>
            Entries from an order that&rsquo;s refunded, canceled or charged back are void. Promotional multipliers are applied automatically during their promotion period. Full details are in the <button onClick={() => go('official-rules')} style={link}>Official Rules</button>.
          </p>
        </div>

        {/* FREE ENTRY (AMOE) — mail-in postcard */}
        <div id="free-entry" style={{ marginTop: 110, scrollMarginTop: 120 }}>
          <PremHead label="No Purchase Necessary" title="Free Entry by Mail" sub={`Mail a postcard and get ${G.mailEntries} entries. No purchase is necessary to enter or win.`} />
          <div className="rv d1" style={{ maxWidth: 560, margin: '0 auto', padding: 'clamp(28px,4vw,40px)', borderRadius: 6, background: '#0a0a0d', border: '1px solid rgba(255,255,255,0.1)' }}>
            <p style={{ color: '#c8c8d0', fontSize: 15, lineHeight: 1.85, margin: 0 }}>
              Hand-write the following on a postcard, add postage, and mail it in:
            </p>
            <ul style={{ color: '#8e8ea0', fontSize: 14.5, lineHeight: 1.9, margin: '16px 0 0', paddingLeft: 20 }}>
              <li>First and last name</li>
              <li>Mailing address</li>
              <li>Date of birth</li>
              <li>Email address</li>
              <li>Phone number</li>
              <li>&ldquo;{G.name}&rdquo;</li>
            </ul>
            <div style={{ margin: '24px 0', padding: '20px 22px', borderRadius: 4, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ fontSize: 10, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#6a6a76', marginBottom: 10, fontWeight: 600 }}>Mail To</div>
              <div style={{ fontFamily: 'Space Grotesk', fontSize: 16, fontWeight: 600, color: '#fff', lineHeight: 1.6 }}>
                {G.sponsor}<br />
                {mailAddressText()}
              </div>
            </div>
            <p style={{ color: '#7a7a86', fontSize: 12.5, lineHeight: 1.7, margin: 0 }}>
              Each postcard earns {G.mailEntries} entries. It must be written by you, with no third-party services. Mail each postcard separately; bulk mailings aren&rsquo;t accepted. Postmark by {fmtDate(G.end)}; we must receive it by {fmtDate(G.mailReceiveBy)}.
            </p>
          </div>
        </div>

        {/* IMPORTANT DATES */}
        <div style={{ marginTop: 72 }}>
          <div className="rv" style={card}>
            <div style={eyebrow}>Important Dates</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 18 }}>
              {dates.map(d => (
                <div key={d[0]}>
                  <div style={{ color: '#8e8ea0', fontSize: 12, marginBottom: 6 }}>{d[0]}</div>
                  <div style={{ fontFamily: 'Space Grotesk', color: '#fff', fontWeight: 600, fontSize: 15 }}>{d[1]}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ELIGIBILITY + RULES LINK */}
        <div style={{ marginTop: 20 }}>
          <div className="rv" style={card}>
            <div style={eyebrow}>Eligibility</div>
            <p style={{ color: '#c8c8d0', fontSize: 14.5, lineHeight: 1.8, margin: 0 }}>
              Open to legal residents of the United States and Washington, D.C. who are 18 or older. Not open to residents of {G.excludedStates.slice(0, -1).join(', ')} or {G.excludedStates[G.excludedStates.length - 1]}, or U.S. territories. Void where prohibited. The winner needs a valid driver&rsquo;s license to receive the car.
            </p>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', marginTop: 24, paddingTop: 22, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <button onClick={() => go('official-rules')} style={{ padding: '12px 26px', background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 4, fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'Inter', whiteSpace: 'nowrap' }}>Read the Official Rules</button>
              <span style={{ color: '#6a6a76', fontSize: 12, lineHeight: 1.7, flex: 1, minWidth: 240 }}>No purchase necessary. A purchase will not increase your chances of winning. Sponsor: {G.sponsor}. Drawing by {G.administrator}. This promotion is not sponsored or endorsed by BMW.</span>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="rv" style={{ textAlign: 'center', marginTop: 100, paddingTop: 60, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(24px,3vw,34px)', fontWeight: 700, letterSpacing: '-1px', marginBottom: 10 }}>Start Earning Entries</h3>
          <p style={{ color: '#8e8ea0', fontSize: 15, maxWidth: 440, margin: '0 auto 28px', lineHeight: 1.7 }}>Grab some merch, book your next tint or detail, or send in a postcard.</p>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            {SHOP_ON && <button onClick={() => go('shop')} style={{ padding: '15px 44px', background: '#0088ff', color: '#fff', border: 'none', borderRadius: 4, fontWeight: 600, fontSize: 15, letterSpacing: '0.3px', cursor: 'pointer', fontFamily: 'Inter', boxShadow: '0 6px 26px rgba(0,136,255,0.25)' }}>Shop Merch</button>}
            <a href="https://calendly.com/210tints" target="_blank" rel="noreferrer" style={{ padding: '15px 44px', background: SHOP_ON ? 'transparent' : '#0088ff', color: '#fff', border: SHOP_ON ? '1px solid rgba(255,255,255,0.16)' : 'none', borderRadius: 4, fontWeight: 600, fontSize: 15, letterSpacing: '0.3px', textDecoration: 'none' }}>Book a Service</a>
            <a href="tel:2403387762" style={{ padding: '15px 40px', background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 4, fontWeight: 500, fontSize: 15, textDecoration: 'none' }}>(240) 338-7762</a>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ═══ GIVEAWAY — COMING SOON (soft-launch waitlist) ═══ */
function GiveawayComingSoon() {
  useReveal();
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbwq3_ioG3zC_Ff-KmDZFMzXDM1hBVNZqF8e1djMBLAhjAHTajpZ93YlNvtOslBD4OjF/exec';
  const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
  const validPhone = (p: string) => p.replace(/[^0-9]/g, '').length >= 10;
  const [heroImgOk, setHeroImgOk] = useState(true);
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [phone, setPhone] = useState('');
  const [err, setErr] = useState(''); const [sent, setSent] = useState(false); const [sending, setSending] = useState(false);
  const inputStyle: React.CSSProperties = { width: '100%', padding: '15px 16px', borderRadius: 4, fontSize: 15, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', outline: 'none', fontFamily: 'Inter', boxSizing: 'border-box' };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (!validEmail(email)) { setErr('Please enter a valid email.'); return; }
    if (phone && !validPhone(phone)) { setErr('Please enter a valid phone number.'); return; }
    setSending(true);
    const lead = { name: name.trim(), email: email.trim(), phone: phone.trim(), source: 'BMW M8 giveaway waitlist', ts: new Date().toISOString() };
    try { const prev = JSON.parse(localStorage.getItem('210-giveaway-waitlist') || '[]'); prev.push(lead); localStorage.setItem('210-giveaway-waitlist', JSON.stringify(prev)); } catch { /* ignore */ }
    try { await fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(lead) }); } catch { /* opaque */ }
    setSending(false); setSent(true);
  };
  return (
    <div style={{ paddingTop: 130 }}>
      <section style={{ padding: '0 28px 120px', maxWidth: 820, margin: '0 auto', textAlign: 'center' }}>
        <div className="rv" style={{ fontSize: 11, letterSpacing: '5px', textTransform: 'uppercase', color: '#7dd3ff', fontWeight: 600, marginBottom: 24 }}>Coming Soon</div>
        <h1 className="rv d1" style={{ fontFamily: 'Space Grotesk', fontSize: 'clamp(40px,7.5vw,80px)', fontWeight: 700, lineHeight: 1.02, letterSpacing: '-2.5px', marginBottom: 22 }}>
          Win a <span className="grad-text">BMW&nbsp;M8</span>
        </h1>
        <p className="rv d1" style={{ color: '#9a9aa5', fontSize: 'clamp(15px,1.6vw,18px)', lineHeight: 1.75, maxWidth: 520, margin: '0 auto 40px' }}>
          Our biggest giveaway yet is dropping soon. Join the list to be the first to know the moment it goes live.
        </p>
        <div className="rv d2" style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', margin: '0 auto 44px', maxWidth: 760, aspectRatio: '16/9', background: 'linear-gradient(160deg,#12121a,#050507)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {heroImgOk ? (
            <>
              <img src="/bmwm8.png" alt="BMW M8 Competition — grand prize" onError={() => setHeroImgOk(false)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(5,5,7,0.5) 0%, transparent 40%)', pointerEvents: 'none' }} />
            </>
          ) : (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 'clamp(38px,7vw,68px)', color: '#fff', letterSpacing: '2px', lineHeight: 1 }}>BMW M8</div>
              <div style={{ color: '#7a7a86', fontSize: 'clamp(11px,1.5vw,14px)', fontWeight: 500, letterSpacing: '4px', textTransform: 'uppercase', marginTop: 10 }}>Competition</div>
            </div>
          )}
        </div>
        {!sent ? (
          <form onSubmit={submit} className="rv d3" style={{ maxWidth: 420, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input style={inputStyle} type="text" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            <input style={inputStyle} type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input style={inputStyle} type="tel" placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            {err && <p style={{ color: '#f87171', fontSize: 13, margin: 0 }}>{err}</p>}
            <button type="submit" disabled={sending} style={{ padding: '15px', borderRadius: 4, border: 'none', cursor: sending ? 'default' : 'pointer', background: '#0088ff', color: '#fff', fontWeight: 600, fontSize: 15, letterSpacing: '0.3px', opacity: sending ? 0.7 : 1 }}>{sending ? 'Joining…' : 'Notify Me at Launch'}</button>
            <p style={{ color: '#5a5a66', fontSize: 11.5, margin: '2px 0 0', lineHeight: 1.6 }}>No purchase necessary to enter or win once the giveaway launches. Full Official Rules will be posted at launch.</p>
          </form>
        ) : (
          <div className="rv" style={{ maxWidth: 420, margin: '0 auto', padding: '36px 24px', borderRadius: 6, background: '#0a0a0d', border: '1px solid rgba(255,255,255,0.1)' }}>
            <svg width="46" height="46" viewBox="0 0 46 46" fill="none" style={{ marginBottom: 16 }}><circle cx="23" cy="23" r="22" stroke="#7dd3ff" strokeWidth="1.5" /><path d="M14 23.5l6 6L32 17" stroke="#7dd3ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <h3 style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 22, marginBottom: 10, letterSpacing: '-0.5px' }}>You're on the list</h3>
            <p style={{ color: '#8e8ea0', fontSize: 14, lineHeight: 1.7, margin: 0 }}>We'll email you the moment the BMW M8 giveaway goes live.</p>
          </div>
        )}
      </section>
    </div>
  );
}

/* ═══ OFFICIAL RULES PAGE — the lawyer's text, word for word (src/giveaway.ts → officialRules()) ═══ */
function OfficialRulesPage() {
  useReveal();
  const r = officialRules();
  const para: React.CSSProperties = { color: '#8e8ea0', fontSize: 14, lineHeight: 1.85, margin: '0 0 12px' };
  const Block = ({ b }: { b: RuleBlock }) => typeof b === 'string'
    ? <p style={para}>{b}</p>
    : <ul style={{ ...para, paddingLeft: 22 }}>{b.list.map(x => <li key={x}>{x}</li>)}</ul>;
  return (
    <div style={{ paddingTop: 130 }}>
      <section style={{ padding: '0 28px 120px', maxWidth: 820, margin: '0 auto' }}>
        <SH tag={r.title} title="Official Rules" />
        {!GIVEAWAY.mailAddress && (
          <p className="rv" style={{ color: '#c99a3a', fontSize: 12.5, lineHeight: 1.7, marginBottom: 26, padding: '12px 16px', border: '1px solid rgba(201,154,58,0.25)', borderRadius: 4, background: 'rgba(201,154,58,0.05)' }}>
            Pre-launch preview: the PO box for mail-in entries hasn&rsquo;t been added yet (src/giveaway.ts &rarr; mailAddress).
          </p>
        )}
        <div className="rv" style={{ padding: '20px 22px', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6, background: '#0a0a0d', marginBottom: 26 }}>
          <div style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 13, letterSpacing: '2px', color: '#fff', marginBottom: 10 }}>{r.subtitle}</div>
          {r.notice.map(n => <p key={n} style={{ color: '#c8c8d0', fontSize: 12.5, lineHeight: 1.7, letterSpacing: '0.3px', margin: '0 0 6px', fontWeight: 600 }}>{n}</p>)}
        </div>
        <p className="rv" style={{ ...para, color: '#c8c8d0', fontSize: 15 }}>{r.intro}</p>
        <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {r.sections.map(sec => (
            <li key={sec.n} style={{ padding: '22px 0 10px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <h2 style={{ fontFamily: 'Space Grotesk', fontSize: 15, fontWeight: 700, letterSpacing: '1px', marginBottom: 10, color: '#fff' }}><span style={{ color: GH_BLUE2 }}>{sec.n}.</span> {sec.h.replace(/\//g, '/\u200b')}</h2>
                {sec.body.map((b, i) => <Block key={i} b={b} />)}
              </div>
            </li>
          ))}
        </ol>
        <div style={{ marginTop: 26 }}>
          {r.closing.map(c => <p key={c} style={{ ...para, fontSize: 13 }}>{c}</p>)}
        </div>
      </section>
    </div>
  );
}

/* ═══ PRIVACY POLICY PAGE ═══ */
function PrivacyPolicyPage() {
  useReveal();
  const secs: { h: string; b: string }[] = [
    { h: 'Overview', b: 'This Privacy Policy explains how 210TINT LLC d/b/a 210 Tint ("210 Tint", "we", "us", "our") collect, use, share, and protect information when you visit 210tint.com, contact us, request a quote, book a service, or enter one of our promotions. It applies to our website and to the services we provide at our shop and through our mobile service. By using our website or services, you agree to the practices described here. If you do not agree, please do not use the website or submit information to us.' },
    { h: 'Information You Provide to Us', b: 'We collect the information you give us directly. This includes your name, email address, and phone number; your vehicle details (make, model, year, and glass or film specifications); the service you are interested in and your preferred date, time, and location; messages you send us through forms, chat, email, or text; and, for sweepstakes entrants, your date of birth so we can verify that you meet the minimum age requirement. We do not request a driver’s license from general entrants — a valid license is requested only from a confirmed prize winner during winner verification.' },
    { h: 'Information Collected Automatically', b: 'When you visit our website, certain information may be collected automatically through cookies and similar technologies, such as your device type, browser, approximate location derived from your IP address, the pages you view, and how you arrived at our site. This information helps us keep the site working, understand how it is used, and improve it. You can usually control cookies through your browser settings, though disabling them may affect how parts of the site function.' },
    { h: 'How We Use Your Information', b: 'We use your information to respond to inquiries and provide quotes; to schedule, perform, and follow up on services; to process payments and deposits; to operate and administer promotions, including verifying eligibility and contacting winners; to send appointment reminders and service-related messages; to send marketing or promotional messages when you have opted in; to maintain records and improve our business; and to comply with legal obligations and enforce our agreements.' },
    { h: 'Text Messages & Calls', b: 'If you provide your phone number, we may call or text you about your quote, appointment, or service. Message and data rates may apply, and message frequency varies. You can opt out of marketing texts at any time by replying STOP, or by contacting us using the details below; we may still send you non-marketing messages related to a service you have requested.' },
    { h: 'How We Share Information', b: 'We do not sell your personal information. We share information only as needed to run our business: with service providers who help us operate (such as scheduling, email, text messaging, analytics, and payment processors); with our independent sweepstakes administrator, solely to tally entries, run the drawing, and verify a winner; with professional advisors such as lawyers or accountants; in connection with a business transfer such as a sale or merger; and when required by law or to protect our rights, property, or safety or that of others.' },
    { h: 'Payment Information', b: 'Payments are handled by third-party payment processors. We do not store full payment card numbers on our systems. Any card or banking details you provide to a processor are handled under that processor’s own terms and privacy practices.' },
    { h: 'Data Retention', b: 'We keep your information only as long as needed for the purposes described in this policy — for example, to complete a service, honor a warranty, administer a promotion, keep business and tax records, and resolve disputes — after which we delete or anonymize it, unless a longer period is required by law.' },
    { h: 'Data Security', b: 'We take reasonable administrative, technical, and physical measures to protect the information we hold. However, no method of transmitting or storing data is completely secure, and we cannot guarantee absolute security. Please contact us promptly if you believe your information has been compromised.' },
    { h: 'Your Choices & Rights', b: 'You may ask us to access, correct, update, or delete the personal information we hold about you, and you may opt out of marketing communications at any time. Depending on where you live, you may have additional rights under applicable privacy laws. To exercise any of these choices, contact us using the details below; we may need to verify your identity before responding.' },
    { h: 'Third-Party Links', b: 'Our website may link to third-party sites or services, such as review platforms, social media, or mapping tools. We are not responsible for the privacy practices of those third parties, and we encourage you to read their privacy policies before providing them with information.' },
    { h: 'Children’s Privacy', b: 'Our website, services, and promotions are intended for adults and are not directed to children under 18. We do not knowingly collect personal information from anyone under 18. If you believe a minor has provided us with information, please contact us and we will take steps to delete it.' },
    { h: 'Changes to This Policy', b: 'We may update this Privacy Policy from time to time to reflect changes in our practices or for legal reasons. When we do, we will revise the date below and post the updated policy on this page. Your continued use of our website or services after an update means you accept the revised policy.' },
    { h: 'Contact Us', b: 'If you have questions or requests about this Privacy Policy or your information, contact us at 210tints@gmail.com · (240) 338-7762 · Columbia, MD 21044.' },
    { h: 'Effective Date', b: 'This Privacy Policy is effective as of the date it was last posted to this page.' },
  ];
  return (
    <div style={{ paddingTop: 130 }}>
      <section style={{ padding: '0 28px 120px', maxWidth: 820, margin: '0 auto' }}>
        <SH tag="Legal" title="Privacy Policy" sub="How we handle the information you share with 210 Tint." />
        {secs.map((s, i) => (
          <div key={s.h} className={`rv d${(i % 3) + 1}`} style={{ padding: '22px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 17, fontWeight: 700, marginBottom: 10, color: '#fff' }}>{s.h}</h3>
            <p style={{ color: '#8e8ea0', fontSize: 14.5, lineHeight: 1.85, margin: 0 }}>{s.b}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

/* ═══ TERMS OF SERVICE PAGE ═══ */
function TermsOfServicePage() {
  useReveal();
  const secs: { h: string; b: string }[] = [
    { h: 'Acceptance of These Terms', b: 'These Terms of Service ("Terms") form a binding agreement between you and 210TINT LLC d/b/a 210 Tint ("210 Tint", "we", "us", "our") and govern your use of 210tint.com and the window tinting, detailing, and related services we provide. By using this website, requesting a quote, booking an appointment, or receiving services from us, you confirm that you have read, understood, and agree to these Terms and to our Privacy Policy (available at 210tint.com/privacy). If you do not agree, please do not use the website or our services.' },
    { h: 'Eligibility', b: 'You must be at least 18 years old and able to enter into a binding contract to request services or make a booking. By using our services, you represent that you meet these requirements and that all information you provide is accurate and complete.' },
    { h: 'Services & Bookings', b: 'We provide automotive window tinting, detailing, and related services at our shop and as a mobile service within our service area. Online booking requests and quotes are offers to do business and are not confirmed until we acknowledge and schedule them. We reserve the right to decline, limit, reschedule, or cancel a booking — for example, due to weather, vehicle condition, location access, parts or film availability, or scheduling conflicts — and will make reasonable efforts to notify you in advance.' },
    { h: 'Quotes & Pricing', b: 'Prices shown on our website are estimates based on typical vehicles and standard conditions and may change after we inspect your vehicle, confirm its specifications, or you add options or services. The price we quote and confirm at the time of service is the price that applies. All prices are in U.S. dollars and, unless clearly stated otherwise, do not include applicable taxes or fees. Promotional pricing applies only while the promotion is active and subject to its conditions.' },
    { h: 'Payment', b: 'Payment is due in full at the time of service unless we agree otherwise in writing. We accept the payment methods we make available at the time of service. If a required deposit, balance, or fee is not paid when due, we may delay, suspend, or cancel the service and may withhold release of the vehicle until amounts owed are paid, to the extent permitted by law.' },
    { h: 'Deposits, Cancellations & Rescheduling', b: 'Please give us as much notice as possible if you need to cancel or reschedule. We may require a minimum notice period and may charge a cancellation, rescheduling, or no-show fee, which we will disclose when you book. Where a deposit is required to hold an appointment, it may be non-refundable if you cancel late or do not show, as disclosed at the time of booking. If we cancel an appointment, any deposit you paid for that appointment will be refunded or applied to a rescheduled appointment, at your choice.' },
    { h: 'Mobile Service Requirements', b: 'For mobile appointments, you are responsible for providing a safe, legal, and reasonably accessible location with adequate space to work around the vehicle and, where needed, access to electrical power, water, or shelter. Certain work may require a controlled environment and may not be suitable for all locations or weather. If we determine that a location is unsafe or unsuitable, we may reschedule, relocate, or cancel the appointment, and a travel or trip fee may apply if disclosed in advance.' },
    { h: 'Your Responsibilities', b: 'You represent that you are the owner of the vehicle or are authorized by the owner to request service on it. Please remove valuables, personal belongings, and electronic devices before your appointment; we are not responsible for items left in or on the vehicle. You must disclose any pre-existing damage, defects, aftermarket or previously replaced glass, prior film, or mechanical issues before service. We are not responsible for pre-existing conditions or for damage that results from undisclosed defects, prior work, or the condition of the vehicle.' },
    { h: 'Window Tint Laws & Vehicle Appearance', b: 'Window tint darkness and reflectivity are regulated by law, and legal limits vary by state and by window. You are responsible for choosing a film and shade that comply with the laws that apply to you and for any citations, inspections, or removal required as a result of your choices. On request, we will perform installations at a legal shade; if you request a shade outside legal limits, you accept full responsibility for that choice. Minor variations in appearance, color, and the natural curing process of film (including temporary haze or small imperfections that resolve during curing) are normal and are not defects.' },
    { h: 'Warranty', b: 'Covered installations carry the warranty described on our Warranty page, which is incorporated into these Terms by reference. That warranty is subject to its stated terms, exclusions, and care requirements, and does not cover damage caused by misuse, accidents, abuse, improper cleaning, defrosters or stickers applied to film, aftermarket alterations, or work performed by others. The warranty is the sole warranty we provide, and no employee or agent is authorized to vary it except in writing.' },
    { h: 'Promotions', b: 'Discounts, sales, giveaways, and other promotions are subject to their own terms and may be modified, suspended, or ended at any time without notice. Promotions cannot be combined unless we say so, have no cash value, and apply only to qualifying services. Where a promotion has separate official rules (such as a sweepstakes), those official rules control for that promotion to the extent they conflict with these Terms.' },
    { h: 'Communications & Consent', b: 'By providing your contact information, you consent to receive communications from us about your quote, appointment, and services by phone, text, and email. You may opt out of marketing communications at any time as described in our Privacy Policy; we may still send you messages necessary to complete a service you have requested.' },
    { h: 'Acceptable Use of the Website', b: 'You agree to use our website only for lawful purposes and not to interfere with its operation, attempt to gain unauthorized access, submit false information, or use the site to transmit harmful or unlawful content. We may suspend or restrict access to the website at our discretion.' },
    { h: 'Intellectual Property', b: 'All content on this website — including text, images, photographs, graphics, logos, trademarks, and designs — is owned by 210 Tint or its licensors and is protected by applicable laws. You may not copy, reproduce, distribute, modify, or create derivative works from our content without our prior written permission. All rights not expressly granted are reserved.' },
    { h: 'Third-Party Links & Services', b: 'Our website may link to or rely on third-party websites and services, such as scheduling tools, messaging platforms, payment processors, and review or mapping services. We do not control and are not responsible for the content, availability, or practices of those third parties, and your use of them is governed by their own terms and policies.' },
    { h: 'Disclaimers', b: 'Except as expressly stated in our warranty, our website and services are provided "as is" and "as available" to the fullest extent permitted by law, without warranties of any kind, whether express or implied, including implied warranties of merchantability or fitness for a particular purpose. We do not warrant that the website will be uninterrupted, secure, or error-free. Nothing in these Terms excludes or limits any rights you have that cannot be waived under applicable law.' },
    { h: 'Limitation of Liability', b: 'To the fullest extent permitted by law, 210 Tint and its owners, employees, and agents will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost profits, data, or goodwill, arising out of or relating to your use of the website or our services. Our total liability for any claim relating to a service is limited to the amount you paid us for that service. Some jurisdictions do not allow certain limitations, so some of these limitations may not apply to you.' },
    { h: 'Indemnification', b: 'You agree to indemnify and hold harmless 210 Tint and its owners, employees, and agents from any claims, losses, liabilities, and expenses (including reasonable legal fees) arising out of your breach of these Terms, your violation of any law or the rights of a third party, or your misrepresentation of vehicle ownership, authorization, or condition.' },
    { h: 'Governing Law & Disputes', b: 'These Terms are governed by the laws of the State of Maryland, without regard to its conflict-of-laws principles. You agree that any dispute arising out of or relating to these Terms or our services will be handled exclusively in the state or federal courts located in Maryland, and you consent to the jurisdiction of those courts. Before starting any formal action, we encourage you to contact us so we can try to resolve the matter informally.' },
    { h: 'Severability & Waiver', b: 'If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions will remain in full effect, and the invalid provision will be enforced to the maximum extent permitted by law. Our failure to enforce any provision is not a waiver of our right to enforce it later.' },
    { h: 'Assignment & Entire Agreement', b: 'You may not assign or transfer your rights or obligations under these Terms without our written consent; we may assign ours in connection with a business transfer. These Terms, together with our Privacy Policy, Warranty, and any promotion-specific rules, make up the entire agreement between you and 210 Tint regarding your use of the website and services, and supersede any prior understandings on that subject.' },
    { h: 'Changes to These Terms', b: 'We may update these Terms from time to time. Changes take effect when posted on this page, and we will revise the date below when we do. Your continued use of the website or our services after a change means you accept the updated Terms. If you do not agree to a change, please stop using the website and services.' },
    { h: 'Contact Us', b: 'Questions about these Terms can be directed to 210tints@gmail.com · (240) 338-7762 · Columbia, MD 21044.' },
    { h: 'Effective Date', b: 'These Terms are effective as of the date they were last posted to this page.' },
  ];
  return (
    <div style={{ paddingTop: 130 }}>
      <section style={{ padding: '0 28px 120px', maxWidth: 820, margin: '0 auto' }}>
        <SH tag="Legal" title="Terms of Service" sub="The terms that apply when you use our website and services." />
        {secs.map((s, i) => (
          <div key={s.h} className={`rv d${(i % 3) + 1}`} style={{ padding: '22px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <h3 style={{ fontFamily: 'Space Grotesk', fontSize: 17, fontWeight: 700, marginBottom: 10, color: '#fff' }}>{s.h}</h3>
            <p style={{ color: '#8e8ea0', fontSize: 14.5, lineHeight: 1.85, margin: 0 }}>{s.b}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

/* ═══ SHOP (Shopify) — /shop grid, /shop/<handle> product page, cart drawer ═══ */
let shopCache: ProductCard[] | null = null;
let shopPromise: Promise<ProductCard[]> | null = null;
const loadShopProducts = () => (shopPromise ??= fetchProducts().then(p => (shopCache = p)).catch(e => { shopPromise = null; throw e; }));

/** Store products, fetched once per visit and shared by the homepage, shop and product pages. */
function useShopProducts() {
  const [state, setState] = useState<{ items: ProductCard[] | null; error: boolean }>({ items: shopCache, error: false });
  useEffect(() => {
    if (!SHOP_ON || shopCache) return;
    let alive = true;
    loadShopProducts().then(items => { if (alive) setState({ items, error: false }); }).catch(() => { if (alive) setState({ items: null, error: true }); });
    return () => { alive = false; };
  }, []);
  return state;
}

const shopStyles = `
  @keyframes shopPulse{0%,100%{opacity:.45}50%{opacity:.8}}
  .shop-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
  .shop-tile{transition:border-color .3s,transform .3s}
  .shop-tile:hover{border-color:rgba(30,144,255,0.55)!important;transform:translateY(-4px)}
  .shop-tile:hover img{transform:scale(1.04)}
  .pdp{display:grid;grid-template-columns:1.1fr 1fr;gap:clamp(28px,4vw,64px);align-items:start}
  .pdp-desc p{margin:0 0 12px}.pdp-desc ul{padding-left:20px;margin:0 0 12px}.pdp-desc a{color:#4cc3ff}
  @media(max-width:1000px){.shop-grid{grid-template-columns:repeat(3,1fr)}}
  @media(max-width:860px){.pdp{grid-template-columns:1fr}}
  @media(max-width:720px){.shop-grid{grid-template-columns:repeat(2,1fr);gap:12px}}
`;

/** Giveaway entries for a merch price: 20 per $1 before tax & shipping (Official Rules, Entry Method 1).
    Shown only while the giveaway is on. */
const entriesFor = (dollars: number | string, qty = 1) => {
  const n = merchEntries(dollars) * qty;
  return GIVEAWAY_ON && n > 0 ? fmtNum(n) : '';
};
const entriesOf = (p: ProductCard) => entriesFor(p.priceRange.minVariantPrice.amount);
const NOT_ELIGIBLE = 'Residents of AK, FL, HI, NY and U.S. territories are not eligible.';

/** A Promotional Multiplier announcement (the rules require the multiplier and its start and end). */
function PromoBanner({ promo, go, style }: { promo: Promo; go: (p: string) => void; style?: React.CSSProperties }) {
  return (
    <div role="note" style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', padding: '16px 20px', borderRadius: 6, border: `1.5px solid ${GH_BLUE}`, background: 'linear-gradient(90deg,rgba(30,144,255,0.16),rgba(30,144,255,0.04))', boxShadow: '0 0 30px rgba(30,144,255,0.18)', ...style }}>
      <div style={{ ...ghDisplay, fontSize: 'clamp(26px,3vw,34px)', lineHeight: 1, color: GH_BLUE2 }}>{promo.mult}X</div>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ ...ghDisplay, fontWeight: 800, fontSize: 14.5, color: '#fff', marginBottom: 4 }}>{promo.mult}X entries on {promo.appliesTo}</div>
        <div style={{ color: '#a5a5b0', fontSize: 12.5, lineHeight: 1.6 }}>
          {fmtStamp(promo.start)} to {fmtStamp(promo.end)}.{promo.terms ? ' ' + promo.terms : ''}{' '}
          <button onClick={() => go('official-rules')} style={{ background: 'none', border: 'none', padding: 0, color: '#c8c8d0', textDecoration: 'underline', cursor: 'pointer', fontSize: 12.5 }}>Official rules</button>
        </div>
      </div>
    </div>
  );
}

function ShopUnavailable() {
  return (
    <div style={{ textAlign: 'center', padding: '60px 20px', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, background: '#0c0c12' }}>
      <div style={{ ...ghDisplay, fontSize: 20, color: '#fff', marginBottom: 10 }}>Shop is temporarily unavailable</div>
      <p style={{ color: '#8e8ea0', fontSize: 15, margin: 0 }}>Please try again in a minute, or text us at <a href="tel:2403387762" style={{ color: GH_BLUE2 }}>(240) 338-7762</a>.</p>
    </div>
  );
}

function ProductTile({ p, go }: { p: ProductCard; go: (p: string) => void }) {
  const price = p.priceRange.minVariantPrice;
  const was = p.compareAtPriceRange?.minVariantPrice;
  const onSale = !!was && Number(was.amount) > Number(price.amount);
  const entries = entriesOf(p);
  return (
    <button className="shop-tile" onClick={() => go('product:' + p.handle)} style={{ textAlign: 'left', padding: 0, cursor: 'pointer', background: '#0c0c12', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, overflow: 'hidden', display: 'flex', flexDirection: 'column', color: 'inherit', fontFamily: 'Inter' }}>
      <div style={{ position: 'relative', width: '100%', aspectRatio: '1/1', overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%,#1b1b24,#07070a 75%)' }}>
        {p.featuredImage
          ? <img src={sized(p.featuredImage.url, 720)} alt={p.featuredImage.altText || p.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform .6s ease' }} />
          : <img src="/210tintlogo.webp" alt="" style={{ position: 'absolute', inset: '20%', width: '60%', opacity: 0.9 }} />}
        {!p.availableForSale && <span style={{ position: 'absolute', top: 12, left: 12, padding: '4px 10px', background: 'rgba(5,5,7,0.85)', border: '1px solid rgba(255,255,255,0.25)', borderRadius: 2, fontSize: 10, fontWeight: 800, letterSpacing: '1.5px', color: '#fff' }}>SOLD OUT</span>}
        {entries && <span style={{ position: 'absolute', top: 12, right: 12, padding: '5px 9px', background: 'rgba(5,5,7,0.85)', border: `1.5px solid ${GH_BLUE}`, borderRadius: 4, fontSize: 10, fontWeight: 800, letterSpacing: '1px', color: GH_BLUE2 }}>{entries} ENTRIES</span>}
      </div>
      <div style={{ padding: '14px 16px 18px' }}>
        <div style={{ ...ghDisplay, fontWeight: 800, fontSize: 14.5, color: '#fff', marginBottom: 6, lineHeight: 1.25 }}>{p.title}</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
          <span style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>{formatMoney(price)}</span>
          {onSale && <span style={{ fontSize: 13, color: '#ef4444', textDecoration: 'line-through' }}>{formatMoney(was)}</span>}
        </div>
      </div>
    </button>
  );
}

function ShopPage({ go }: { go: (p: string) => void }) {
  const { items, error } = useShopProducts();
  return (
    <div style={{ paddingTop: 130 }}>
      <style>{shopStyles}</style>
      <section style={{ padding: '0 28px 110px', maxWidth: 1320, margin: '0 auto' }}>
        <div style={{ marginBottom: 40 }}>
          <div style={{ fontSize: 11.5, letterSpacing: '4px', color: GH_BLUE2, fontWeight: 700, marginBottom: 12 }}>OFFICIAL 210 TINT MERCH</div>
          <h1 style={{ margin: 0, lineHeight: 1 }}>
            <span style={{ ...ghDisplay, fontSize: 'clamp(38px,6vw,72px)', color: '#fff' }}>Shop the </span>
            <span style={{ ...ghScript, fontSize: 'clamp(42px,6.6vw,80px)' }}>Drop</span>
          </h1>
          <p style={{ color: '#a5a5b0', fontSize: 16, lineHeight: 1.7, maxWidth: 560, margin: '16px 0 0' }}>
            Tees, hoodies and more, built for the DMV car scene.
            {GIVEAWAY_ON && ` Every $1 earns ${GIVEAWAY.perDollar} entries to win the BMW M8 (before tax & shipping).`}
          </p>
          {GIVEAWAY_ON && <p style={{ color: '#6a6a76', fontSize: 12, margin: '8px 0 0' }}>No purchase necessary. {NOT_ELIGIBLE} <button onClick={() => go('official-rules')} style={{ background: 'none', border: 'none', padding: 0, color: '#9a9aa5', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 }}>See official rules.</button></p>}
        </div>
        {GIVEAWAY_ON && (() => { const promo = activePromo(); return promo && <PromoBanner promo={promo} go={go} style={{ marginBottom: 28 }} />; })()}
        {error ? <ShopUnavailable /> : (
          <div className="shop-grid">
            {items === null
              ? Array.from({ length: 8 }, (_, i) => <div key={i} style={{ aspectRatio: '1/1.3', borderRadius: 6, background: '#121219', animation: 'shopPulse 1.4s ease-in-out infinite' }} />)
              : items.map(p => <ProductTile key={p.id} p={p} go={go} />)}
          </div>
        )}
        {items && items.length === 0 && <p style={{ color: '#8e8ea0', textAlign: 'center', padding: '40px 0' }}>The next drop is on its way. Check back soon.</p>}
      </section>
    </div>
  );
}

function ProductPage({ handle, go }: { handle: string; go: (p: string) => void }) {
  const [product, setProduct] = useState<Product | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const { busy, error } = useCart();
  const { items } = useShopProducts();

  useEffect(() => {
    let alive = true;
    fetchProduct(handle).then(p => {
      if (!alive) return;
      setProduct(p);
      const first = p?.variants.nodes.find(v => v.availableForSale) || p?.variants.nodes[0];
      if (first) setPicked(Object.fromEntries(first.selectedOptions.map(o => [o.name, o.value])));
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [handle]);

  const variants = product?.variants.nodes || [];
  const variant = variants.find(v => v.selectedOptions.every(o => picked[o.name] === o.value));
  const images = product?.images.nodes || [];
  const hasChoices = !(variants.length === 1 && variants[0].title === 'Default Title');
  const canPick = (name: string, value: string) =>
    variants.some(v => v.availableForSale && v.selectedOptions.every(o => (o.name === name ? value : picked[o.name]) === o.value));

  // Show the photo that belongs to the chosen color/variant.
  useEffect(() => {
    const url = variant?.image?.url.split('?')[0];
    const i = url ? images.findIndex(img => img.url.split('?')[0] === url) : -1;
    if (i >= 0) setImgIdx(i);
  }, [variant?.id]);

  // Product-specific Google title/description + Product structured data.
  useEffect(() => {
    if (!product) return;
    document.title = `${product.title} | 210 Tint Shop`;
    const desc = (product.description || `Official 210 Tint merch: ${product.title}.`).slice(0, 155);
    document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.text = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Product', name: product.title, description: desc,
      image: images.map(i => i.url), brand: { '@type': 'Brand', name: '210 Tint' },
      offers: { '@type': 'Offer', url: `https://210tint.com/shop/${product.handle}`, priceCurrency: product.priceRange.minVariantPrice.currencyCode, price: product.priceRange.minVariantPrice.amount, availability: product.availableForSale ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    });
    document.head.appendChild(ld);
    return () => { ld.remove(); };
  }, [product]);

  const shell = (children: React.ReactNode) => (
    <div style={{ paddingTop: 130 }}><style>{shopStyles}</style>
      <section style={{ padding: '0 28px 110px', maxWidth: 1320, margin: '0 auto' }}>
        <button onClick={() => go('shop')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#8e8ea0', fontSize: 13, letterSpacing: '1px', marginBottom: 24, fontFamily: 'Inter' }}>← SHOP</button>
        {children}
      </section>
    </div>
  );
  if (failed) return shell(<ShopUnavailable />);
  if (product === undefined) return shell(
    <div className="pdp"><div style={{ aspectRatio: '1/1', borderRadius: 8, background: '#121219', animation: 'shopPulse 1.4s ease-in-out infinite' }} />
      <div>{[60, 30, 90, 50].map((w, i) => <div key={i} style={{ height: 22, width: w + '%', borderRadius: 4, background: '#121219', marginBottom: 18, animation: 'shopPulse 1.4s ease-in-out infinite' }} />)}</div></div>);
  if (product === null) return shell(
    <div style={{ textAlign: 'center', padding: '60px 0' }}>
      <div style={{ ...ghDisplay, fontSize: 24, color: '#fff', marginBottom: 12 }}>We couldn't find that product</div>
      <button onClick={() => go('shop')} style={{ background: GH_BLUE, color: '#fff', border: 'none', borderRadius: 3, padding: '13px 26px', cursor: 'pointer', fontWeight: 700 }}>Back to the shop</button>
    </div>);

  const price = variant?.price || product.priceRange.minVariantPrice;
  const was = variant?.compareAtPrice;
  const onSale = !!was && Number(was.amount) > Number(price.amount);
  const entries = entriesFor(price.amount, qty);
  const soldOut = !product.availableForSale || (!!variant && !variant.availableForSale);
  const label = busy ? 'Adding…' : soldOut ? 'Sold Out' : !variant ? 'Unavailable' : 'Add to Cart';
  const related = (items || []).filter(p => p.handle !== product.handle).slice(0, 4);
  const main = images[imgIdx] || product.featuredImage;

  return shell(<>
    <div className="pdp">
      <div>
        <div style={{ aspectRatio: '1/1', borderRadius: 8, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%,#1b1b24,#07070a 75%)', border: '1px solid rgba(255,255,255,0.06)' }}>
          {main ? <img src={sized(main.url, 1200)} alt={main.altText || product.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
        </div>
        {images.length > 1 && (
          <div style={{ display: 'flex', gap: 10, marginTop: 12, overflowX: 'auto', paddingBottom: 4 }}>
            {images.map((img, i) => (
              <button key={img.url} onClick={() => setImgIdx(i)} aria-label={`Photo ${i + 1}`} style={{ flex: '0 0 76px', height: 76, padding: 0, borderRadius: 4, overflow: 'hidden', cursor: 'pointer', background: '#121219', border: i === imgIdx ? `2px solid ${GH_BLUE}` : '1px solid rgba(255,255,255,0.1)' }}>
                <img src={sized(img.url, 200)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <div style={{ fontSize: 11.5, letterSpacing: '4px', color: GH_BLUE2, fontWeight: 700, marginBottom: 12 }}>OFFICIAL 210 TINT MERCH</div>
        <h1 style={{ ...ghDisplay, fontSize: 'clamp(28px,3.6vw,42px)', color: '#fff', margin: '0 0 14px', lineHeight: 1.05 }}>{product.title}</h1>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 18 }}>
          <span style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>{formatMoney(price)}</span>
          {onSale && <span style={{ fontSize: 16, color: '#ef4444', textDecoration: 'line-through' }}>{formatMoney(was)}</span>}
        </div>
        {entries && <div style={{ marginBottom: 22 }}>
          <div style={{ display: 'inline-block', padding: '6px 12px', border: `1.5px solid ${GH_BLUE}`, borderRadius: 4, fontSize: 12, fontWeight: 800, letterSpacing: '1px', color: GH_BLUE2 }}>EARNS {entries} GIVEAWAY ENTRIES</div>
          <div style={{ color: '#6a6a76', fontSize: 11.5, lineHeight: 1.6, marginTop: 8 }}>{GIVEAWAY.perDollar} entries per $1 before tax &amp; shipping. No purchase necessary. {NOT_ELIGIBLE}</div>
        </div>}
        {hasChoices && product.options.map(opt => (
          <div key={opt.name} style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, letterSpacing: '2px', fontWeight: 700, color: '#9a9aa5', marginBottom: 10, textTransform: 'uppercase' }}>{opt.name}: <span style={{ color: '#fff' }}>{picked[opt.name]}</span></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {opt.optionValues.map(({ name: val }) => {
                const on = picked[opt.name] === val, ok = canPick(opt.name, val);
                return (
                  <button key={val} onClick={() => setPicked({ ...picked, [opt.name]: val })} aria-pressed={on}
                    style={{ minWidth: 48, padding: '10px 14px', borderRadius: 3, cursor: 'pointer', fontSize: 14, fontWeight: 600, fontFamily: 'Inter', color: ok ? '#fff' : '#5a5a66', textDecoration: ok ? 'none' : 'line-through', background: on ? 'rgba(30,144,255,0.18)' : '#101018', border: on ? `1.5px solid ${GH_BLUE}` : '1px solid rgba(255,255,255,0.12)' }}>{val}</button>
                );
              })}
            </div>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 3 }}>
            <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Decrease quantity" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '0 12px', height: '100%' }}><Ico d={ICONS.minus} size={16} /></button>
            <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}>{qty}</span>
            <button onClick={() => setQty(Math.min(10, qty + 1))} aria-label="Increase quantity" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '0 12px', height: '100%' }}><Ico d={ICONS.plus} size={16} /></button>
          </div>
          <button disabled={busy || soldOut || !variant} onClick={() => variant && cartActions.add(variant.id, qty)}
            style={{ flex: 1, padding: '16px 20px', background: soldOut || !variant ? '#1a1a22' : GH_BLUE, color: '#fff', border: 'none', borderRadius: 3, cursor: busy || soldOut || !variant ? 'default' : 'pointer', ...ghDisplay, fontWeight: 800, fontSize: 14, letterSpacing: '1.5px', boxShadow: soldOut || !variant ? 'none' : '0 8px 30px rgba(30,144,255,0.4)' }}>{label}</button>
        </div>
        {error && <p role="alert" style={{ color: '#f87171', fontSize: 13.5, marginTop: 12 }}>{error}</p>}
        <div style={{ marginTop: 22, display: 'grid', gap: 10, color: '#9a9aa5', fontSize: 13.5 }}>
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Ico d={ICONS.lock} size={17} /> Secure checkout by Shopify</span>
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Ico d={ICONS.van} size={17} /> Shipping and taxes calculated at checkout</span>
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Ico d={ICONS.chat} size={17} /> Questions? Text <a href="tel:2403387762" style={{ color: GH_BLUE2 }}>(240) 338-7762</a></span>
        </div>
        {product.descriptionHtml && <div className="pdp-desc" style={{ marginTop: 28, paddingTop: 24, borderTop: '1px solid rgba(255,255,255,0.08)', color: '#b9b9c4', fontSize: 15, lineHeight: 1.75 }} dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />}
      </div>
    </div>
    {related.length > 0 && (
      <div style={{ marginTop: 80 }}>
        <h2 style={{ ...ghDisplay, fontSize: 'clamp(22px,2.8vw,32px)', color: '#fff', margin: '0 0 22px' }}>More from the Drop</h2>
        <div className="shop-grid">{related.map(p => <ProductTile key={p.id} p={p} go={go} />)}</div>
      </div>
    )}
  </>);
}

function CartDrawer({ go }: { go: (p: string) => void }) {
  const { cart, open, busy, error } = useCart();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cartActions.close(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);
  const lines = cart?.lines.nodes || [];
  const visit = (p: string) => { cartActions.close(); go(p); };
  const stepBtn: React.CSSProperties = { background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '6px 8px', display: 'flex' };
  return (
    <div aria-hidden={!open} style={{ position: 'fixed', inset: 0, zIndex: 100000, pointerEvents: open ? 'auto' : 'none' }}>
      <div onClick={() => cartActions.close()} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', opacity: open ? 1 : 0, transition: 'opacity .3s' }} />
      <aside role="dialog" aria-modal="true" aria-label="Your cart" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(420px, 100vw)', background: '#0b0b10', borderLeft: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', transform: open ? 'translateX(0)' : 'translateX(100%)', transition: 'transform .35s cubic-bezier(.16,1,.3,1)', fontFamily: 'Inter' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 22px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <span style={{ ...ghDisplay, fontSize: 18, color: '#fff' }}>Your Cart{cart?.totalQuantity ? ` (${cart.totalQuantity})` : ''}</span>
          <button onClick={() => cartActions.close()} aria-label="Close cart" style={{ ...stepBtn, color: '#9a9aa5' }}><Ico d={ICONS.close} size={20} /></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 22px', opacity: busy ? 0.6 : 1, transition: 'opacity .2s' }}>
          {lines.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '70px 0' }}>
              <div style={{ color: '#5a5a66', display: 'flex', justifyContent: 'center', marginBottom: 14 }}><Ico d={ICONS.bag} size={42} /></div>
              <p style={{ color: '#9a9aa5', margin: '0 0 20px' }}>Your cart is empty.</p>
              <button onClick={() => visit('shop')} style={{ background: GH_BLUE, color: '#fff', border: 'none', borderRadius: 3, padding: '13px 24px', cursor: 'pointer', ...ghDisplay, fontWeight: 800, fontSize: 13, letterSpacing: '1.5px' }}>Shop the Drop</button>
            </div>
          ) : lines.map(l => {
            const m = l.merchandise, img = m.image || m.product.featuredImage;
            return (
              <div key={l.id} style={{ display: 'flex', gap: 14, padding: '16px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <button onClick={() => visit('product:' + m.product.handle)} style={{ flex: '0 0 72px', height: 72, padding: 0, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 4, overflow: 'hidden', background: '#121219', cursor: 'pointer' }}>
                  {img && <img src={sized(img.url, 200)} alt={img.altText || m.product.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <button onClick={() => visit('product:' + m.product.handle)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#fff', fontWeight: 600, fontSize: 14.5, textAlign: 'left', fontFamily: 'Inter' }}>{m.product.title}</button>
                    <span style={{ color: '#fff', fontWeight: 600, fontSize: 14.5, whiteSpace: 'nowrap' }}>{formatMoney(l.cost.totalAmount)}</span>
                  </div>
                  {m.title !== 'Default Title' && <div style={{ color: '#8e8ea0', fontSize: 13, marginTop: 3 }}>{m.title}</div>}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 3 }}>
                      <button disabled={busy} onClick={() => cartActions.update(l.id, l.quantity - 1)} aria-label="Decrease quantity" style={stepBtn}><Ico d={ICONS.minus} size={14} /></button>
                      <span style={{ minWidth: 22, textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#fff' }}>{l.quantity}</span>
                      <button disabled={busy} onClick={() => cartActions.update(l.id, l.quantity + 1)} aria-label="Increase quantity" style={stepBtn}><Ico d={ICONS.plus} size={14} /></button>
                    </div>
                    <button disabled={busy} onClick={() => cartActions.update(l.id, 0)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#8e8ea0', fontSize: 12.5, textDecoration: 'underline' }}>Remove</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {lines.length > 0 && cart && (
          <div style={{ padding: '18px 22px 22px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            {error && <p role="alert" style={{ color: '#f87171', fontSize: 13, margin: '0 0 10px' }}>{error}</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fff', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>
              <span>Subtotal</span><span>{formatMoney(cart.cost.subtotalAmount)}</span>
            </div>
            <p style={{ color: '#8e8ea0', fontSize: 12.5, margin: '0 0 16px' }}>Shipping and taxes calculated at checkout.</p>
            {entriesFor(cart.cost.subtotalAmount.amount) && (
              <div style={{ margin: '-6px 0 16px', padding: '10px 12px', borderRadius: 4, background: 'rgba(30,144,255,0.08)', border: '1px solid rgba(30,144,255,0.35)' }}>
                <div style={{ color: GH_BLUE2, fontSize: 13, fontWeight: 800, letterSpacing: '0.5px' }}>This order earns {entriesFor(cart.cost.subtotalAmount.amount)} giveaway entries</div>
                <div style={{ color: '#7a7a86', fontSize: 11.5, lineHeight: 1.55, marginTop: 3 }}>{GIVEAWAY.perDollar} per $1 before tax &amp; shipping. Refunded or canceled orders lose their entries. No purchase necessary. {NOT_ELIGIBLE}</div>
              </div>
            )}
            <button disabled={busy} onClick={() => { window.location.href = cart.checkoutUrl; }} style={{ width: '100%', padding: '16px', background: GH_BLUE, color: '#fff', border: 'none', borderRadius: 3, cursor: busy ? 'default' : 'pointer', ...ghDisplay, fontWeight: 800, fontSize: 14, letterSpacing: '1.5px', boxShadow: '0 8px 30px rgba(30,144,255,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}><Ico d={ICONS.lock} size={16} /> Checkout</button>
            <button onClick={() => cartActions.close()} style={{ width: '100%', marginTop: 10, padding: '12px', background: 'none', border: 'none', color: '#9a9aa5', cursor: 'pointer', fontSize: 13.5 }}>Continue shopping</button>
          </div>
        )}
      </aside>
    </div>
  );
}

/* ═══ URL ROUTING — every page gets a real path (Cloudflare serves index.html for all paths) ═══ */
const PATHS: Record<string, string> = {
  home: '/', portfolio: '/portfolio', pricing: '/pricing', compare: '/compare', warranty: '/warranty',
  'tint-laws': '/tint-laws', 'ceramic-vs-carbon': '/ceramic-vs-carbon', 'md-summer-tint': '/md-summer-tint',
  'tint-simulator': '/tint-simulator', starlight: '/starlight', 'starlight-sale': '/starlight-sale',
  detailing: '/detailing', 'bmw-giveaway': '/giveaway', 'official-rules': '/rules',
  privacy: '/privacy', terms: '/terms', contact: '/contact', shop: '/shop',
};
/* Product pages are 'product:<handle>' and live at /shop/<handle>. */
const pathFor = (p: string): string =>
  PATHS[p] || (p.startsWith('product:') ? '/shop/' + encodeURIComponent(p.slice(8)) : '/');
const PATH_ALIASES: Record<string, string> = { '/official-rules': 'official-rules', '/privacy-policy': 'privacy', '/bmw-giveaway': 'bmw-giveaway', '/terms-of-service': 'terms' };
const pageFromPath = (path: string): string => {
  const clean = (path.replace(/\/+$/, '') || '/').toLowerCase();
  const product = clean.match(/^\/shop\/([^/]+)$/);
  if (product) return SHOP_ON ? 'product:' + decodeURIComponent(product[1]) : 'home';
  const hit = Object.keys(PATHS).find(k => PATHS[k] === clean) || PATH_ALIASES[clean] || 'home';
  if (hit === 'official-rules' && !GIVEAWAY_ON) return 'home';           // rules stay hidden until launch
  if (hit === 'bmw-giveaway' && !GIVEAWAY_ON && !GIVEAWAY_TEASER) return 'home';
  if (hit === 'shop' && !SHOP_ON) return 'home';                            // shop stays hidden until launch
  return hit;
};
/* Per-page Google title + description (Google renders JS, so each path gets its own listing). */
const PAGE_META: Record<string, [string, string]> = {
  home: ['210 Tint — Window Tinting & Detailing | Columbia, MD | Nano-Ceramic Film', '210 Tint — professional window tinting & detailing in Columbia, MD. UVIRON-certified nano-ceramic film, computer-cut precision, lifetime warranty. We come to you or visit our shop — book online today.'],
  portfolio: ['Window Tint Portfolio — Recent Installs | 210 Tint, Columbia MD', 'See recent window tint, ceramic tint and detailing work from 210 Tint — Lamborghini, BMW, Mercedes, Dodge and more across Columbia, MD and the DMV.'],
  pricing: ['Window Tint Prices | Columbia, MD | 210 Tint', 'Transparent window tint pricing for coupes, sedans, trucks and SUVs — carbon, nano carbon and nano-ceramic film. Mobile service across the DMV. Get an instant quote.'],
  compare: ['Carbon vs Nano Ceramic Window Tint — Compare Films | 210 Tint', 'Compare UVIRON Premium Carbon, Nano Carbon PUREMAX and Nano Ceramic KOOLMAX window tint: heat rejection, UV protection, clarity and warranty.'],
  warranty: ['Window Tint Warranty & Satisfaction Guarantee | 210 Tint', 'Lifetime warranty on nano-ceramic tint plus a 100% satisfaction guarantee. See what 210 Tint covers on every installation.'],
  'tint-laws': ['Maryland Window Tint Laws (Legal Tint Limits) | 210 Tint', 'Maryland window tint law explained: 35% front side limit, rear windows, windshield AS-1 line, medical exemptions and fines. Stay legal with 210 Tint.'],
  'ceramic-vs-carbon': ['Ceramic vs Carbon Window Tint — Which Is Better? | 210 Tint', 'Ceramic vs carbon window tint: heat rejection, clarity, signal interference, price and warranty compared by Columbia, MD tint specialists.'],
  'md-summer-tint': ['Best Window Tint for Maryland Summers | 210 Tint', 'Beat Maryland summer heat: the best window tint films for heat rejection, UV protection and a cooler cabin, from 210 Tint in Columbia, MD.'],
  'tint-simulator': ['Window Tint Simulator — Preview Tint Darkness | 210 Tint', 'Preview window tint darkness from 5% to 70% VLT and check Maryland legality before you book with 210 Tint.'],
  starlight: ['Starlight Headliner Install | Fiber-Optic Star Ceiling | 210 Tint', 'Custom fiber-optic starlight headliner installs in Columbia, MD — Rolls-Royce-style star ceilings for any car. Dimmable, shop-installed by 210 Tint.'],
  'starlight-sale': ['Starlight Headliner — Save 15% | 210 Tint', 'Save 15% on a fiber-optic starlight headliner install from 210 Tint in Columbia, MD. Starter packages, density add-ons and custom layouts.'],
  detailing: ['Premium Mobile Auto Detailing & Ceramic Coating | 210 Tint', 'Mobile auto detailing in Columbia, MD and the DMV — Maintenance, Protect and Restore packages, paint correction and ceramic coating. We come to you.'],
  'bmw-giveaway': ['210 Tint Car Giveaway — Win a BMW M8 | Coming Soon', 'The 210 Tint BMW M8 Competition giveaway is coming soon. Join the list to be first to know when it goes live.'],
  'official-rules': ['Official Rules — 210 Tint BMW M8 Giveaway', 'Official rules for the 210 Tint BMW M8 Competition sweepstakes, sponsored by 210TINT LLC. No purchase necessary.'],
  privacy: ['Privacy Policy | 210 Tint', 'How 210TINT LLC d/b/a 210 Tint collects, uses, shares and protects your information.'],
  terms: ['Terms of Service | 210 Tint', 'The terms that apply when you use 210tint.com and book window tinting, detailing or related services with 210TINT LLC d/b/a 210 Tint.'],
  shop: ['Shop 210 Tint Merch — Tees, Hoodies & More | 210 Tint', 'Official 210 Tint merch — tees, hoodies and more for the DMV car scene. Secure checkout, shipped to your door.'],
  contact: ['Contact 210 Tint — Book Window Tinting | Columbia, MD', 'Contact 210 Tint for window tinting, detailing or starlight headliners in Columbia, MD. Call (240) 338-7762 or send a message — we come to you.'],
};
const syncMeta = (p: string) => {
  const link = document.querySelector('link[rel="canonical"]');
  if (link) link.setAttribute('href', 'https://210tint.com' + pathFor(p));
  // Product pages start with the shop's meta; ProductPage swaps in the product's own once loaded.
  const [title, desc] = PAGE_META[p] || (p.startsWith('product:') ? PAGE_META.shop : PAGE_META.home);
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
};

export default function App() {
  const [page, setPage] = useState(() => pageFromPath(window.location.pathname));
  const [transitioning, setTransitioning] = useState(false);
  // Keep the address bar honest: normalize the initial URL, and follow back/forward.
  useEffect(() => {
    const want = pathFor(page);
    if (window.location.pathname !== want) window.history.replaceState(null, '', want + window.location.search);
    syncMeta(page);
    const onPop = () => { const p = pageFromPath(window.location.pathname); setPage(p); syncMeta(p); window.scrollTo(0, 0); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => { if (SHOP_ON) cartActions.load(); }, []);
  const go = (p: string) => {
    if (p === page) return;
    setTransitioning(true);
    setTimeout(() => {
      setPage(p);
      const path = pathFor(p);
      if (window.location.pathname !== path) window.history.pushState(null, '', path);
      syncMeta(p);
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      requestAnimationFrame(() => {
        window.scrollTo(0, 0);
        setTransitioning(false);
      });
    }, 300);
  };
  return (
    <div style={{ minHeight: '100vh' }}>
      <LeadCapturePopup />
      <ChatWidget />
      <style>{`
        @media(max-width:860px){
          .desk-nav{display:none!important}
          .mob-btn{display:block!important}
          .mob-cart{display:flex!important}
          .chat-toggle-btn{bottom:68px!important;width:50px!important;height:50px!important}
          .chat-window{bottom:130px!important;right:12px!important;left:12px!important;width:auto!important;max-height:70vh!important}
          .chat-intro-bubble{bottom:130px!important;right:12px!important;max-width:260px!important}
        }
        @media(max-width:640px){
          .hero-stats{grid-template-columns:repeat(2,1fr)!important;gap:20px!important}
          .faq-toggle{padding:18px 20px!important}
          .faq-answer{padding:0 20px 20px!important}
        }
        @media(max-width:1080px){ .addon-grid{grid-template-columns:repeat(3,1fr)!important} }
        @media(max-width:680px){ .addon-grid{grid-template-columns:repeat(2,1fr)!important} }
        @media(max-width:420px){ .addon-grid{grid-template-columns:1fr!important} }
      `}</style>
      <ScrollBar />
      <Nav page={page} go={go} />
      <main key={page} style={{ opacity: transitioning ? 0 : 1, transform: transitioning ? 'translateY(20px)' : 'translateY(0)', transition: 'opacity 0.4s ease, transform 0.4s cubic-bezier(.16,1,.3,1)' }}>
        {page==='home'&&<HomePage go={go}/>}
        {page==='portfolio'&&<PortfolioPage/>}
        {page==='pricing'&&<PricingPage/>}
        {page==='compare'&&<ComparePage/>}
        {page==='warranty'&&<WarrantyPage/>}
        {page==='tint-laws'&&<TintLawsPage go={go}/>}
        {page==='ceramic-vs-carbon'&&<CeramicVsCarbonPage/>}
        {page==='md-summer-tint'&&<MDSummerTintPage/>}
        {page==='tint-simulator'&&<TintSimulatorPage/>}
        {page==='starlight'&&<StarlightPage go={go}/>}
        {page==='starlight-sale'&&<StarlightSalePage go={go}/>}
        {page==='detailing'&&<DetailingPage go={go}/>}
        {GIVEAWAY_ON&&page==='bmw-giveaway'&&<GiveawayPage go={go}/>}
        {!GIVEAWAY_ON&&GIVEAWAY_TEASER&&page==='bmw-giveaway'&&<GiveawayComingSoon/>}
        {GIVEAWAY_ON&&page==='official-rules'&&<OfficialRulesPage/>}
        {page==='privacy'&&<PrivacyPolicyPage/>}
        {page==='terms'&&<TermsOfServicePage/>}
        {page==='contact'&&<ContactPage/>}
        {SHOP_ON&&page==='shop'&&<ShopPage go={go}/>}
        {SHOP_ON&&page.startsWith('product:')&&<ProductPage handle={page.slice(8)} go={go}/>}
      </main>
      {SHOP_ON && <CartDrawer go={go} />}
      <Footer go={go} />
      <BackToTop />
      <style>{`@media(min-width:861px){.mob-book-bar{display:none!important}}`}</style>
      <div className="mob-book-bar"><MobileBookBar /></div>
    </div>
  );
}
