import { useEffect, useRef, useState } from 'react';
import {
  Apple,
  Backpack,
  Bike,
  Box,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Drumstick,
  Flame,
  Gem,
  Hammer,
  Heart,
  Home,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  PawPrint,
  Pickaxe,
  Save,
  Send,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  TrendingUp,
  User,
  Users,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  BossState,
  ChatMessage,
  GameMode,
  InfinityStoneId,
  InventoryItem,
  PlayerProfile,
  PowerId,
  ShieldState,
  TeamScoreState,
  TransformForm,
  WorldMeta,
} from '../shared/types.ts';
import { BLOCKS } from '../game/blocks.ts';
import { CHARACTERS, CHARACTER_MAP } from '../game/characters.ts';
import {
  GAUNTLET_SNAP_KEY,
  INFINITY_STONES,
  POWER_SLOT_KEYS,
} from '../game/infinityStones.ts';
import { POWERS, SUITS, xpForNextLevel } from '../game/powers.ts';
import { getCharacterSuitTier, SUIT_TIERS } from '../shared/progression.ts';
import {
  getEvilRank,
  getNextEvilRank,
  getVillainMastery,
} from '../shared/evilSystem.ts';
import { CLASSIC_WEAPON_LIST, WEAPONS, WEAPON_LIST, type WeaponId } from '../game/weapons.ts';
import { isStaticOfflineMode } from '../services/api.ts';
import type { ActiveModalType } from './Modals.tsx';

interface GameHUDProps {
  world: WorldMeta;
  mode: GameMode;
  profile: PlayerProfile;
  vitals: {
    health: number;
    maxHealth: number;
    energy: number;
    maxEnergy?: number;
    hunger: number;
    maxHunger: number;
    oxygen: number;
    maxOxygen: number;
    underwater: boolean;
    armor: number;
    shieldActive: boolean;
    isDead: boolean;
    deathReason: string;
    damageFlash: number;
    timeOfDay: number;
    dayCount: number;
    facing: string;
    entityCount: number;
    isSprinting: boolean;
    isSneaking: boolean;
    respawnPointSet: boolean;
    x: number;
    y: number;
    z: number;
    biome: string;
    isFlying: boolean;
    targetBlockName: string | null;
    targetAnimalName?: string | null;
    targetAnimalTamed?: boolean;
    tamedCount?: number;
    inVehicleName?: string | null;
    inVehicleSpeed?: number;
    nearVehicleName?: string | null;
    transformForm?: TransformForm;
    shieldState?: ShieldState;
    pointerLocked: boolean;
  };
  activeBoss: BossState | null;
  teamScore: TeamScoreState | null;
  hotbarBlocks: number[];
  hotbarIndex: number;
  inventory: InventoryItem[];
  powerCooldowns: Partial<Record<PowerId, number>>;
  stoneCooldowns: Partial<Record<InfinityStoneId, number>>;
  snapCooldown: number;
  foodCount: number;
  debugOpen: boolean;
  onlineCount: number;
  wsConnected: boolean;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  callout: { text: string; color: string } | null;
  levelUpBanner?: { level: number; coins: number; summary: string } | null;
  touchControls: boolean;
  savingToast: string | null;
  pickupFeed: {
    blockId: number;
    added: number;
    total: number;
    isNew: boolean;
    slottedAt: number | null;
    ts: number;
  }[];
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  onSelectWeapon: (weaponId: WeaponId) => void;
  onTameAnimal?: () => void;
  transformForm?: TransformForm;
  hasActivePet?: boolean;
  petSummoned?: boolean;
  shieldEquipped?: boolean;
  onCycleTransform?: () => void;
  onSwitchToHeroOrNormal?: () => void;
  onTogglePetSummon?: () => void;
  onToggleVehicle?: () => void;
  onToggleShieldEquip?: () => void;
  onToggleShieldBlock?: () => void;
  onThrowShield?: () => void;
  enemiesEnabled: boolean;
  onSpawnVillains: () => void;
  onActivateStone: (stoneId: InfinityStoneId) => void;
  onGauntletSnap: () => void;
  onEatFood: () => void;
  onRespawn: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSelectHotbarIndex: (idx: number) => void;
  onEquipBlock: (blockId: number) => void;
  onActivatePowerSlot: (slotIdx: number) => void;
  onActivatePowerById: (powerId: PowerId) => void;
  onEquipPower: (slotIdx: number, powerId: PowerId) => void;
  onOpenModal: (modal: ActiveModalType) => void;
  onToggleChat: () => void;
  onSendChat: (text: string) => void;
  onSaveWorld: () => void;
  onExitToMenu: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchJump: () => void;
  onTouchBreak: () => void;
  onTouchPlace: () => void;
}

export function GameHUD({
  world,
  mode,
  profile,
  vitals,
  activeBoss,
  teamScore,
  hotbarBlocks,
  hotbarIndex,
  inventory,
  powerCooldowns,
  stoneCooldowns,
  snapCooldown,
  foodCount,
  debugOpen,
  onlineCount,
  wsConnected,
  chatMessages,
  chatOpen,
  callout,
  levelUpBanner = null,
  touchControls,
  savingToast,
  pickupFeed,
  activeWeapon,
  unlockedWeapons,
  onSelectWeapon,
  onTameAnimal,
  transformForm = 'civilian',
  hasActivePet = false,
  petSummoned = false,
  shieldEquipped = false,
  onCycleTransform,
  onSwitchToHeroOrNormal,
  onTogglePetSummon,
  onToggleVehicle,
  onToggleShieldEquip,
  onToggleShieldBlock,
  onThrowShield,
  enemiesEnabled,
  onSpawnVillains,
  onActivateStone,
  onGauntletSnap,
  onEatFood,
  onRespawn,
  isFullscreen,
  onToggleFullscreen,
  onSelectHotbarIndex,
  onEquipBlock,
  onActivatePowerSlot,
  onActivatePowerById,
  onEquipPower,
  onOpenModal,
  onToggleChat,
  onSendChat,
  onSaveWorld,
  onExitToMenu,
  onTouchMove,
  onTouchLook,
  onTouchJump,
  onTouchBreak,
  onTouchPlace,
}: GameHUDProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [powersTrayOpen, setPowersTrayOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const lookTouchRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const getCount = (blockId: number) =>
    blockId > 0 ? (inventory.find((i) => i.blockId === blockId)?.count ?? 0) : 0;

  const selectedBlockId = hotbarBlocks[hotbarIndex] ?? 0;
  const selectedBlockDef = selectedBlockId > 0 ? BLOCKS[selectedBlockId] : null;
  const selectedCount = getCount(selectedBlockId);
  const totalHearts = 10;
  const filledHearts = Math.max(
    0,
    Math.min(totalHearts, Math.ceil((vitals.health / Math.max(1, vitals.maxHealth)) * totalHearts))
  );
  const filledHunger = Math.max(
    0,
    Math.min(10, Math.ceil((vitals.hunger / Math.max(1, vitals.maxHunger)) * 10))
  );
  const filledArmor = Math.max(0, Math.min(10, Math.ceil((vitals.armor / 100) * 10)));
  const filledOxygen = Math.max(
    0,
    Math.min(10, Math.ceil((vitals.oxygen / Math.max(1, vitals.maxOxygen)) * 10))
  );
  const isDaytime = vitals.timeOfDay >= 0.18 && vitals.timeOfDay <= 0.72;
  const lowLife = vitals.health / Math.max(1, vitals.maxHealth) <= 0.3 && !vitals.isDead;

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(world.roomCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const nextXp = xpForNextLevel(profile.level);
  const xpPct = Math.min(100, Math.round((profile.xp / nextXp) * 100));
  const hpPct = Math.max(0, Math.min(100, Math.round((vitals.health / Math.max(1, vitals.maxHealth)) * 100)));
  const hungerPct = Math.max(0, Math.min(100, Math.round((vitals.hunger / Math.max(1, vitals.maxHunger)) * 100)));
  const activeChar = CHARACTER_MAP[profile.activeCharacterId];
  const isEvilMode = transformForm !== 'civilian' && activeChar?.faction === 'villain';
  const evilRank = getEvilRank(profile.evilReputation || 0);
  const nextEvilRank = getNextEvilRank(profile.evilReputation || 0);
  const villainMastery =
    activeChar?.faction === 'villain' ? getVillainMastery(profile, activeChar.id) : null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between">
      {/* UNDERWATER BLUE TINT */}
      {vitals.underwater && (
        <div className="fixed inset-0 pointer-events-none bg-sky-600/30 z-0 transition-opacity duration-200" />
      )}

      {/* DAMAGE RED FLASH VIGNETTE */}
      {vitals.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-75"
          style={{
            opacity: Math.min(0.75, vitals.damageFlash * 0.7),
            boxShadow: 'inset 0 0 110px 42px rgba(239, 68, 68, 0.9)',
            backgroundColor: 'rgba(220, 38, 38, 0.16)',
          }}
        />
      )}

      {/* MINECRAFT-STYLE DEATH & RESPAWN OVERLAY */}
      {vitals.isDead && (
        <div className="pointer-events-auto fixed inset-0 z-50 bg-rose-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-5">
          <div className="space-y-2">
            <h2 className="font-display text-5xl sm:text-6xl font-bold text-white drop-shadow-lg tracking-wide">
              You Died!
            </h2>
            <p className="text-sm sm:text-base text-rose-200 font-medium">
              {vitals.deathReason || 'Defeated in combat'}
            </p>
            <p className="text-xs font-mono-num text-slate-300">
              Level {profile.level} · {profile.coins} Coins ·{' '}
              {vitals.respawnPointSet ? 'Bed Respawn Set' : 'World Spawn'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
            <button
              onClick={onRespawn}
              className="flex-1 py-3 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base shadow-xl transition-colors"
            >
              Respawn (Space)
            </button>
            <button
              onClick={onExitToMenu}
              className="py-3 px-5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white font-semibold text-sm transition-colors"
            >
              Title Screen
            </button>
          </div>
        </div>
      )}

      {/* TOP BAR */}
      <div className="relative z-20 flex items-start justify-between p-3 sm:p-4 gap-3">
        {/* Top-Left: Active Character & Prominent Life / Vitals */}
        <div className="flex flex-col gap-2">
          <div
            className={`pointer-events-auto border rounded-xl px-3.5 py-2.5 min-w-[260px] space-y-1.5 shadow-lg ${
              isEvilMode
                ? 'bg-gradient-to-br from-[#190512]/95 via-[#0e0716]/95 to-[#160824]/95 border-rose-500/65'
                : lowLife
                  ? 'bg-[#0b101b]/92 border-rose-500/80 ring-1 ring-rose-500/50'
                  : 'bg-[#0b101b]/92 border-white/12'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white truncate max-w-[145px]">
                  {transformForm === 'civilian'
                    ? profile.username
                    : activeChar?.name || profile.username}
                </div>
                <div className="text-[10px] text-slate-400 truncate max-w-[165px] flex items-center gap-1">
                  <span className={isEvilMode ? 'text-rose-300 font-bold' : ''}>
                    {isEvilMode ? `EVIL · R${evilRank.rank}` : profile.faction === 'villain' ? 'Villain' : 'Hero'}
                  </span>
                  <span>·</span>
                  {isDaytime ? (
                    <Sun className="w-3 h-3 text-amber-300 inline" />
                  ) : (
                    <Moon className="w-3 h-3 text-indigo-300 inline" />
                  )}
                  <span>Day {vitals.dayCount}</span>
                </div>
              </div>
              <button
                onClick={() => onOpenModal('level')}
                title="Open Player Level, XP & Challenges"
                className="font-mono-num text-[11px] text-amber-300 hover:text-amber-200 shrink-0 font-bold rounded-md bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 transition-colors"
              >
                Lv.{profile.level} · {profile.coins}c
              </button>
            </div>

            {isEvilMode && villainMastery ? (
              <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
                <button
                  onClick={() => onOpenModal('villain_hq')}
                  className="font-bold text-rose-300 hover:text-rose-200 truncate text-left"
                  title="Open Villain HQ & Upgrades"
                >
                  {evilRank.title} · Power Rank {villainMastery.powerRank}/5
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onSwitchToHeroOrNormal && (
                    <button
                      onClick={onSwitchToHeroOrNormal}
                      className="text-sky-300 hover:text-sky-200 font-bold"
                      title="Switch back to Normal Avatar or unlocked Hero"
                    >
                      Hero/Human
                    </button>
                  )}
                  <button
                    onClick={() => onOpenModal('villain_hq')}
                    className="text-purple-300 hover:text-purple-200 font-bold"
                  >
                    HQ →
                  </button>
                </div>
              </div>
            ) : transformForm === 'hero' && profile.activeCharacterId ? (
              <div className="flex items-center justify-between text-[10px]">
                <span
                  className="font-black uppercase tracking-wide"
                  style={{
                    color: SUIT_TIERS[getCharacterSuitTier(profile, profile.activeCharacterId)].color,
                  }}
                >
                  {SUIT_TIERS[getCharacterSuitTier(profile, profile.activeCharacterId)].shortLabel}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOpenModal('villain_hq')}
                    className="text-rose-300 hover:text-rose-200 font-bold"
                  >
                    Villain HQ
                  </button>
                  <button
                    onClick={() => onOpenModal('workshop')}
                    className="text-cyan-300 hover:text-cyan-200 font-bold"
                  >
                    Upgrade →
                  </button>
                </div>
              </div>
            ) : null}

            {isEvilMode && (
              <button
                onClick={() => onOpenModal('villain_hq')}
                className="flex w-full items-center gap-2 text-left hover:opacity-90"
                title={`Evil Reputation: ${profile.evilReputation || 0}${nextEvilRank ? ` / ${nextEvilRank.minReputation}` : ''}`}
              >
                <span className="text-[10px] font-mono-num font-bold text-rose-300 w-10">EVIL</span>
                <div className="flex-1 h-1.5 bg-slate-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-purple-500 transition-all duration-300"
                    style={{
                      width: `${
                        nextEvilRank
                          ? Math.min(
                              100,
                              Math.max(
                                8,
                                Math.round(
                                  (((profile.evilReputation || 0) - evilRank.minReputation) /
                                    Math.max(1, nextEvilRank.minReputation - evilRank.minReputation)) *
                                    100
                                )
                              )
                            )
                          : 100
                      }%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-purple-300 w-16 text-right">
                  {profile.evilReputation || 0} Rep
                </span>
              </button>
            )}

            <div className="space-y-1">
              {/* Prominent Life Bar */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono-num font-bold text-rose-400 flex items-center gap-0.5 w-10">
                  <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                  LIFE
                </span>
                <div className="flex-1 h-2.5 bg-slate-900 rounded-full overflow-hidden border border-rose-500/30">
                  <div
                    className={`h-full transition-all duration-150 ${
                      lowLife
                        ? 'bg-rose-600'
                        : 'bg-gradient-to-r from-rose-600 to-rose-400'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono-num font-bold text-white w-16 text-right">
                  {vitals.health}/{vitals.maxHealth}
                </span>
              </div>

              {/* Hunger Bar */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono-num text-amber-300 flex items-center gap-0.5 w-10">
                  <Drumstick className="w-3 h-3 text-amber-400" />
                  FOOD
                </span>
                <div className="flex-1 h-1.5 bg-slate-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${hungerPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-slate-300 w-16 text-right">
                  {Math.ceil(vitals.hunger)}/{vitals.maxHunger}
                </span>
              </div>

              {/* Energy Bar (scales with Suit Upgrade Tier) */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono-num text-cyan-300 flex items-center gap-0.5 w-10">
                  <Zap className="w-3 h-3 text-cyan-400" />
                  EN
                </span>
                <div className="flex-1 h-1.5 bg-slate-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.round((vitals.energy / Math.max(1, vitals.maxEnergy || 100)) * 100))}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-slate-300 w-16 text-right">
                  {vitals.energy}/{vitals.maxEnergy || 100}
                </span>
              </div>

              {/* Clickable XP Progress Bar */}
              <button
                onClick={() => onOpenModal('level')}
                title="View Level-Up Progress, Rewards & Challenges"
                className="flex w-full items-center gap-2 text-left hover:opacity-90"
              >
                <span className="text-[10px] font-mono-num text-emerald-300 flex items-center gap-0.5 w-10">
                  <TrendingUp className="w-3 h-3 text-emerald-400" />
                  XP
                </span>
                <div className="flex-1 h-1.5 bg-slate-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((profile.xp / Math.max(1, nextXp)) * 100))}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-emerald-200 w-16 text-right">
                  {profile.xp}/{nextXp}
                </span>
              </button>
            </div>

            <div className="text-[10px] font-mono-num text-slate-400 flex items-center justify-between pt-0.5 border-t border-white/5">
              <span className="capitalize">
                {mode.replaceAll('_', ' ')}
                {vitals.isFlying ? ' · Fly' : vitals.isSneaking ? ' · Sneak' : vitals.isSprinting ? ' · Sprint' : ''}
              </span>
              <span>
                {vitals.x},{vitals.y},{vitals.z}
              </span>
            </div>
          </div>

          {/* Level-Up Celebration Banner */}
          {levelUpBanner && (
            <div className="pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-2xl border-2 border-amber-400 bg-slate-950/95 px-6 py-3 text-center shadow-2xl">
              <div className="text-[11px] font-black uppercase tracking-[0.22em] text-amber-300">
                ★ Level Up Achieved ★
              </div>
              <div className="font-display text-2xl font-black text-white">
                LEVEL {levelUpBanner.level}
              </div>
              <div className="mt-0.5 text-xs font-bold text-emerald-300">
                +{levelUpBanner.coins} Coins {levelUpBanner.summary}
              </div>
            </div>
          )}

          {/* F3 Classic Minecraft Debug Overlay */}
          {debugOpen && (
            <div className="bg-black/75 border border-white/15 rounded-lg px-3 py-2 text-[11px] font-mono-num text-slate-200 space-y-0.5 leading-snug max-w-[295px]">
              <div className="text-sky-300 font-bold">THE ULTIMATE BLOCKVERSE .io · F3 Debug</div>
              <div>
                XYZ: {vitals.x} / {vitals.y} / {vitals.z}
              </div>
              <div>
                Chunk: {Math.floor(vitals.x / 16)}, {Math.floor(vitals.z / 16)} · Facing: {vitals.facing}
              </div>
              <div className="capitalize">
                Biome: {vitals.biome} · Day {vitals.dayCount} ({Math.round(vitals.timeOfDay * 24)}:00)
              </div>
              <div>
                Entities: {vitals.entityCount} · Armor: {vitals.armor}%{' '}
                {vitals.shieldActive ? '(SHIELD)' : ''}
              </div>
              <div>Bed Spawn: {vitals.respawnPointSet ? 'Set' : 'Default'}</div>
            </div>
          )}
        </div>

        {/* Top-Center: Active Boss HP Bar / Team Scoreboard / Co-op Tracker */}
        <div className="hidden md:flex flex-col items-center gap-2 max-w-md w-full">
          {activeBoss && !activeBoss.defeated && (
            <div className="w-full bg-[#0b101b]/92 border border-rose-500/40 rounded-xl px-4 py-2 shadow-xl">
              <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                <span>
                  {activeBoss.name} · <span className="text-rose-300">{activeBoss.title}</span>
                </span>
                <span className="font-mono-num text-rose-300">
                  {activeBoss.hp} / {activeBoss.maxHp}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500"
                  style={{
                    width: `${Math.max(0, Math.min(100, (activeBoss.hp / activeBoss.maxHp) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {mode === 'heroes_vs_villains' && teamScore && (
            <div className="bg-[#0b101b]/90 border border-white/12 rounded-xl px-4 py-1.5 flex items-center gap-4 text-xs font-mono-num shadow-lg">
              <span className="text-cyan-400 font-bold">HEROES {teamScore.heroScore}</span>
              <span className="text-slate-500">VS</span>
              <span className="text-rose-400 font-bold">VILLAINS {teamScore.villainScore}</span>
            </div>
          )}

          {mode === 'team_missions' && teamScore && (
            <div className="bg-[#0b101b]/90 border border-emerald-500/30 rounded-xl px-4 py-1.5 text-xs font-mono-num text-emerald-300 shadow-lg">
              {teamScore.teamMissionTitle}: {teamScore.teamMissionProgress}/{teamScore.teamMissionTarget}
            </div>
          )}
        </div>

        {/* Top-Right: World Info & Quick Action Toolbar */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="bg-[#0b101b]/90 border border-white/12 rounded-xl px-3.5 py-2 flex items-center gap-3 shadow-lg">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-white truncate max-w-[160px]">
                {world.name}
              </div>
              <div className="text-[11px] font-mono-num text-slate-400">
                {wsConnected ? `${onlineCount} online` : isStaticOfflineMode() ? 'Solo Mode' : 'Syncing'} ·{' '}
                <button
                  onClick={handleCopyCode}
                  className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
                  title="Copy room code"
                >
                  {world.roomCode}
                  <Copy className="w-3 h-3" />
                </button>
                {copiedCode && <span className="text-emerald-400 ml-1">Copied</span>}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={onSaveWorld}
                title="Save World"
                className="p-2 rounded-lg bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 transition-colors"
              >
                <Save className="w-4 h-4" />
              </button>
              {enemiesEnabled && (
                <button
                  onClick={onSpawnVillains}
                  title="Spawn Villain Opponents Wave"
                  className="p-2 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white transition-colors"
                >
                  <Skull className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => onOpenModal('characters')}
                title={`${CHARACTERS.length} Heroes & Villains`}
                className="p-2 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-amber-300 transition-colors"
              >
                <Swords className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('villain_hq')}
                title="Villain HQ & Playable Evil Powers Arena"
                className={`p-2 rounded-lg transition-colors ${
                  isEvilMode
                    ? 'bg-gradient-to-r from-rose-600 to-purple-600 text-white'
                    : 'bg-purple-500/20 hover:bg-rose-500 hover:text-white text-purple-300'
                }`}
              >
                <Crown className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('avatar')}
                title="Realistic Avatar, Hero Suits, Hulk & Star-Shield"
                className="p-2 rounded-lg bg-white/10 hover:bg-sky-500 hover:text-slate-950 text-sky-300 transition-colors"
              >
                <User className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('vehicles')}
                title="Vehicle Garage (8 Rides)"
                className="p-2 rounded-lg bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 transition-colors"
              >
                <Bike className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('pets')}
                title="Pet Manager (Summon / Dismiss / Inventory)"
                className="p-2 rounded-lg bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 transition-colors"
              >
                <PawPrint className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('workshop')}
                title="Suit Upgrade Workshop (5 Tiers)"
                className="p-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-400 hover:text-slate-950 text-cyan-300 transition-colors"
              >
                <Wrench className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('villains')}
                title={`Villain NPC Recruitment Shop (${(profile.activeCompanions || []).length}/3 active)`}
                className="p-2 rounded-lg bg-rose-500/20 hover:bg-rose-400 hover:text-slate-950 text-rose-300 transition-colors"
              >
                <Skull className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('level')}
                title="Player Level, XP & Challenges"
                className="p-2 rounded-lg bg-amber-500/20 hover:bg-amber-400 hover:text-slate-950 text-amber-300 transition-colors"
              >
                <TrendingUp className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('gauntlet')}
                title={`Infinity Gauntlet (Shift+G) · Saved to ${SUITS[profile.activeSuit]?.name ?? 'Current Armour'}`}
                className="px-2 py-2 rounded-lg bg-purple-500/20 hover:bg-purple-500 text-purple-200 hover:text-white text-xs font-mono-num font-bold flex items-center gap-1 transition-colors"
              >
                <Gem className="w-3.5 h-3.5" />
                <span>{profile.collectedStones.length}/6</span>
              </button>
              <button
                onClick={() => onOpenModal('powers')}
                title="Superpowers (P)"
                className="p-2 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-amber-400 transition-colors"
              >
                <Zap className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('inventory')}
                title="Inventory, Craft & HQ Blueprints (E)"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
              >
                <Backpack className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('missions')}
                title="Missions & Achievements"
                className="hidden sm:flex p-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
              >
                <Trophy className="w-4 h-4" />
              </button>
              <button
                onClick={() => onOpenModal('friends')}
                title="Friends"
                className="hidden sm:flex p-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
              >
                <Users className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleChat}
                title="Multiplayer Chat (T)"
                className={`p-2 rounded-lg transition-colors ${
                  chatOpen
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-white/10 hover:bg-white/20 text-slate-200'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleFullscreen}
                title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                className={`p-2 rounded-lg transition-colors ${
                  isFullscreen
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-white/10 hover:bg-white/20 text-slate-200'
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => onOpenModal('settings')}
                title="Modes, Bosses & Settings"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                onClick={onExitToMenu}
                title="Main Menu"
                className="p-2 rounded-lg bg-white/10 hover:bg-rose-500 hover:text-white text-slate-200 transition-colors"
              >
                <Home className="w-4 h-4" />
              </button>
            </div>
          </div>

          {savingToast && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/90 text-slate-950 text-xs font-semibold shadow">
              {savingToast}
            </div>
          )}
        </div>
      </div>

      {/* CENTER: Crosshair + Comic Power Callout */}
      <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
        <div className="relative flex flex-col items-center">
          <div className="w-5 h-5 flex items-center justify-center">
            <div className="w-3.5 h-0.5 bg-white/85 shadow" />
            <div className="h-3.5 w-0.5 bg-white/85 shadow absolute" />
          </div>
          {vitals.inVehicleName ? (
            <div className="mt-3 px-3 py-1 rounded-lg bg-slate-950/88 border border-cyan-400/50 text-[11px] font-bold text-cyan-200 shadow-lg flex items-center gap-2 font-mono-num">
              <Bike className="w-3.5 h-3.5 text-cyan-400" />
              <span>{vitals.inVehicleName}</span>
              <span className="text-white">{Math.round(Math.abs(vitals.inVehicleSpeed || 0) * 3.6)} km/h</span>
              <span className="text-[10px] text-slate-400">[E] Exit</span>
            </div>
          ) : vitals.nearVehicleName ? (
            <div className="mt-3 px-2.5 py-1 rounded bg-cyan-950/90 border border-cyan-400/60 text-[11px] font-semibold text-cyan-200 shadow-lg">
              [E] Enter {vitals.nearVehicleName}
            </div>
          ) : vitals.targetAnimalName ? (
            <div className="mt-3 px-2.5 py-1 rounded bg-pink-950/90 border border-pink-400/60 text-[11px] font-semibold text-pink-200 shadow-lg">
              {vitals.targetAnimalTamed
                ? `♥ [Right-Click / .] Pet & Heal ${vitals.targetAnimalName}`
                : `♥ [Right-Click / .] Tame ${vitals.targetAnimalName}`}
            </div>
          ) : vitals.targetBlockName ? (
            <div className="mt-3 px-2 py-0.5 rounded bg-black/75 text-[11px] font-medium text-slate-200">
              {vitals.targetBlockName}
            </div>
          ) : null}
        </div>

        {callout && (
          <div
            className="absolute top-[22%] px-6 py-2.5 rounded-lg border-2 border-white shadow-2xl transform -rotate-2 font-display text-2xl sm:text-3xl font-bold tracking-wider text-white"
            style={{ backgroundColor: callout.color }}
          >
            {callout.text}
          </div>
        )}
      </div>

      {/* CHAT DRAWER */}
      {chatOpen && (
        <div className="pointer-events-auto fixed left-4 bottom-28 z-30 w-80 max-w-[90vw] bg-[#0b101b]/95 border border-white/15 rounded-xl overflow-hidden shadow-2xl">
          <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-xs font-semibold text-slate-200">
            <span>World Chat · {world.roomCode}</span>
            <button onClick={onToggleChat} className="text-slate-400 hover:text-white">
              Close
            </button>
          </div>
          <div className="h-44 overflow-y-auto p-3 space-y-1.5 text-xs custom-scroll">
            {chatMessages.length === 0 ? (
              <div className="text-slate-500">No messages yet. Say hello to builders!</div>
            ) : (
              chatMessages.map((m) => (
                <div key={m.id} className="leading-snug">
                  <span
                    className={`font-semibold ${
                      m.system ? 'text-amber-400' : 'text-cyan-400'
                    }`}
                  >
                    {m.username}:{' '}
                  </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleChatSubmit} className="p-2 border-t border-white/10 flex gap-1.5">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Message builders..."
              maxLength={220}
              className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* MOBILE / TOUCH CONTROLS */}
      {touchControls && (
        <>
          <div
            className="pointer-events-auto fixed left-5 bottom-24 z-30 w-28 h-28 rounded-full bg-slate-900/80 border border-white/20 flex items-center justify-center touch-none"
            onTouchStart={(e) => {
              const t = e.touches[0];
              joyOriginRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              if (!joyOriginRef.current) return;
              const t = e.touches[0];
              const dx = t.clientX - joyOriginRef.current.x;
              const dy = t.clientY - joyOriginRef.current.y;
              const maxR = 38;
              const dist = Math.hypot(dx, dy);
              const clampedDist = Math.min(maxR, dist);
              const angle = Math.atan2(dy, dx);
              const cx = Math.cos(angle) * clampedDist;
              const cy = Math.sin(angle) * clampedDist;
              setJoyOffset({ x: cx, y: cy });
              onTouchMove(cx / maxR, cy / maxR);
            }}
            onTouchEnd={() => {
              joyOriginRef.current = null;
              setJoyOffset({ x: 0, y: 0 });
              onTouchMove(0, 0);
            }}
          >
            <div
              className="w-11 h-11 rounded-full bg-amber-400/90 border border-white shadow"
              style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
            />
          </div>

          <div
            className="pointer-events-auto fixed right-4 bottom-24 z-30 flex flex-col items-end gap-2"
            onTouchStart={(e) => {
              if (e.target === e.currentTarget) {
                const t = e.touches[0];
                lookTouchRef.current = { x: t.clientX, y: t.clientY };
              }
            }}
            onTouchMove={(e) => {
              if (!lookTouchRef.current) return;
              const t = e.touches[0];
              const dx = t.clientX - lookTouchRef.current.x;
              const dy = t.clientY - lookTouchRef.current.y;
              lookTouchRef.current = { x: t.clientX, y: t.clientY };
              onTouchLook(dx, dy);
            }}
            onTouchEnd={() => {
              lookTouchRef.current = null;
            }}
          >
            <div className="flex gap-1.5">
              {onCycleTransform && (
                <button
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    onCycleTransform();
                  }}
                  className="px-2.5 h-10 rounded-xl bg-emerald-600/90 text-white text-[10px] font-bold border border-white/25"
                >
                  {transformForm === 'hulk' ? 'Hulk' : transformForm === 'hero' ? 'Suit' : 'Form'}
                </button>
              )}
              {onTogglePetSummon && (
                <button
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    onTogglePetSummon();
                  }}
                  className="px-2.5 h-10 rounded-xl bg-teal-600/90 text-white text-[10px] font-bold border border-white/25"
                >
                  {petSummoned ? 'Hide Pet' : 'Pet'}
                </button>
              )}
              {onToggleVehicle && (
                <button
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    onToggleVehicle();
                  }}
                  className="px-2.5 h-10 rounded-xl bg-sky-600/90 text-white text-[10px] font-bold border border-white/25"
                >
                  {vitals.inVehicleName ? 'Exit' : 'Ride'}
                </button>
              )}
              {onThrowShield && (
                <button
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    if (!shieldEquipped) onToggleShieldEquip?.();
                    else onThrowShield();
                  }}
                  className="px-2.5 h-10 rounded-xl bg-blue-700/90 text-white text-[10px] font-bold border border-red-400/60"
                >
                  Shield
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onTouchBreak();
                }}
                className="w-14 h-12 rounded-xl bg-rose-500/90 text-white text-xs font-bold border border-white/25"
              >
                Hit
              </button>
              <button
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onTouchPlace();
                }}
                className="w-14 h-12 rounded-xl bg-emerald-500/90 text-slate-950 text-xs font-bold border border-white/25"
              >
                Place
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onOpenModal('gauntlet');
                }}
                className="w-14 h-12 rounded-xl bg-purple-600/90 text-white text-xs font-bold border border-white/25"
              >
                Stones
              </button>
              <button
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onActivatePowerSlot(0);
                }}
                className="w-14 h-12 rounded-xl bg-amber-500/90 text-slate-950 text-xs font-bold border border-white/25"
              >
                Power
              </button>
              <button
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onTouchJump();
                }}
                className="w-14 h-12 rounded-xl bg-cyan-500/90 text-slate-950 text-xs font-bold border border-white/25"
              >
                Jump
              </button>
            </div>
          </div>
        </>
      )}

      {/* LIVE MATERIAL PICKUP FEED (clickable to equip onto hotbar) */}
      {pickupFeed.length > 0 && (
        <div className="pointer-events-auto fixed right-4 bottom-28 z-25 flex flex-col items-end gap-1.5">
          {pickupFeed.map((item) => {
            const def = BLOCKS[item.blockId];
            if (!def) return null;
            return (
              <button
                key={item.blockId}
                onClick={() => onEquipBlock(item.blockId)}
                title="Click to equip in active hotbar slot"
                className="px-2.5 py-1.5 rounded-lg bg-[#0b101b]/92 border border-emerald-400/35 hover:border-amber-400 text-xs text-white flex items-center gap-2 shadow-lg transition-colors"
              >
                <span
                  className="w-4 h-4 rounded-sm border border-white/30 shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${def.color} 55%, ${def.secondaryColor} 100%)`,
                  }}
                />
                <span className="font-mono-num font-bold text-emerald-400">+{item.added}</span>
                <span className="font-medium text-slate-100">{def.name}</span>
                <span className="font-mono-num text-[11px] text-slate-400">(x{item.total})</span>
                {item.isNew && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-bold tracking-wide">
                    NEW
                  </span>
                )}
                {item.slottedAt !== null && (
                  <span className="text-[10px] font-mono-num text-cyan-300">
                    Slot {item.slottedAt + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* BOTTOM UNIFIED COLLAPSIBLE MINECRAFT + HERO DOCK */}
      <div className="flex flex-col items-center pb-3 px-3 pointer-events-none">
        <button
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1 px-3 py-0.5 rounded-t-lg bg-[#0b101b]/90 border border-b-0 border-white/15 text-[11px] text-slate-300 hover:text-white flex items-center gap-1"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Show Dock (H)' : 'Hide HUD (H)'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-none mb-1.5 flex flex-col items-center gap-1 w-full max-w-[470px]">
            {/* Selected Material Name & Exact Stock */}
            <div className="px-3 py-0.5 rounded bg-[#0b101b]/88 border border-white/12 text-xs font-medium text-slate-200 flex items-center gap-2 shadow">
              {selectedBlockDef ? (
                <>
                  <span
                    className="w-3 h-3 rounded-sm border border-white/25 inline-block shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${selectedBlockDef.color} 55%, ${selectedBlockDef.secondaryColor} 100%)`,
                    }}
                  />
                  <span>{selectedBlockDef.name}</span>
                  <span className="text-slate-500">·</span>
                  <span
                    className={`font-mono-num font-bold ${
                      selectedCount === 0
                        ? mode === 'creative'
                          ? 'text-cyan-300'
                          : 'text-rose-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {mode === 'creative' && selectedCount === 0
                      ? '∞'
                      : `${selectedCount} ${selectedCount === 1 ? 'block' : 'blocks'}`}
                  </span>
                </>
              ) : (
                <span className="text-slate-300">
                  {activeChar?.name ?? 'Hero'} Hand · Break blocks to collect
                </span>
              )}
            </div>

            {/* Armor Shields & Underwater Oxygen Bubbles */}
            <div className="w-full px-1 flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-0.5"
                title={`Armor ${vitals.armor}%${vitals.shieldActive ? ' (Shield Active)' : ''}`}
              >
                {Array.from({ length: 10 }).map((_, i) => (
                  <Shield
                    key={i}
                    className={`w-3 h-3 drop-shadow ${
                      i < filledArmor
                        ? vitals.shieldActive
                          ? 'text-cyan-300 fill-cyan-400'
                          : 'text-slate-200 fill-slate-400'
                        : 'text-slate-900 fill-slate-900/60 stroke-slate-700'
                    }`}
                  />
                ))}
              </div>

              {(vitals.underwater || vitals.oxygen < vitals.maxOxygen) && (
                <div
                  className="flex items-center gap-0.5"
                  title={`Oxygen ${Math.ceil(vitals.oxygen)}/${vitals.maxOxygen}`}
                >
                  {Array.from({ length: 10 }).map((_, i) => (
                    <Wind
                      key={i}
                      className={`w-3 h-3 drop-shadow ${
                        i < filledOxygen ? 'text-sky-300' : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Minecraft Hearts + Exact Life Readout + Level + Hunger Drumsticks + Eat Button */}
            <div className="w-full px-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div
                  className={`flex items-center gap-0.5 ${lowLife ? 'animate-pulse' : ''}`}
                  title={`Life ${vitals.health}/${vitals.maxHealth}`}
                >
                  {Array.from({ length: totalHearts }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`w-3.5 h-3.5 drop-shadow ${
                        i < filledHearts
                          ? 'text-rose-500 fill-rose-500'
                          : 'text-slate-900 fill-slate-900/80 stroke-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono-num text-[11px] font-bold text-rose-300 bg-black/70 px-1.5 py-0.5 rounded leading-none">
                  {vitals.health}/{vitals.maxHealth}
                </span>
              </div>

              <span className="font-mono-num text-xs font-bold text-lime-400 drop-shadow leading-none">
                {profile.level}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={onEatFood}
                  title="Eat Food (Key , or ]) to restore Hunger & +22 HP"
                  className="pointer-events-auto px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/40 border border-emerald-400/40 text-[10px] font-mono-num font-bold text-emerald-200 flex items-center gap-1 leading-none transition-colors"
                >
                  <Apple className="w-3 h-3 text-rose-400" />
                  <span>{mode === 'creative' ? '∞' : foodCount}</span>
                  <span className="text-[9px] text-emerald-300/80">[,]</span>
                </button>
                <div
                  className="flex items-center gap-0.5"
                  title={`Hunger ${Math.ceil(vitals.hunger)}/${vitals.maxHunger}`}
                >
                  {Array.from({ length: 10 }).map((_, i) => (
                    <Drumstick
                      key={i}
                      className={`w-3.5 h-3.5 drop-shadow ${
                        i < filledHunger
                          ? 'text-amber-400 fill-amber-500'
                          : 'text-slate-900 fill-slate-900/80 stroke-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Minecraft Green XP Bar */}
            <div className="w-full h-1.5 bg-slate-950/90 border border-black/80 rounded-sm overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-lime-500 to-emerald-400 transition-all duration-150"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
        )}

        {!dockCollapsed && (
          <div
            className={`pointer-events-auto border-2 rounded-lg p-1.5 flex flex-wrap items-center justify-center gap-2.5 shadow-2xl max-w-[96vw] ${
              isEvilMode
                ? 'bg-gradient-to-r from-[#140611]/95 via-[#0b0814]/95 to-[#140619]/95 border-rose-500/55'
                : 'bg-[#0b101b]/92 border-slate-700/80'
            }`}
          >
            <div className="flex items-center gap-1">
              {hotbarBlocks.map((blockId, idx) => {
                const def = blockId > 0 ? BLOCKS[blockId] : null;
                const selected = idx === hotbarIndex;
                const count = getCount(blockId);
                const empty = !def || (count === 0 && mode !== 'creative');
                return (
                  <button
                    key={`slot-${idx}`}
                    onClick={() => onSelectHotbarIndex(idx)}
                    title={
                      def
                        ? `${def.name} (${mode === 'creative' && count === 0 ? '∞' : count})`
                        : `Empty Slot ${idx + 1} — breaks auto-fill here`
                    }
                    className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-sm border-2 flex items-center justify-center transition-transform ${
                      selected
                        ? 'border-white bg-slate-700/90 ring-2 ring-amber-400/80 -translate-y-0.5 shadow-md'
                        : 'border-slate-700/90 bg-slate-900/90 hover:border-slate-500 shadow-inner'
                    }`}
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-slate-400 leading-none">
                      {idx + 1}
                    </span>
                    {def && (
                      <div
                        className={`w-6 h-6 rounded-[2px] border border-black/40 shadow-sm ${
                          empty ? 'opacity-35' : ''
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${def.color} 55%, ${def.secondaryColor} 100%)`,
                          boxShadow: 'inset 2px 2px 0 rgba(255,255,255,0.22), inset -2px -2px 0 rgba(0,0,0,0.28)',
                        }}
                      />
                    )}
                    {def && (
                      <span
                        className={`absolute bottom-0.5 right-1 text-[10px] font-mono-num font-bold leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)] ${
                          count === 0
                            ? mode === 'creative'
                              ? 'text-cyan-300'
                              : 'text-rose-400'
                            : 'text-white'
                        }`}
                      >
                        {mode === 'creative' && count === 0 ? '∞' : count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:block w-px h-8 bg-white/10" />

            <div className="flex flex-wrap items-center justify-center gap-1">
              {POWER_SLOT_KEYS.map((keyLabel, idx) => {
                const powerId = profile.equippedPowers[idx];
                const pDef = powerId ? POWERS[powerId] : null;
                const cd = powerId ? powerCooldowns[powerId] || 0 : 0;
                return (
                  <button
                    key={keyLabel}
                    onClick={() => {
                      if (powerId) onActivatePowerSlot(idx);
                      else setPowersTrayOpen(true);
                    }}
                    title={pDef ? `${pDef.name} (Key ${keyLabel})` : `Equip Superpower (Key ${keyLabel})`}
                    className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-lg border border-white/15 bg-slate-900/90 hover:border-cyan-400 flex flex-col items-center justify-center overflow-hidden"
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-mono-num font-bold text-amber-300 leading-none">
                      {keyLabel}
                    </span>
                    {pDef ? (
                      <>
                        <Zap className="w-3.5 h-3.5 mt-1" style={{ color: pDef.color }} />
                        <span className="text-[8px] font-medium text-slate-200 truncate max-w-[36px] leading-tight">
                          {pDef.name.split(' ')[0]}
                        </span>
                        {cd > 0 && (
                          <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-[10px] font-mono-num font-bold text-white">
                            {cd.toFixed(1)}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-[9px] text-slate-500 mt-1">+</span>
                    )}
                  </button>
                );
              })}

              {/* Toggle All Unlocked Powers Tray */}
              <button
                onClick={() => setPowersTrayOpen((o) => !o)}
                title="View & equip all unlocked superpowers"
                className={`h-10 sm:h-11 px-2 rounded-lg border text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  powersTrayOpen
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/15 bg-slate-900/90 hover:border-amber-400 text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-mono-num leading-none">
                  All ({profile.unlockedPowers.length})
                </span>
              </button>
            </div>
          </div>
        )}

        {/* WEAPONS & TOOLS + DEDICATED INFINITY STONES HOTKEY BAR */}
        {!dockCollapsed && (
          <div className="pointer-events-auto mt-1.5 flex flex-wrap items-center justify-center gap-2 max-w-[98vw]">
            <div className="flex flex-wrap items-center justify-center gap-1 bg-[#0b101b]/90 border border-white/12 rounded-lg px-2 py-1 shadow-lg">
              {CLASSIC_WEAPON_LIST.map((w) => {
                const owned = unlockedWeapons.includes(w.id);
                const isSelected = activeWeapon === w.id;
                const Icon =
                  w.kind === 'pickaxe'
                    ? Pickaxe
                    : w.kind === 'sword'
                      ? Swords
                      : w.kind === 'axe'
                        ? Hammer
                        : Box;
                return (
                  <button
                    key={w.id}
                    onClick={() => onSelectWeapon(w.id)}
                    title={
                      owned
                        ? `${w.name} · ${w.damage} DMG · ${w.mineSpeedMult}x Mine`
                        : `Unlock ${w.name} (${w.costCoins} Coins) · ${w.damage} DMG · ${w.mineSpeedMult}x Mine`
                    }
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : owned
                          ? 'bg-slate-900/80 border-white/10 text-slate-200 hover:border-white/30'
                          : 'bg-slate-950/75 border-white/5 text-slate-400 hover:border-amber-400/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: w.badgeColor }} />
                    <span>{w.shortName}</span>
                    {!owned && (
                      <span className="font-mono-num text-[9px] text-amber-400">{w.costCoins}c</span>
                    )}
                  </button>
                );
              })}

              {WEAPONS[activeWeapon] && !WEAPONS[activeWeapon].classic && (
                <button
                  onClick={() => onOpenModal('weapons')}
                  title={`Equipped Gallery Weapon: ${WEAPONS[activeWeapon].name} · ${WEAPONS[activeWeapon].damage} DMG`}
                  className="px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 border bg-amber-500/25 border-amber-400 text-amber-100 whitespace-nowrap"
                >
                  <Swords
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: WEAPONS[activeWeapon].badgeColor }}
                  />
                  <span>{WEAPONS[activeWeapon].shortName}</span>
                </button>
              )}

              <button
                onClick={() => onOpenModal('weapons')}
                title="Open Weapon Gallery — Unlock 60+ Weapons (;)"
                className="px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 border bg-gradient-to-r from-amber-500/25 to-fuchsia-500/25 border-amber-400/60 text-amber-200 hover:brightness-110 whitespace-nowrap"
              >
                <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>
                  Armory ({unlockedWeapons.length}/{WEAPON_LIST.length})
                </span>
              </button>

              {onTameAnimal && (
                <button
                  onClick={onTameAnimal}
                  title="Tame looked-at or nearest animal (Right-Click or . key)"
                  className="px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border bg-pink-500/15 border-pink-400/50 text-pink-200 hover:bg-pink-500/25 whitespace-nowrap"
                >
                  <Heart className="w-3.5 h-3.5 fill-pink-400 text-pink-400 shrink-0" />
                  <span>
                    Tame{vitals.tamedCount ? ` (${vitals.tamedCount})` : ''}
                  </span>
                </button>
              )}
              {onCycleTransform && (
                <button
                  onClick={onCycleTransform}
                  title="Transform: Normal Avatar ↔ Hero Suit ↔ Hulk Form (Key F)"
                  className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 border whitespace-nowrap transition-colors ${
                    transformForm === 'hulk'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 hover:bg-emerald-500/35'
                      : transformForm === 'hero'
                        ? 'bg-violet-500/25 border-violet-400 text-violet-200 hover:bg-violet-500/35'
                        : 'bg-sky-500/15 border-sky-400/50 text-sky-200 hover:bg-sky-500/25'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {transformForm === 'hulk'
                      ? 'Hulk (F)'
                      : transformForm === 'hero'
                        ? 'Suit (F)'
                        : 'Normal (F)'}
                  </span>
                </button>
              )}
              {onTogglePetSummon && (
                <button
                  onClick={hasActivePet ? onTogglePetSummon : () => onOpenModal('pets')}
                  title="Summon / Dismiss Active Pet (Key G)"
                  className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border whitespace-nowrap transition-colors ${
                    petSummoned && hasActivePet
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-slate-800/80 border-white/15 text-slate-300 hover:border-emerald-400/50'
                  }`}
                >
                  <PawPrint className="w-3.5 h-3.5 shrink-0" />
                  <span>{hasActivePet ? (petSummoned ? 'Dismiss Pet (G)' : 'Summon Pet (G)') : 'Pets'}</span>
                </button>
              )}
              {onToggleVehicle && (
                <button
                  onClick={onToggleVehicle}
                  title="Ride / Exit Vehicle (Key E) — Star-Cycle & Garage"
                  className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border whitespace-nowrap transition-colors ${
                    vitals.inVehicleName
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 hover:bg-cyan-500/35'
                      : 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/25'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5 shrink-0" />
                  <span>{vitals.inVehicleName ? 'Exit (E)' : 'Ride (E)'}</span>
                </button>
              )}
              {onToggleShieldEquip && (
                <>
                  <button
                    onClick={onToggleShieldEquip}
                    title="Equip / Unequip Sentinel Star-Shield"
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border whitespace-nowrap transition-colors ${
                      shieldEquipped
                        ? 'bg-blue-600/35 border-red-400/70 text-white hover:bg-blue-600/50'
                        : 'bg-slate-800/80 border-white/15 text-slate-300 hover:border-blue-400/60'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5 shrink-0 text-blue-300" />
                    <span>{shieldEquipped ? 'Shield On' : 'Shield'}</span>
                  </button>
                  {shieldEquipped && onToggleShieldBlock && onThrowShield && (
                    <>
                      <button
                        onClick={onToggleShieldBlock}
                        title="Block incoming damage -80% (Key ')"
                        className={`px-2 py-1 rounded text-[10px] font-bold border whitespace-nowrap ${
                          vitals.shieldState === 'blocking'
                            ? 'bg-cyan-500 text-slate-950 border-white'
                            : 'bg-blue-950/80 border-blue-400/40 text-blue-200 hover:bg-blue-900'
                        }`}
                      >
                        Block (&apos;)
                      </button>
                      <button
                        onClick={onThrowShield}
                        title="Throw boomerang Star-Shield (Key /)"
                        className="px-2 py-1 rounded text-[10px] font-bold border bg-red-600/25 border-red-400/55 text-red-100 hover:bg-red-600/40 whitespace-nowrap"
                      >
                        Throw (/)
                      </button>
                    </>
                  )}
                </>
              )}
            </div>

            {/* Dedicated Infinity Stone Hotkey Bar (J K L O N M + 0 Snap) */}
            <div className="flex flex-wrap items-center justify-center gap-1 bg-[#0b101b]/92 border border-purple-500/35 rounded-lg px-2 py-1 shadow-lg">
              {INFINITY_STONES.map((st) => {
                const owned = profile.collectedStones.includes(st.id) || mode === 'creative';
                const cd = stoneCooldowns[st.id] || 0;
                return (
                  <button
                    key={st.id}
                    onClick={() => onActivateStone(st.id)}
                    title={
                      owned
                        ? `${st.name}: ${st.abilityName} (Key ${st.hotkey})`
                        : `Find ${st.name} at X=${st.shrineCoords.x}, Z=${st.shrineCoords.z} (Key ${st.hotkey})`
                    }
                    className={`relative px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 border transition-colors whitespace-nowrap overflow-hidden ${
                      owned
                        ? 'bg-slate-900/95 border-white/25 hover:border-white text-white'
                        : 'bg-slate-950/70 border-white/5 text-slate-500 hover:border-purple-400/40'
                    }`}
                  >
                    <span className="font-mono-num text-[9px] font-bold px-1 rounded bg-white/10 text-slate-200">
                      {st.hotkey}
                    </span>
                    <Gem
                      className="w-3 h-3 shrink-0"
                      style={{ color: owned ? st.color : '#475569' }}
                    />
                    <span className="hidden md:inline">{st.name.split(' ')[0]}</span>
                    {cd > 0 && (
                      <span className="absolute inset-0 bg-black/75 flex items-center justify-center font-mono-num text-[10px] font-bold text-white">
                        {cd.toFixed(1)}
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                onClick={onGauntletSnap}
                title={`Cosmic Convergence Snap (Key ${GAUNTLET_SNAP_KEY}) — Requires all 6 Stones`}
                className={`relative px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 border transition-colors whitespace-nowrap overflow-hidden ${
                  profile.collectedStones.length >= 6 || mode === 'creative'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 hover:bg-amber-500 hover:text-slate-950'
                    : 'bg-slate-950/70 border-white/10 text-slate-500'
                }`}
              >
                <span className="font-mono-num text-[9px] px-1 rounded bg-black/30">
                  {GAUNTLET_SNAP_KEY}
                </span>
                <Sparkles className="w-3 h-3" />
                <span>Snap</span>
                {snapCooldown > 0 && (
                  <span className="absolute inset-0 bg-black/75 flex items-center justify-center font-mono-num text-[10px] font-bold text-white">
                    {snapCooldown.toFixed(1)}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ALL UNLOCKED POWERS QUICK-EQUIP & CAST TRAY */}
        {!dockCollapsed && powersTrayOpen && (
          <div className="pointer-events-auto fixed bottom-40 left-1/2 -translate-x-1/2 z-30 w-[94vw] max-w-3xl bg-[#0b101b]/96 border border-amber-400/40 rounded-xl p-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-white/10">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Unlocked Powers ({profile.unlockedPowers.length}) — Click to Use or Equip to {POWER_SLOT_KEYS.join(' / ')}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setPowersTrayOpen(false);
                    onOpenModal('powers');
                  }}
                  className="text-[11px] text-cyan-300 hover:text-cyan-200 font-semibold"
                >
                  Unlock More (P)
                </button>
                <button
                  onClick={() => setPowersTrayOpen(false)}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
            </div>
            {profile.unlockedPowers.length === 0 ? (
              <div className="text-xs text-slate-400 py-3 text-center">
                No powers unlocked yet. Press <strong className="text-white">P</strong> or break blocks to unlock powers!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto custom-scroll pr-1">
                {profile.unlockedPowers.map((pid) => {
                  const p = POWERS[pid];
                  if (!p) return null;
                  const cd = powerCooldowns[pid] || 0;
                  const boundIdx = profile.equippedPowers.indexOf(pid);
                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/10"
                    >
                      <button
                        onClick={() => onActivatePowerById(pid)}
                        disabled={cd > 0}
                        className="flex items-center gap-2 min-w-0 text-left hover:opacity-90 disabled:opacity-50"
                        title={`Cast ${p.name} now`}
                      >
                        <Zap className="w-4 h-4 shrink-0" style={{ color: p.color }} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400">
                            {cd > 0 ? `CD ${cd.toFixed(1)}s` : `${p.energyCost} EN · Click to Use`}
                          </div>
                        </div>
                      </button>
                      <div className="flex flex-wrap items-center justify-end gap-0.5 shrink-0 max-w-[140px]">
                        {POWER_SLOT_KEYS.map((k, sIdx) => (
                          <button
                            key={k}
                            onClick={() => onEquipPower(sIdx, pid)}
                            title={`Equip ${p.name} to key ${k}`}
                            className={`w-5 h-5 rounded text-[9px] font-mono-num font-bold transition-colors ${
                              boundIdx === sIdx
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-slate-300'
                            }`}
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
