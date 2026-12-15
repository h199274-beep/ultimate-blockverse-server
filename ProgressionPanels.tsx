import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Coins,
  Cpu,
  Flame,
  Gem,
  Layers,
  Lock,
  Shield,
  Skull,
  Sparkles,
  Swords,
  TrendingUp,
  UserCheck,
  UserMinus,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { AvatarAppearance, PlayerProfile, SuitTier } from '../shared/types.ts';
import {
  getChallengeProgress,
  getCharacterSuitTier,
  getLevelReward,
  getPlayerRankTitle,
  getSuitUpgradeCost,
  MAX_ACTIVE_COMPANIONS,
  normalizeResources,
  PROGRESSION_CHALLENGES,
  RECRUITABLE_VILLAINS,
  SUIT_TIER_LIST,
  SUIT_TIERS,
  xpRequiredForLevel,
  type ChallengeDef,
  type VillainCompanionDef,
} from '../shared/progression.ts';
import { CHARACTERS, CHARACTER_MAP } from '../game/characters.ts';
import { HeroPreview3D } from './HeroPreview3D.tsx';

// Shared compact resource/wallet bar
function EconomyBar({ profile }: { profile: PlayerProfile }) {
  const res = normalizeResources(profile.resources);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
      <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-amber-300">
        <Coins className="h-3.5 w-3.5" />
        <span>{profile.coins.toLocaleString()} Coins</span>
      </div>
      <div
        className="flex items-center gap-1.5 rounded-lg border border-slate-500/40 bg-slate-800/80 px-2.5 py-1.5 text-slate-200"
        title="Earned by breaking blocks, defeating enemies, leveling up, and challenges"
      >
        <Layers className="h-3.5 w-3.5 text-sky-400" />
        <span>{res.alloy} Alloy</span>
      </div>
      <div
        className="flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1.5 text-purple-200"
        title="Earned from enemies, bosses, leveling up, and challenges"
      >
        <Cpu className="h-3.5 w-3.5 text-purple-400" />
        <span>{res.energyCore} Cores</span>
      </div>
      <div
        className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-rose-200"
        title="Earned from bosses, high-level rewards, cosmic ore, and challenges"
      >
        <Gem className="h-3.5 w-3.5 text-rose-400" />
        <span>{res.cosmicShard} Shards</span>
      </div>
    </div>
  );
}

// ── 1. PLAYER LEVEL & XP PANEL ──

interface LevelProgressPanelProps {
  profile: PlayerProfile;
  onClaimChallenge: (challengeId: string) => Promise<void>;
  onOpenWorkshop: () => void;
  onOpenVillainShop: () => void;
}

export function LevelProgressPanel({
  profile,
  onClaimChallenge,
  onOpenWorkshop,
  onOpenVillainShop,
}: LevelProgressPanelProps) {
  const [catFilter, setCatFilter] = useState<'all' | ChallengeDef['category']>('all');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const reqXp = xpRequiredForLevel(profile.level);
  const pct = Math.min(100, Math.max(0, Math.round((profile.xp / Math.max(1, reqXp)) * 100)));
  const rankTitle = getPlayerRankTitle(profile.level);
  const claimedSet = useMemo(() => new Set(profile.claimedChallenges || []), [profile.claimedChallenges]);

  const upcomingLevels = useMemo(() => {
    const arr = [];
    for (let i = 1; i <= 5; i++) {
      arr.push(getLevelReward(profile.level + i));
    }
    return arr;
  }, [profile.level]);

  const filteredChallenges = useMemo(
    () =>
      catFilter === 'all'
        ? PROGRESSION_CHALLENGES
        : PROGRESSION_CHALLENGES.filter((c) => c.category === catFilter),
    [catFilter]
  );

  const handleClaim = async (ch: ChallengeDef) => {
    setClaimingId(ch.id);
    setFeedback(null);
    try {
      await onClaimChallenge(ch.id);
      setFeedback({
        text: `Claimed "${ch.title}" (+${ch.rewardXp} XP, +${ch.rewardCoins} coins)!`,
        ok: true,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Could not claim reward.',
        ok: false,
      });
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <EconomyBar profile={profile} />
        <div className="flex gap-2">
          <button
            onClick={onOpenWorkshop}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Wrench className="h-3.5 w-3.5" /> Suit Workshop
          </button>
          <button
            onClick={onOpenVillainShop}
            className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
          >
            <Skull className="h-3.5 w-3.5" /> Villain Shop
          </button>
        </div>
      </div>

      {/* Hero Level Card */}
      <div className="rounded-xl border border-amber-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/35 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-16 w-16 flex-col items-center justify-center rounded-xl border-2 border-amber-400/80 bg-amber-500/20 text-amber-300 shadow-lg">
              <span className="text-[10px] font-extrabold uppercase tracking-wider">Level</span>
              <span className="text-2xl font-black leading-none">{profile.level}</span>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                {rankTitle}
              </div>
              <div className="text-lg font-extrabold text-white">{profile.username}</div>
              <div className="text-xs text-slate-400">
                Total XP Earned: {(profile.stats.totalXpEarned || profile.xp).toLocaleString()} ·
                Enemies Defeated: {profile.stats.enemiesDefeated || 0} · Distance:{' '}
                {Math.floor(profile.stats.distanceTraveled || 0)}m
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold text-slate-300">
              Next Level ({profile.level + 1})
            </div>
            <div className="text-sm font-black text-amber-300">
              {profile.xp.toLocaleString()} / {reqXp.toLocaleString()} XP ({pct}%)
            </div>
            <div className="text-[11px] text-slate-400">
              {Math.max(0, reqXp - profile.xp).toLocaleString()} XP remaining
            </div>
          </div>
        </div>

        <div className="mt-3.5 h-3.5 w-full overflow-hidden rounded-full border border-slate-700 bg-slate-950">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-300 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5">
            <span className="text-slate-400">Build / Mine:</span> +4–12 XP + Alloy
          </div>
          <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5">
            <span className="text-slate-400">Explore 18m:</span> +8 XP + Coins
          </div>
          <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5">
            <span className="text-slate-400">Defeat NPC:</span> +35–60 XP + Cores
          </div>
          <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5">
            <span className="text-slate-400">World Boss:</span> +250 XP + Shards
          </div>
        </div>
      </div>

      {/* Upcoming Level-Up Rewards */}
      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
          <TrendingUp className="h-4 w-4 text-amber-400" /> Upcoming Level-Up Rewards
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {upcomingLevels.map((rw) => (
            <div
              key={rw.level}
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 p-2.5 text-xs"
            >
              <div className="flex items-center justify-between font-black text-amber-300">
                <span>Lv.{rw.level}</span>
                {rw.title && <Award className="h-3.5 w-3.5 text-yellow-400" />}
              </div>
              {rw.title && (
                <div className="mt-0.5 truncate text-[10px] font-bold text-cyan-300">
                  {rw.title}
                </div>
              )}
              <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-300">
                <div className="text-amber-300">+{rw.coins} Coins</div>
                <div>+{rw.resources.alloy} Alloy</div>
                {rw.resources.energyCore > 0 && (
                  <div className="text-purple-300">+{rw.resources.energyCore} Core</div>
                )}
                {rw.resources.cosmicShard > 0 && (
                  <div className="text-rose-300">+{rw.resources.cosmicShard} Shard</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-bold ${
            feedback.ok
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* One-Time Progression Challenges */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
            <Sparkles className="h-4 w-4 text-emerald-400" /> Challenges (One-Time Rewards)
          </h3>
          <div className="flex flex-wrap gap-1">
            {(['all', 'building', 'combat', 'exploration', 'upgrades'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCatFilter(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold capitalize transition ${
                  catFilter === cat
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {filteredChallenges.map((ch) => {
            const prog = getChallengeProgress(profile, ch);
            const ratio = Math.min(100, Math.round((prog / ch.target) * 100));
            const done = prog >= ch.target;
            const claimed = claimedSet.has(ch.id);
            return (
              <div
                key={ch.id}
                className={`rounded-xl border p-3 ${
                  claimed
                    ? 'border-emerald-500/30 bg-emerald-950/20'
                    : done
                      ? 'border-amber-400/60 bg-amber-950/25'
                      : 'border-slate-700/80 bg-slate-900/90'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-white">{ch.title}</div>
                    <div className="text-xs text-slate-400">{ch.description}</div>
                  </div>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                    {ch.category}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-950">
                  <div
                    className={`h-full rounded-full ${
                      claimed ? 'bg-emerald-500' : done ? 'bg-amber-400' : 'bg-sky-500'
                    }`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-slate-300">
                    {Math.min(prog, ch.target)} / {ch.target}
                  </span>
                  <span className="text-amber-300">
                    +{ch.rewardXp} XP · +{ch.rewardCoins}c · +{ch.rewardResources.alloy} Alloy
                    {ch.rewardResources.energyCore > 0 ? ` · +${ch.rewardResources.energyCore} Core` : ''}
                    {ch.rewardResources.cosmicShard > 0 ? ` · +${ch.rewardResources.cosmicShard} Shard` : ''}
                  </span>
                  {claimed ? (
                    <span className="flex items-center gap-1 font-extrabold text-emerald-400">
                      <Check className="h-3.5 w-3.5" /> CLAIMED
                    </span>
                  ) : (
                    <button
                      disabled={!done || claimingId === ch.id}
                      onClick={() => handleClaim(ch)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                        done
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                      }`}
                    >
                      {claimingId === ch.id ? 'Claiming...' : done ? 'Claim' : 'In Progress'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Transaction History */}
      {profile.transactions && profile.transactions.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Recent Saved Transactions
          </h3>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
            {profile.transactions.slice(0, 15).map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between border-b border-slate-800/60 pb-1 last:border-b-0 last:pb-0"
              >
                <span className="truncate text-slate-300">{tx.label}</span>
                <span
                  className={`ml-2 shrink-0 font-extrabold ${
                    tx.coinsDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {tx.coinsDelta >= 0 ? `+${tx.coinsDelta}` : tx.coinsDelta}c
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── 2. SUPERHERO SUIT UPGRADE WORKSHOP PANEL ──

interface SuitWorkshopPanelProps {
  profile: PlayerProfile;
  avatarAppearance: AvatarAppearance;
  onUpgradeSuit: (characterId: string) => Promise<SuitTier>;
  onEquipCharacter: (characterId: string) => void;
  onOpenRoster: () => void;
}

export function SuitWorkshopPanel({
  profile,
  avatarAppearance,
  onUpgradeSuit,
  onEquipCharacter,
  onOpenRoster,
}: SuitWorkshopPanelProps) {
  const unlockedSet = useMemo(() => new Set(profile.unlockedCharacters), [profile.unlockedCharacters]);

  const sortedChars = useMemo(() => {
    const unlocked = CHARACTERS.filter((c) => unlockedSet.has(c.id));
    const locked = CHARACTERS.filter((c) => !unlockedSet.has(c.id));
    return [...unlocked, ...locked];
  }, [unlockedSet]);

  const defaultSelected =
    (profile.activeCharacterId && unlockedSet.has(profile.activeCharacterId)
      ? profile.activeCharacterId
      : sortedChars.find((c) => unlockedSet.has(c.id))?.id) || sortedChars[0]?.id || 'iron_man';

  const [selectedCharId, setSelectedCharId] = useState<string>(defaultSelected);
  const [previewTierOverride, setPreviewTierOverride] = useState<SuitTier | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [upgradePulse, setUpgradePulse] = useState(0);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [search, setSearch] = useState('');

  const visibleChars = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedChars;
    return sortedChars.filter(
      (c) => c.name.toLowerCase().includes(q) || c.faction.toLowerCase().includes(q)
    );
  }, [sortedChars, search]);

  const charDef = CHARACTER_MAP[selectedCharId] || CHARACTERS[0];
  const isUnlocked = unlockedSet.has(charDef.id);
  const currentTier: SuitTier = isUnlocked ? getCharacterSuitTier(profile, charDef.id) : 1;
  const shownTier: SuitTier = previewTierOverride ?? currentTier;
  const isMaxTier = currentTier >= 5;
  const nextTier = (isMaxTier ? 5 : currentTier + 1) as SuitTier;
  const curSpec = SUIT_TIERS[currentTier];
  const nextSpec = SUIT_TIERS[nextTier];
  const cost = getSuitUpgradeCost(nextTier, charDef.rarity);
  const res = normalizeResources(profile.resources);

  const hasCoins = profile.coins >= cost.coins;
  const hasAlloy = res.alloy >= cost.resources.alloy;
  const hasCore = res.energyCore >= cost.resources.energyCore;
  const hasShard = res.cosmicShard >= cost.resources.cosmicShard;
  const canAfford = isUnlocked && !isMaxTier && hasCoins && hasAlloy && hasCore && hasShard;

  const handleConfirmUpgrade = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const newTier = await onUpgradeSuit(charDef.id);
      setPreviewTierOverride(null);
      setUpgradePulse((n) => n + 1);
      setConfirmOpen(false);
      setStatusMsg({
        text: `${charDef.name}'s suit upgraded to Tier ${newTier} (${SUIT_TIERS[newTier].name})! Saved permanently.`,
        ok: true,
      });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Upgrade failed.',
        ok: false,
      });
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EconomyBar profile={profile} />
        <div className="text-xs font-bold text-slate-400">
          Unlocked Suits: <span className="text-cyan-300">{profile.unlockedCharacters.length}</span> /{' '}
          {CHARACTERS.length}
        </div>
      </div>

      {profile.unlockedCharacters.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
          <div>
            <div className="font-extrabold text-amber-300">No Superhero Suits Unlocked Yet</div>
            <div className="text-amber-200/80">
              Unlock your first superhero or villain in the Character Roster to upgrade their suit
              through all 5 tiers. Locked characters cannot be upgraded.
            </div>
          </div>
          <button
            onClick={onOpenRoster}
            className="rounded-lg bg-amber-400 px-3.5 py-2 font-extrabold text-slate-950 hover:bg-amber-300"
          >
            Open Roster
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Character Selector List */}
        <div className="space-y-2 lg:col-span-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search character suit..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {visibleChars.map((c) => {
              const owned = unlockedSet.has(c.id);
              const t = owned ? getCharacterSuitTier(profile, c.id) : 1;
              const tSpec = SUIT_TIERS[t];
              const active = c.id === charDef.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedCharId(c.id);
                    setPreviewTierOverride(null);
                    setStatusMsg(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-950/40'
                      : owned
                        ? 'border-slate-700/80 bg-slate-900/80 hover:border-slate-500'
                        : 'border-slate-800 bg-slate-950/60 opacity-65 hover:opacity-90'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-7 w-7 shrink-0 rounded-lg border border-white/20"
                      style={{
                        background: `linear-gradient(135deg, #${c.colors.primary.toString(16).padStart(6, '0')}, #${c.colors.accent.toString(16).padStart(6, '0')})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-white">{c.name}</div>
                      <div className="text-[10px] capitalize text-slate-400">
                        {c.rarity} · {c.faction}
                      </div>
                    </div>
                  </div>
                  {owned ? (
                    <span
                      className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-black"
                      style={{
                        backgroundColor: `${tSpec.color}22`,
                        color: tSpec.color,
                        border: `1px solid ${tSpec.color}66`,
                      }}
                    >
                      T{t} {tSpec.name}
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                      <Lock className="h-3 w-3" /> LOCKED
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live 3D Suit Preview + Upgrade Controls */}
        <div className="space-y-3 lg:col-span-8">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-700/80 bg-slate-900/90 p-3.5 sm:grid-cols-12">
            <div className="relative h-64 overflow-hidden rounded-xl border border-slate-700/70 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 sm:col-span-5">
              <HeroPreview3D
                suitId={profile.activeSuit}
                characterId={charDef.id}
                appearance={avatarAppearance}
                transformForm="hero"
                suitTier={shownTier}
                upgradePulse={upgradePulse}
              />
              <div
                className="pointer-events-none absolute left-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-black uppercase"
                style={{
                  backgroundColor: `${SUIT_TIERS[shownTier].color}28`,
                  color: SUIT_TIERS[shownTier].color,
                  border: `1px solid ${SUIT_TIERS[shownTier].color}88`,
                }}
              >
                {previewTierOverride && previewTierOverride !== currentTier
                  ? `PREVIEW · T${shownTier}`
                  : `ACTIVE · T${currentTier}`}
              </div>
              {!isUnlocked && (
                <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-lg bg-slate-950/90 py-1 text-[11px] font-extrabold text-rose-300">
                  <Lock className="h-3.5 w-3.5" /> Locked Character
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between space-y-3 sm:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-black text-white">{charDef.name}</h3>
                    <div className="text-xs text-slate-400">
                      {charDef.rarity.toUpperCase()} · {charDef.traits.canFly ? 'Flight Capable' : 'Ground Specialist'}
                    </div>
                  </div>
                  {isUnlocked && profile.activeCharacterId !== charDef.id && (
                    <button
                      onClick={() => onEquipCharacter(charDef.id)}
                      className="rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 py-1 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
                    >
                      Equip Suit
                    </button>
                  )}
                </div>

                {/* 5 Tier Clickable Preview Steps */}
                <div className="mt-3 grid grid-cols-5 gap-1">
                  {SUIT_TIER_LIST.map((sp) => {
                    const reached = isUnlocked && sp.tier <= currentTier;
                    const isShown = sp.tier === shownTier;
                    return (
                      <button
                        key={sp.tier}
                        onClick={() =>
                          setPreviewTierOverride(sp.tier === currentTier ? null : sp.tier)
                        }
                        className={`rounded-lg border px-1 py-1.5 text-center transition ${
                          isShown
                            ? 'ring-2 ring-white/70'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{
                          borderColor: reached ? sp.color : '#334155',
                          backgroundColor: reached ? `${sp.color}24` : '#0f172a',
                          color: reached ? sp.color : '#94a3b8',
                        }}
                      >
                        <div className="text-[10px] font-black">T{sp.tier}</div>
                        <div className="truncate text-[9px] font-bold">{sp.name}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1.5 text-[11px] text-slate-300">
                  <span className="font-bold" style={{ color: SUIT_TIERS[shownTier].color }}>
                    {SUIT_TIERS[shownTier].name} Visual:
                  </span>{' '}
                  {SUIT_TIERS[shownTier].visualSummary}
                </div>
              </div>

              {/* Stat Improvement Table */}
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  {
                    icon: Swords,
                    label: 'Power Strength',
                    cur: `${Math.round(curSpec.powerMult * 100)}%`,
                    nxt: `${Math.round(nextSpec.powerMult * 100)}%`,
                  },
                  {
                    icon: Shield,
                    label: 'Defense Bonus',
                    cur: `+${curSpec.defenseBonus}`,
                    nxt: `+${nextSpec.defenseBonus}`,
                  },
                  {
                    icon: Zap,
                    label: 'Max Energy',
                    cur: `${100 + curSpec.energyBonus}`,
                    nxt: `${100 + nextSpec.energyBonus}`,
                  },
                  {
                    icon: Flame,
                    label: 'Special Effect',
                    cur: `${Math.round(curSpec.specialMult * 100)}%`,
                    nxt: `${Math.round(nextSpec.specialMult * 100)}%`,
                  },
                  {
                    icon: Sparkles,
                    label: 'Cooldown Speed',
                    cur: `-${Math.round((1 - curSpec.cooldownMult) * 100)}%`,
                    nxt: `-${Math.round((1 - nextSpec.cooldownMult) * 100)}%`,
                  },
                  {
                    icon: Wind,
                    label: charDef.traits.canFly ? 'Flight Speed' : 'Move Speed',
                    cur: `${Math.round((charDef.traits.canFly ? curSpec.flightMult : curSpec.moveMult) * 100)}%`,
                    nxt: `${Math.round((charDef.traits.canFly ? nextSpec.flightMult : nextSpec.moveMult) * 100)}%`,
                  },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <div
                      key={row.label}
                      className="flex items-center justify-between rounded-lg bg-slate-950/80 px-2.5 py-1.5"
                    >
                      <span className="flex items-center gap-1 text-slate-400">
                        <Icon className="h-3 w-3 text-cyan-400" />
                        {row.label}
                      </span>
                      <span className="flex items-center gap-1 font-extrabold text-white">
                        {row.cur}
                        {!isMaxTier && isUnlocked && (
                          <>
                            <ArrowRight className="h-2.5 w-2.5 text-emerald-400" />
                            <span className="text-emerald-400">{row.nxt}</span>
                          </>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                statusMsg.ok
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {/* Upgrade Cost & Purchase Button */}
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/85 p-3.5">
            {!isUnlocked ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300">
                  <span className="font-extrabold text-rose-300">{charDef.name} is locked.</span>{' '}
                  Unlock this character in the Roster before upgrading their suit.
                </div>
                <button
                  onClick={onOpenRoster}
                  className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                >
                  Go to Roster
                </button>
              </div>
            ) : isMaxTier ? (
              <div className="flex items-center justify-center gap-2 py-1 text-sm font-black text-rose-400">
                <Sparkles className="h-4 w-4" /> ULTIMATE TIER (5/5) MAXED OUT!
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Upgrade Cost → Tier {nextTier} ({nextSpec.name})
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-extrabold">
                    <span className={hasCoins ? 'text-amber-300' : 'text-rose-400'}>
                      {cost.coins} Coins
                    </span>
                    {cost.resources.alloy > 0 && (
                      <span className={hasAlloy ? 'text-sky-300' : 'text-rose-400'}>
                        {cost.resources.alloy} Alloy ({res.alloy})
                      </span>
                    )}
                    {cost.resources.energyCore > 0 && (
                      <span className={hasCore ? 'text-purple-300' : 'text-rose-400'}>
                        {cost.resources.energyCore} Cores ({res.energyCore})
                      </span>
                    )}
                    {cost.resources.cosmicShard > 0 && (
                      <span className={hasShard ? 'text-rose-300' : 'text-rose-400'}>
                        {cost.resources.cosmicShard} Shards ({res.cosmicShard})
                      </span>
                    )}
                  </div>
                </div>
                <button
                  disabled={!canAfford || busy}
                  onClick={() => setConfirmOpen(true)}
                  className={`rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wide transition ${
                    canAfford
                      ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:from-cyan-300 hover:to-blue-400'
                      : 'cursor-not-allowed bg-slate-800 text-slate-500'
                  }`}
                >
                  Upgrade to {nextSpec.name}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Purchase Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-cyan-400/50 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-white">Confirm Suit Upgrade</h4>
              <button
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Upgrade <span className="font-bold text-white">{charDef.name}</span> from{' '}
              <span style={{ color: curSpec.color }} className="font-bold">
                Tier {currentTier} ({curSpec.name})
              </span>{' '}
              to{' '}
              <span style={{ color: nextSpec.color }} className="font-bold">
                Tier {nextTier} ({nextSpec.name})
              </span>
              ?
            </p>
            <div className="mt-3 space-y-1 rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Coins Spent:</span>
                <span className="font-extrabold text-amber-300">-{cost.coins} Coins</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Balance After:</span>
                <span className="font-extrabold text-white">
                  {(profile.coins - cost.coins).toLocaleString()} Coins
                </span>
              </div>
              {cost.resources.alloy > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Alloy:</span>
                  <span className="font-bold text-sky-300">-{cost.resources.alloy}</span>
                </div>
              )}
              {cost.resources.energyCore > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Energy Cores:</span>
                  <span className="font-bold text-purple-300">-{cost.resources.energyCore}</span>
                </div>
              )}
              {cost.resources.cosmicShard > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Cosmic Shards:</span>
                  <span className="font-bold text-rose-300">-{cost.resources.cosmicShard}</span>
                </div>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmUpgrade}
                disabled={busy}
                className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-cyan-300"
              >
                {busy ? 'Upgrading...' : 'Confirm Upgrade'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── 3. VILLAIN NPC RECRUITMENT SHOP PANEL ──

interface VillainShopPanelProps {
  profile: PlayerProfile;
  inWorld: boolean;
  onRecruitVillain: (villainId: string) => Promise<void>;
  onToggleCompanion: (villainId: string, action: 'summon' | 'dismiss') => Promise<void>;
}

export function VillainShopPanel({
  profile,
  inWorld,
  onRecruitVillain,
  onToggleCompanion,
}: VillainShopPanelProps) {
  const [confirmVillain, setConfirmVillain] = useState<VillainCompanionDef | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const recruitedSet = useMemo(
    () => new Set(profile.recruitedVillains || []),
    [profile.recruitedVillains]
  );
  const activeList = profile.activeCompanions || [];
  const activeSet = useMemo(() => new Set(activeList), [activeList]);

  const handleConfirmRecruit = async () => {
    if (!confirmVillain) return;
    setBusyId(confirmVillain.id);
    setStatusMsg(null);
    try {
      await onRecruitVillain(confirmVillain.id);
      setStatusMsg({
        text: `${confirmVillain.name} recruited as a friendly ally NPC! Saved permanently.`,
        ok: true,
      });
      setConfirmVillain(null);
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Recruitment failed.',
        ok: false,
      });
      setConfirmVillain(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (v: VillainCompanionDef, action: 'summon' | 'dismiss') => {
    setBusyId(v.id);
    setStatusMsg(null);
    try {
      await onToggleCompanion(v.id, action);
      setStatusMsg({
        text:
          action === 'summon'
            ? `${v.name} summoned!${inWorld ? ' Now following & defending you.' : ' Will join you in-world.'}`
            : `${v.name} dismissed back to your roster.`,
        ok: true,
      });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Action failed.',
        ok: false,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EconomyBar profile={profile} />
        <div className="flex items-center gap-2 text-xs font-extrabold">
          <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-emerald-300">
            Active Squad: {activeList.length} / {MAX_ACTIVE_COMPANIONS}
          </span>
          <span className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-300">
            Recruited: {recruitedSet.size} / {RECRUITABLE_VILLAINS.length}
          </span>
        </div>
      </div>

      {/* Active Companion Quick Bar */}
      {activeList.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-2.5 text-xs">
          <span className="font-extrabold uppercase tracking-wider text-emerald-300">
            Deployed Allies:
          </span>
          {activeList.map((vid) => {
            const v = RECRUITABLE_VILLAINS.find((item) => item.id === vid);
            if (!v) return null;
            return (
              <div
                key={vid}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1"
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: v.accentCss }}
                />
                <span className="font-bold text-white">{v.name}</span>
                <button
                  disabled={busyId === vid}
                  onClick={() => handleToggle(v, 'dismiss')}
                  className="ml-1 rounded px-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20"
                  title="Dismiss companion"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}

      {statusMsg && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-bold ${
            statusMsg.ok
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {RECRUITABLE_VILLAINS.map((v) => {
          const owned = recruitedSet.has(v.id);
          const summoned = activeSet.has(v.id);
          const levelOk = profile.level >= v.requiredLevel;
          const coinOk = profile.coins >= v.priceCoins;
          const squadFull = activeList.length >= MAX_ACTIVE_COMPANIONS;

          return (
            <div
              key={v.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                summoned
                  ? 'border-emerald-400/70 bg-emerald-950/20'
                  : owned
                    ? 'border-cyan-500/45 bg-slate-900/95'
                    : 'border-slate-700/80 bg-slate-900/85'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-white shadow"
                      style={{
                        background: `linear-gradient(135deg, ${v.colorCss}, #0f172a)`,
                        borderColor: v.accentCss,
                      }}
                    >
                      <Skull className="h-5 w-5" style={{ color: v.accentCss }} />
                    </div>
                    <div>
                      <div className="text-sm font-black text-white">{v.name}</div>
                      <div className="text-[11px] text-slate-400">{v.title}</div>
                    </div>
                  </div>
                  {summoned ? (
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                      ACTIVE
                    </span>
                  ) : owned ? (
                    <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-black text-cyan-300">
                      OWNED
                    </span>
                  ) : !levelOk ? (
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-300">
                      LV.{v.requiredLevel}
                    </span>
                  ) : (
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                      {v.priceCoins}c
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">
                    {v.personality}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 capitalize text-slate-300">
                    {v.movementStyle} AI
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                    {v.rangedBolt ? 'Ranged' : 'Melee'}
                  </span>
                </div>

                <p className="mt-2 text-[11px] italic text-slate-400">"{v.quote}"</p>
                <div className="mt-2 rounded-lg bg-slate-950/80 p-2 text-[11px]">
                  <div className="font-extrabold" style={{ color: v.accentCss }}>
                    ⚡ {v.abilityName}
                  </div>
                  <div className="text-slate-300">{v.abilityDesc}</div>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[10px] font-bold">
                  <div className="rounded bg-slate-950/70 py-1 text-emerald-300">HP {v.hp}</div>
                  <div className="rounded bg-slate-950/70 py-1 text-rose-300">
                    DMG {v.attackDamage}
                  </div>
                  <div className="rounded bg-slate-950/70 py-1 text-sky-300">
                    RNG {v.attackRange}m
                  </div>
                </div>
              </div>

              <div className="mt-3">
                {owned ? (
                  summoned ? (
                    <button
                      disabled={busyId === v.id}
                      onClick={() => handleToggle(v, 'dismiss')}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      {busyId === v.id ? 'Dismissing...' : 'Dismiss Companion'}
                    </button>
                  ) : (
                    <button
                      disabled={busyId === v.id || squadFull}
                      onClick={() => handleToggle(v, 'summon')}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                        squadFull
                          ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                          : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {squadFull
                        ? `Squad Full (${MAX_ACTIVE_COMPANIONS}/${MAX_ACTIVE_COMPANIONS})`
                        : busyId === v.id
                          ? 'Summoning...'
                          : 'Summon Ally'}
                    </button>
                  )
                ) : (
                  <button
                    disabled={!levelOk || !coinOk || busyId === v.id}
                    onClick={() => setConfirmVillain(v)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                      levelOk && coinOk
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                  >
                    {!levelOk ? (
                      <>
                        <Lock className="h-3.5 w-3.5" /> Requires Lv.{v.requiredLevel}
                      </>
                    ) : !coinOk ? (
                      <>
                        <Coins className="h-3.5 w-3.5" /> Need {v.priceCoins} Coins
                      </>
                    ) : (
                      <>
                        <Coins className="h-3.5 w-3.5" /> Recruit · {v.priceCoins} Coins
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Purchase Confirmation Modal */}
      {confirmVillain && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/50 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-white">Confirm Villain Recruitment</h4>
              <button
                onClick={() => setConfirmVillain(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Recruit <span className="font-bold text-white">{confirmVillain.name}</span> (
              {confirmVillain.title}) as a permanent friendly NPC companion? They will follow you,
              defend you from hostile enemies, and remain saved on your account.
            </p>
            <div className="mt-3 space-y-1 rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Recruitment Fee:</span>
                <span className="font-extrabold text-amber-300">
                  -{confirmVillain.priceCoins} Coins
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Balance After:</span>
                <span className="font-extrabold text-white">
                  {(profile.coins - confirmVillain.priceCoins).toLocaleString()} Coins
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Signature Ability:</span>
                <span className="font-bold" style={{ color: confirmVillain.accentCss }}>
                  {confirmVillain.abilityName}
                </span>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setConfirmVillain(null)}
                disabled={busyId === confirmVillain.id}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRecruit}
                disabled={busyId === confirmVillain.id}
                className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
              >
                {busyId === confirmVillain.id ? 'Recruiting...' : 'Confirm Recruit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
