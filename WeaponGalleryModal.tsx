import { useMemo, useState } from 'react';
import { Check, Coins, Lock, Search, Sparkles } from 'lucide-react';
import {
  RARITY_META,
  SPECIAL_LABELS,
  WEAPON_LIST,
  type WeaponDef,
  type WeaponId,
  type WeaponKind,
  type WeaponRarity,
} from '../game/weapons.ts';

interface WeaponGalleryPanelProps {
  coins: number;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  onSelectOrBuyWeapon: (weaponId: WeaponId) => void;
}

const KIND_TABS: { id: 'all' | Exclude<WeaponKind, 'hand'>; label: string }[] = [
  { id: 'all', label: 'All (66)' },
  { id: 'sword', label: 'Blades (12)' },
  { id: 'axe', label: 'Axes (11)' },
  { id: 'hammer', label: 'Hammers (10)' },
  { id: 'spear', label: 'Spears & Scythes (10)' },
  { id: 'pickaxe', label: 'Drills & Picks (12)' },
  { id: 'staff', label: 'Staffs & Blasters (10)' },
];

const RARITY_FILTERS: ('all' | WeaponRarity)[] = [
  'all',
  'common',
  'rare',
  'epic',
  'legendary',
  'mythic',
];

function WeaponGlyph({ weapon }: { weapon: WeaponDef }) {
  const c1 = weapon.badgeColor;
  const c2 = `#${weapon.secondaryColor.toString(16).padStart(6, '0')}`;
  if (weapon.kind === 'hand') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <rect x="12" y="14" width="24" height="22" rx="4" fill={c1} stroke={c2} strokeWidth="2.5" />
        <rect x="16" y="18" width="16" height="6" rx="2" fill={c2} />
      </svg>
    );
  }
  if (weapon.kind === 'sword') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <polygon points="39,9 34,20 20,34 14,28 28,14" fill={c1} />
        <line x1="36" y1="12" x2="18" y2="30" stroke="#ffffff" strokeWidth="2" strokeOpacity="0.65" />
        <rect x="11" y="25" width="14" height="4" rx="1.5" transform="rotate(45 18 27)" fill={c2} />
        <line x1="15" y1="33" x2="8" y2="40" stroke={c2} strokeWidth="4.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (weapon.kind === 'axe') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <line x1="10" y1="39" x2="35" y2="14" stroke={c2} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M23,11 C31,7 39,14 38,24 L27,21 Z" fill={c1} />
        <path d="M20,16 L25,22 L17,27 Z" fill={c2} />
      </svg>
    );
  }
  if (weapon.kind === 'hammer') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <line x1="10" y1="39" x2="31" y2="18" stroke={c2} strokeWidth="4.5" strokeLinecap="round" />
        <rect x="21" y="7" width="19" height="12" rx="2.5" transform="rotate(45 30 13)" fill={c1} />
        <line x1="25" y1="11" x2="34" y2="20" stroke="#ffffff" strokeWidth="2" strokeOpacity="0.55" />
      </svg>
    );
  }
  if (weapon.kind === 'spear') {
    const isScythe =
      weapon.id.includes('scythe') || weapon.id.includes('harvester') || weapon.id.includes('chrono');
    if (isScythe) {
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10">
          <line x1="11" y1="40" x2="34" y2="11" stroke={c2} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M34,11 C24,6 13,10 8,19 C17,15 24,15 31,18 Z" fill={c1} />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <line x1="8" y1="40" x2="32" y2="16" stroke={c2} strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="41,7 35,21 27,13" fill={c1} />
        <circle cx="30" cy="18" r="2.8" fill={c1} />
      </svg>
    );
  }
  if (weapon.kind === 'pickaxe') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <line x1="10" y1="39" x2="33" y2="16" stroke={c2} strokeWidth="4" strokeLinecap="round" />
        <path d="M16,10 C27,8 37,15 39,28 L33,27 C31,19 25,15 17,16 Z" fill={c1} />
      </svg>
    );
  }
  // staff / blaster
  return (
    <svg viewBox="0 0 48 48" className="w-10 h-10">
      <line x1="10" y1="39" x2="29" y2="20" stroke={c2} strokeWidth="4" strokeLinecap="round" />
      <circle cx="34" cy="14" r="7.5" fill={c1} fillOpacity="0.28" stroke={c1} strokeWidth="2" />
      <polygon points="34,8 39,14 34,20 29,14" fill={c1} />
    </svg>
  );
}

export function WeaponGalleryPanel({
  coins,
  activeWeapon,
  unlockedWeapons,
  onSelectOrBuyWeapon,
}: WeaponGalleryPanelProps) {
  const [kindFilter, setKindFilter] = useState<'all' | Exclude<WeaponKind, 'hand'>>('all');
  const [rarityFilter, setRarityFilter] = useState<'all' | WeaponRarity>('all');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [search, setSearch] = useState('');

  const ownedSet = useMemo(() => new Set(unlockedWeapons), [unlockedWeapons]);
  const unlockedCount = useMemo(
    () => WEAPON_LIST.filter((w) => ownedSet.has(w.id)).length,
    [ownedSet]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return WEAPON_LIST.filter((w) => {
      if (kindFilter !== 'all' && w.kind !== kindFilter) return false;
      if (rarityFilter !== 'all' && w.rarity !== rarityFilter) return false;
      if (ownedOnly && !ownedSet.has(w.id)) return false;
      if (
        q &&
        !w.name.toLowerCase().includes(q) &&
        !w.description.toLowerCase().includes(q) &&
        !SPECIAL_LABELS[w.special].label.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [kindFilter, rarityFilter, ownedOnly, ownedSet, search]);

  const progressPct = Math.round((unlockedCount / WEAPON_LIST.length) * 100);

  return (
    <div className="space-y-4">
      {/* Top Progress + Coin Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/75 border border-white/10">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              Armory Collection: <span className="text-amber-300 font-mono-num">{unlockedCount} / {WEAPON_LIST.length}</span>{' '}
              <span className="text-slate-400">(60 Gallery + 6 Classic)</span>
            </span>
            <span className="font-mono-num text-cyan-300 font-bold">{progressPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-purple-400 to-amber-400 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40 shrink-0">
          <Coins className="w-4 h-4 text-amber-400" />
          <span className="font-mono-num text-sm font-bold text-amber-300">
            {coins.toLocaleString()} Coins
          </span>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {KIND_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setKindFilter(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              kindFilter === t.id
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search + Rarity + Owned Filter */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search weapons or specials (beam, lightning, lifesteal, freeze...)"
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {RARITY_FILTERS.map((r) => {
            const active = rarityFilter === r;
            const meta = r === 'all' ? null : RARITY_META[r];
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRarityFilter(r)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border capitalize transition-colors ${
                  active
                    ? 'bg-white/15 border-white/50 text-white'
                    : 'bg-slate-900/60 border-white/10 text-slate-400 hover:text-white'
                }`}
                style={active && meta ? { borderColor: meta.color, color: meta.color, backgroundColor: meta.bg } : undefined}
              >
                {r}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setOwnedOnly((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors ${
              ownedOnly
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-slate-900/60 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            Owned Only
          </button>
        </div>
      </div>

      {/* Weapon Cards Grid */}
      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-400 border border-dashed border-white/10 rounded-xl">
          No weapons match your filters. Try clearing your search or rarity filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((w) => {
            const owned = ownedSet.has(w.id);
            const equipped = activeWeapon === w.id;
            const rarity = RARITY_META[w.rarity];
            const special = SPECIAL_LABELS[w.special];
            const canAfford = coins >= w.costCoins;
            const dmgPct = Math.min(100, Math.round((w.damage / 168) * 100));
            const minePct = Math.min(100, Math.round((w.mineSpeedMult / 14) * 100));
            const reachPct = Math.min(100, Math.round((w.reach / 21) * 100));

            return (
              <div
                key={w.id}
                className="rounded-xl p-3.5 bg-[#090e1a] border flex flex-col justify-between gap-3 transition-transform hover:-translate-y-0.5"
                style={{
                  borderColor: equipped ? '#fbbf24' : owned ? rarity.border : 'rgba(255,255,255,0.1)',
                  boxShadow: equipped ? '0 0 0 1px rgba(251,191,36,0.4)' : undefined,
                }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-13 h-13 rounded-lg border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: rarity.bg,
                        borderColor: rarity.border,
                      }}
                    >
                      <WeaponGlyph weapon={w} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: rarity.color }}
                        >
                          {rarity.label} · T{w.tier}
                        </span>
                        {w.special !== 'none' && (
                          <span
                            className="text-[10px] font-semibold flex items-center gap-0.5"
                            style={{ color: special.color }}
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            {special.label}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-sm font-bold text-white truncate">
                        {w.name}
                      </h3>
                      <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug mt-0.5">
                        {w.description}
                      </p>
                    </div>
                  </div>

                  {/* Stats Bars */}
                  <div className="grid grid-cols-3 gap-2 text-[10px] font-mono-num">
                    <div>
                      <div className="flex justify-between text-slate-400">
                        <span>DMG</span>
                        <span className="text-rose-300 font-bold">{w.damage}</span>
                      </div>
                      <div className="h-1.5 rounded bg-slate-800 mt-0.5 overflow-hidden">
                        <div className="h-full bg-rose-400" style={{ width: `${dmgPct}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-400">
                        <span>MINE</span>
                        <span className="text-cyan-300 font-bold">{w.mineSpeedMult}x</span>
                      </div>
                      <div className="h-1.5 rounded bg-slate-800 mt-0.5 overflow-hidden">
                        <div className="h-full bg-cyan-400" style={{ width: `${minePct}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-400">
                        <span>RNG</span>
                        <span className="text-amber-300 font-bold">{w.reach}m</span>
                      </div>
                      <div className="h-1.5 rounded bg-slate-800 mt-0.5 overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${reachPct}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  onClick={() => onSelectOrBuyWeapon(w.id)}
                  className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    equipped
                      ? 'bg-amber-500/25 border border-amber-400 text-amber-200'
                      : owned
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-slate-800/90 border border-white/10 text-slate-400 hover:border-amber-400/40'
                  }`}
                >
                  {equipped ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Equipped
                    </>
                  ) : owned ? (
                    'Equip Weapon'
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Unlock · {w.costCoins.toLocaleString()} Coins
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
