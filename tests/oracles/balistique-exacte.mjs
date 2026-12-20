// A0-physique (0131-C §4f, 0132-G §3) — INDEPENDENT analytic reference of the room ball flight. It imports nothing from the
// game: every value is written here from physics and from the declared units (40 u = 1 m, g = 9.875 m/s²), so that a
// shared mistake in the game cannot hide in it. Exact instants (roots of the parabola), never a sub-step.
export const U=40,G_MS2=9.875,G=G_MS2*U,NET_X=480,NET_M=.925,SUBSTEP_S=1/120;
export const at=(s,t)=>({x:s.x+s.vx*t,y:s.y+s.vy*t,z:s.z+s.vz*t-G*t*t/2,vx:s.vx,vy:s.vy,vz:s.vz-G*t});
// First instant t ≥ 0 where the centre reaches z = 0 while descending: z0 + vz·t − G·t²/2 = 0.
export const groundTime=s=>(s.vz+Math.sqrt(s.vz*s.vz+2*G*s.z))/G;
// Instant where the centre crosses the net plane x = 480 (null if it never does going forward).
export const netTime=s=>{const t=(NET_X-s.x)/s.vx;return Number.isFinite(t)&&t>0?t:null;};
// Apex of the flight (highest centre) and the instant it is reached (t = 0 if already descending).
export const apex=s=>{const t=Math.max(0,s.vz/G);return {t,z:at(s,t).z};};
// Largest gap between a parabola and its chord over a step h: G·h²/8 (linear interpolation of the centre at the net).
export const chordGap=h=>G*h*h/8;
