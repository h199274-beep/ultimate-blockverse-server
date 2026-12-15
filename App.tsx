import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type {
  AvatarAppearance,
  BossState,
  ChatMessage,
  Faction,
  GameMode,
  GraphicsQuality,
  InfinityStoneId,
  InventoryItem,
  OwnedPet,
  PetSpecies,
  PlayerProfile,
  PowerId,
  RoomInvite,
  ShieldState,
  SuitId,
  SuitTier,
  TeamScoreState,
  TransformForm,
  WeatherType,
  WorldMeta,
} from './shared/types.ts';
import {
  BLOCK_BED,
  BLOCK_BRICK,
  BLOCK_COBBLE,
  BLOCK_CRAFT_TABLE,
  BLOCK_GLASS,
  BLOCK_GLOWSTONE,
  BLOCK_GRASS,
  BLOCK_LAB_GLASS,
  BLOCK_PLANK,
  BLOCK_STONE,
  BLOCK_TITANIUM,
  BLOCK_TNT,
  BLOCK_TORCH,
  BLOCK_WOOD,
  getBlockCoinReward,
  type CraftingRecipe,
} from './game/blocks.ts';
import type { StructureBlueprint } from './game/blueprints.ts';
import { CHARACTER_MAP } from './game/characters.ts';
import { POWER_SLOT_KEYS, STONE_MAP } from './game/infinityStones.ts';
import { soundEngine } from './game/audio.ts';
import {
  ACHIEVEMENTS,
  MISSIONS,
  POWERS,
  SUITS,
  xpForNextLevel,
} from './game/powers.ts';
import { VoxelEngine } from './game/VoxelEngine.ts';
import { DEFAULT_AVATAR_APPEARANCE } from './game/playerModel.ts';
import { STARTER_VEHICLES, VEHICLES, type VehicleDef } from './game/vehicles.ts';
import { STARTER_WEAPONS, WEAPONS, type WeaponId } from './game/weapons.ts';
import {
  getCharacterSuitTier,
  getLevelReward,
  normalizeResources,
  SUIT_TIERS,
  VILLAIN_COMPANION_MAP,
} from './shared/progression.ts';
import {
  applyVillainMasteryXp,
  getEvilRank,
  getVillainMastery,
  VILLAIN_ACHIEVEMENT_MAP,
} from './shared/evilSystem.ts';
import {
  buyCharacterApi,
  claimChallengeApi,
  claimVillainMissionApi,
  createGuestSession,
  createWorld,
  dismissRoomInvite,
  fetchMyWorlds,
  fetchPublicWorlds,
  fetchRoomInvites,
  findWorldByCode,
  findWorldById,
  loadWorldSave,
  loginAccount,
  logoutAccount,
  recoverPassword,
  recruitVillainApi,
  registerAccount,
  restoreSession,
  saveProfileToServer,
  saveWorldProgress,
  toggleCompanionApi,
  upgradeSuitTierApi,
  upgradeVillainMasteryApi,
} from './services/api.ts';
import { MultiplayerClient } from './services/multiplayer.ts';
import { GameHUD } from './components/GameHUD.tsx';
import { MainMenu } from './components/MainMenu.tsx';
import { Modals, type ActiveModalType } from './components/Modals.tsx';

const DEFAULT_HOTBAR = [
  BLOCK_GRASS,
  BLOCK_STONE,
  BLOCK_WOOD,
  BLOCK_PLANK,
  BLOCK_COBBLE,
  BLOCK_BRICK,
  BLOCK_GLASS,
  0,
  0,
];

export interface PickupNotice {
  blockId: number;
  added: number;
  total: number;
  isNew: boolean;
  slottedAt: number | null;
  ts: number;
}

function createStarterInventory(): InventoryItem[] {
  return [
    { blockId: BLOCK_GRASS, count: 64 },
    { blockId: BLOCK_STONE, count: 32 },
    { blockId: BLOCK_WOOD, count: 32 },
    { blockId: BLOCK_PLANK, count: 32 },
    { blockId: BLOCK_COBBLE, count: 32 },
    { blockId: BLOCK_BRICK, count: 16 },
    { blockId: BLOCK_GLASS, count: 16 },
    { blockId: BLOCK_TORCH, count: 12 },
    { blockId: BLOCK_TNT, count: 6 },
    { blockId: BLOCK_CRAFT_TABLE, count: 2 },
    { blockId: BLOCK_BED, count: 1 },
    { blockId: BLOCK_GLOWSTONE, count: 8 },
    { blockId: BLOCK_LAB_GLASS, count: 8 },
    { blockId: BLOCK_TITANIUM, count: 8 },
  ];
}

function padPowerSlots(slots: (PowerId | null)[]): (PowerId | null)[] {
  const padded = [...slots];
  while (padded.length < POWER_SLOT_KEYS.length) {
    padded.push(null);
  }
  return padded.slice(0, POWER_SLOT_KEYS.length);
}

const SUIT_STONES_STORAGE_PREFIX = 'buiders_suit_stones_v1_';

function loadSuitStonesMap(
  profileId: string,
  activeSuit: SuitId,
  existingMap?: Partial<Record<SuitId, InfinityStoneId[]>>,
  fallbackStones: InfinityStoneId[] = []
): Partial<Record<SuitId, InfinityStoneId[]>> {
  let stored: Partial<Record<SuitId, InfinityStoneId[]>> = {};
  try {
    const raw = window.localStorage.getItem(`${SUIT_STONES_STORAGE_PREFIX}${profileId}`);
    if (raw) {
      stored = JSON.parse(raw) as Partial<Record<SuitId, InfinityStoneId[]>>;
    }
  } catch {
    // ignore storage access issues
  }
  const merged: Partial<Record<SuitId, InfinityStoneId[]>> = {
    ...(existingMap || {}),
    ...stored,
  };
  if (!merged[activeSuit] && fallbackStones.length > 0) {
    merged[activeSuit] = [...fallbackStones];
  }
  if (!merged[activeSuit]) {
    merged[activeSuit] = [];
  }
  return merged;
}

function persistSuitStonesMap(
  profileId: string,
  map: Partial<Record<SuitId, InfinityStoneId[]>>
) {
  try {
    window.localStorage.setItem(`${SUIT_STONES_STORAGE_PREFIX}${profileId}`, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function hydrateProfileArmourStones(raw: PlayerProfile): PlayerProfile {
  const suitStones = loadSuitStonesMap(
    raw.id,
    raw.activeSuit,
    raw.suitStones,
    raw.collectedStones || []
  );
  persistSuitStonesMap(raw.id, suitStones);
  return {
    ...raw,
    suitStones,
    collectedStones: [...(suitStones[raw.activeSuit] ?? [])],
  };
}

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [recoveryKeyBanner, setRecoveryKeyBanner] = useState<string | null>(null);
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [publicWorlds, setPublicWorlds] = useState<WorldMeta[]>([]);
  const [myWorlds, setMyWorlds] = useState<WorldMeta[]>([]);
  const [selectedMode, setSelectedMode] = useState<GameMode>('superhero');

  const [activeWorld, setActiveWorld] = useState<WorldMeta | null>(null);
  const [gameMode, setGameMode] = useState<GameMode>('superhero');
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [pendingJoin, setPendingJoin] = useState<{ world: WorldMeta; mode: GameMode } | null>(null);
  const [enemiesEnabled, setEnemiesEnabled] = useState(true);

  const [inventory, setInventory] = useState<InventoryItem[]>(createStarterInventory);
  const [hotbarBlocks, setHotbarBlocks] = useState<number[]>(DEFAULT_HOTBAR);
  const [hotbarIndex, setHotbarIndex] = useState(0);
  const [unlockedWeapons, setUnlockedWeapons] = useState<WeaponId[]>(STARTER_WEAPONS);
  const [activeWeapon, setActiveWeapon] = useState<WeaponId>('hand');
  const [foodCount, setFoodCount] = useState(6);
  const [debugOpen, setDebugOpen] = useState(false);
  const [levelUpBanner, setLevelUpBanner] = useState<{
    level: number;
    coins: number;
    summary: string;
  } | null>(null);
  const levelUpTimerRef = useRef<number | null>(null);
  const upgradeSeqRef = useRef(0);

  const [vitals, setVitals] = useState({
    health: 100,
    maxHealth: 100,
    energy: 100,
    maxEnergy: 100,
    hunger: 20,
    maxHunger: 20,
    oxygen: 10,
    maxOxygen: 10,
    underwater: false,
    armor: 30,
    shieldActive: false,
    isDead: false,
    deathReason: '',
    damageFlash: 0,
    timeOfDay: 0.28,
    dayCount: 1,
    facing: 'North (-Z)',
    entityCount: 0,
    isSprinting: false,
    isSneaking: false,
    respawnPointSet: false,
    x: 8,
    y: 24,
    z: 8,
    biome: 'forest',
    isFlying: true,
    targetBlockName: null as string | null,
    targetAnimalName: null as string | null | undefined,
    targetAnimalTamed: false as boolean | undefined,
    tamedCount: 0 as number | undefined,
    inVehicleName: null as string | null | undefined,
    inVehicleSpeed: 0 as number | undefined,
    nearVehicleName: null as string | null | undefined,
    transformForm: 'civilian' as TransformForm | undefined,
    shieldState: 'none' as ShieldState | undefined,
    pointerLocked: false,
  });

  // Realistic Avatar, Transformation, Removable Pets, Vehicles & Star-Shield
  const [avatarAppearance, setAvatarAppearance] = useState<AvatarAppearance>(
    () => ({ ...DEFAULT_AVATAR_APPEARANCE })
  );
  const [transformForm, setTransformForm] = useState<TransformForm>('civilian');
  const [ownedPets, setOwnedPets] = useState<OwnedPet[]>([]);
  const [activePetId, setActivePetId] = useState<string | null>(null);
  const [petSummoned, setPetSummoned] = useState(false);
  const [unlockedVehicles, setUnlockedVehicles] = useState<string[]>(() => [...STARTER_VEHICLES]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('star_cycle');
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [shieldEquipped, setShieldEquipped] = useState(false);

  const avatarAppearanceRef = useRef(avatarAppearance);
  const transformFormRef = useRef(transformForm);
  const ownedPetsRef = useRef(ownedPets);
  const activePetIdRef = useRef(activePetId);
  const petSummonedRef = useRef(petSummoned);
  const selectedVehicleIdRef = useRef(selectedVehicleId);
  const shieldEquippedRef = useRef(shieldEquipped);
  const extrasHydratedForRef = useRef<string | null>(null);

  useEffect(() => {
    avatarAppearanceRef.current = avatarAppearance;
    transformFormRef.current = transformForm;
    ownedPetsRef.current = ownedPets;
    activePetIdRef.current = activePetId;
    petSummonedRef.current = petSummoned;
    selectedVehicleIdRef.current = selectedVehicleId;
    shieldEquippedRef.current = shieldEquipped;
  }, [
    avatarAppearance,
    transformForm,
    ownedPets,
    activePetId,
    petSummoned,
    selectedVehicleId,
    shieldEquipped,
  ]);

  const [activeBoss, setActiveBoss] = useState<BossState | null>(null);
  const [teamScore, setTeamScore] = useState<TeamScoreState | null>(null);
  const [powerCooldowns, setPowerCooldowns] = useState<Partial<Record<PowerId, number>>>({});
  const [stoneCooldowns, setStoneCooldowns] = useState<Partial<Record<InfinityStoneId, number>>>({});
  const [snapCooldown, setSnapCooldown] = useState(0);
  const [callout, setCallout] = useState<{ text: string; color: string } | null>(null);
  const [savingToast, setSavingToast] = useState<string | null>(null);
  const [pickupFeed, setPickupFeed] = useState<PickupNotice[]>([]);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [contextLost, setContextLost] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [settings, setSettings] = useState({
    renderDistance: 3,
    weather: 'clear' as WeatherType,
    timeOfDay: 0.28,
    soundEnabled: true,
    touchControls:
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0),
    thirdPerson: false,
    graphicsQuality: 'high' as GraphicsQuality,
  });

  // Load persisted avatar, pets, vehicles, shield & graphics per profile
  useEffect(() => {
    if (!profile?.id) return;
    if (extrasHydratedForRef.current === profile.id) return;
    extrasHydratedForRef.current = profile.id;
    try {
      const raw = window.localStorage.getItem(`buiders_extras_v1_${profile.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          avatarAppearance?: AvatarAppearance;
          transformForm?: TransformForm;
          ownedPets?: OwnedPet[];
          activePetId?: string | null;
          petSummoned?: boolean;
          unlockedVehicles?: string[];
          selectedVehicleId?: string;
          shieldEquipped?: boolean;
          graphicsQuality?: GraphicsQuality;
        };
        if (parsed.avatarAppearance) {
          setAvatarAppearance({ ...DEFAULT_AVATAR_APPEARANCE, ...parsed.avatarAppearance });
        }
        if (
          parsed.transformForm === 'hulk' &&
          profile.unlockedCharacters.includes('hulk')
        ) {
          setTransformForm('hulk');
        } else if (
          parsed.transformForm === 'hero' &&
          profile.unlockedCharacters.length > 0 &&
          profile.activeCharacterId &&
          profile.unlockedCharacters.includes(profile.activeCharacterId)
        ) {
          setTransformForm('hero');
        } else {
          setTransformForm('civilian');
        }
        if (Array.isArray(parsed.ownedPets)) {
          const cleanPets = parsed.ownedPets.filter(
            (p) =>
              p &&
              (p.species === 'wolf' ||
                p.species === 'sheep' ||
                p.species === 'pig' ||
                p.species === 'chicken')
          );
          setOwnedPets(cleanPets);
        }
        if (parsed.activePetId !== undefined) setActivePetId(parsed.activePetId);
        if (typeof parsed.petSummoned === 'boolean') setPetSummoned(parsed.petSummoned);
        if (Array.isArray(parsed.unlockedVehicles)) {
          setUnlockedVehicles(Array.from(new Set([...STARTER_VEHICLES, ...parsed.unlockedVehicles])));
        }
        if (typeof parsed.selectedVehicleId === 'string' && VEHICLES[parsed.selectedVehicleId]) {
          setSelectedVehicleId(parsed.selectedVehicleId);
        }
        if (typeof parsed.shieldEquipped === 'boolean') setShieldEquipped(parsed.shieldEquipped);
        if (
          parsed.graphicsQuality === 'low' ||
          parsed.graphicsQuality === 'medium' ||
          parsed.graphicsQuality === 'high'
        ) {
          setSettings((s) => ({ ...s, graphicsQuality: parsed.graphicsQuality! }));
        }
      }
    } catch {
      // ignore corrupt storage
    }
  }, [profile?.id]);

  // Persist avatar, pets, vehicles, shield & graphics per profile
  useEffect(() => {
    if (!profile?.id || extrasHydratedForRef.current !== profile.id) return;
    try {
      window.localStorage.setItem(
        `buiders_extras_v1_${profile.id}`,
        JSON.stringify({
          avatarAppearance,
          transformForm,
          ownedPets,
          activePetId,
          petSummoned,
          unlockedVehicles,
          selectedVehicleId,
          shieldEquipped,
          graphicsQuality: settings.graphicsQuality,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    profile?.id,
    avatarAppearance,
    transformForm,
    ownedPets,
    activePetId,
    petSummoned,
    unlockedVehicles,
    selectedVehicleId,
    shieldEquipped,
    settings.graphicsQuality,
  ]);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VoxelEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  const inventoryRef = useRef<InventoryItem[]>(inventory);
  const gameModeRef = useRef<GameMode>(gameMode);
  const hotbarBlocksRef = useRef<number[]>(hotbarBlocks);
  const hotbarIndexRef = useRef<number>(hotbarIndex);
  const activeWorldRef = useRef<WorldMeta | null>(activeWorld);
  const foodCountRef = useRef<number>(foodCount);
  const stoneCooldownsRef = useRef(stoneCooldowns);
  const snapCooldownRef = useRef(snapCooldown);
  const powerCooldownsRef = useRef(powerCooldowns);
  const enemiesEnabledRef = useRef(enemiesEnabled);

  profileRef.current = profile;
  inventoryRef.current = inventory;
  gameModeRef.current = gameMode;
  hotbarBlocksRef.current = hotbarBlocks;
  hotbarIndexRef.current = hotbarIndex;
  activeWorldRef.current = activeWorld;
  foodCountRef.current = foodCount;
  stoneCooldownsRef.current = stoneCooldowns;
  snapCooldownRef.current = snapCooldown;
  powerCooldownsRef.current = powerCooldowns;
  enemiesEnabledRef.current = enemiesEnabled;

  const remotePlayerIdsRef = useRef<Set<string>>(new Set());

  const refreshWorlds = useCallback(async () => {
    try {
      const pub = await fetchPublicWorlds();
      setPublicWorlds(pub);
      if (profileRef.current) {
        const [mine, pendingInvites] = await Promise.all([
          fetchMyWorlds().catch(() => []),
          fetchRoomInvites().catch(() => []),
        ]);
        setMyWorlds(mine);
        setInvites(pendingInvites);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const restored = await restoreSession();
        if (!cancelled && restored) {
          const hydrated = hydrateProfileArmourStones(restored.profile);
          setProfile(hydrated);
          profileRef.current = hydrated;
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
          refreshWorlds();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshWorlds]);

  useEffect(() => {
    const baseTitle = 'THE ULTIMATE BLOCKVERSE .io – Ultimate Blockverse 3D Game';
    if (activeModal) {
      const modalLabels: Record<string, string> = {
        inventory: 'Inventory & Crafting',
        powers: 'Superpowers',
        weapons: 'Weapon Gallery (66 Weapons)',
        characters: 'Heroes & Villains',
        gauntlet: 'Infinity Gauntlet',
        avatar: 'Avatar & Star-Shield',
        vehicles: 'Vehicle Garage',
        pets: 'Pet Companions',
        level: 'Player Level & XP',
        workshop: 'Suit Upgrade Workshop',
        villains: 'Villain Recruitment Shop',
        villain_hq: 'Villain HQ & Evil Arena',
        missions: 'Missions & Achievements',
        friends: 'Friends & Multiplayer',
        customize: 'Armour & Suits',
        settings: 'Settings',
      };
      document.title = `${modalLabels[activeModal] || 'Menu'} | THE ULTIMATE BLOCKVERSE .io`;
    } else if (activeWorld) {
      document.title = `${activeWorld.name} | THE ULTIMATE BLOCKVERSE .io`;
    } else {
      document.title = baseTitle;
    }
  }, [activeWorld, activeModal]);

  // Persist unlocked gallery weapons per player
  useEffect(() => {
    if (!profile?.id) return;
    try {
      const raw = localStorage.getItem(`buiders_unlocked_weapons_v1_${profile.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const merged = Array.from(
            new Set([
              ...STARTER_WEAPONS,
              ...parsed.filter((id): id is WeaponId => typeof id === 'string' && Boolean(WEAPONS[id])),
            ])
          );
          setUnlockedWeapons(merged);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setUnlockedWeapons(STARTER_WEAPONS);
  }, [profile?.id]);

  useEffect(() => {
    const syncFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  useEffect(() => {
    if (pickupFeed.length === 0) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setPickupFeed((prev) => prev.filter((item) => now - item.ts < 3400));
    }, 400);
    return () => window.clearInterval(id);
  }, [pickupFeed.length]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        await document.documentElement.requestFullscreen?.();
      }
    } catch {
      setSavingToast('Open in a full browser tab to enable OS fullscreen');
      window.setTimeout(() => setSavingToast(null), 2600);
    }
  }, []);

  const showCallout = useCallback((text: string, color: string) => {
    setCallout({ text, color });
    window.setTimeout(() => {
      setCallout((cur) => (cur?.text === text ? null : cur));
    }, 1800);
  }, []);

  const syncProfilePatch = useCallback((next: PlayerProfile) => {
    const suitStones = next.suitStones
      ? { ...next.suitStones }
      : loadSuitStonesMap(next.id, next.activeSuit, undefined, next.collectedStones);
    persistSuitStonesMap(next.id, suitStones);
    const normalized: PlayerProfile = {
      ...next,
      suitStones,
      collectedStones: [...(suitStones[next.activeSuit] ?? next.collectedStones)],
    };
    setProfile(normalized);
    profileRef.current = normalized;
    saveProfileToServer({
      email: normalized.email,
      avatarId: normalized.avatarId,
      avatarColor: normalized.avatarColor,
      avatarUrl: normalized.avatarUrl,
      xp: normalized.xp,
      level: normalized.level,
      coins: normalized.coins,
      faction: normalized.faction,
      activeCharacterId: normalized.activeCharacterId,
      unlockedCharacters: normalized.unlockedCharacters,
      activeSuit: normalized.activeSuit,
      unlockedSuits: normalized.unlockedSuits,
      unlockedPowers: normalized.unlockedPowers,
      powerLevels: normalized.powerLevels,
      equippedPowers: padPowerSlots(normalized.equippedPowers),
      collectedStones: normalized.collectedStones,
      suitStones: normalized.suitStones,
      resources: normalized.resources,
      claimedLevelRewards: normalized.claimedLevelRewards,
      activeCompanions: normalized.activeCompanions,
      evilReputation: normalized.evilReputation,
      villainLevels: normalized.villainLevels,
      completedVillainMissions: normalized.completedVillainMissions,
      unlockedVillainAchievements: normalized.unlockedVillainAchievements,
      completedMissions: normalized.completedMissions,
      achievements: normalized.achievements,
      stats: normalized.stats,
    }).catch(() => {});
  }, []);

  const triggerLevelUpBanner = useCallback((level: number, coins: number, summary: string) => {
    setLevelUpBanner({ level, coins, summary });
    if (levelUpTimerRef.current) {
      window.clearTimeout(levelUpTimerRef.current);
    }
    levelUpTimerRef.current = window.setTimeout(() => {
      setLevelUpBanner(null);
      levelUpTimerRef.current = null;
    }, 4200);
  }, []);

  const applyProgression = useCallback(
    (mutate: (p: PlayerProfile) => void) => {
      const cur = profileRef.current;
      if (!cur) return;
      const clonedSuitStones: Partial<Record<SuitId, InfinityStoneId[]>> = {};
      if (cur.suitStones) {
        for (const [k, arr] of Object.entries(cur.suitStones)) {
          if (arr) clonedSuitStones[k as SuitId] = [...arr];
        }
      } else {
        clonedSuitStones[cur.activeSuit] = [...cur.collectedStones];
      }
      const prevXp = cur.xp;
      const next: PlayerProfile = {
        ...cur,
        unlockedCharacters: [...cur.unlockedCharacters],
        unlockedSuits: [...cur.unlockedSuits],
        unlockedPowers: [...cur.unlockedPowers],
        powerLevels: { ...cur.powerLevels },
        equippedPowers: padPowerSlots(cur.equippedPowers),
        collectedStones: [...(clonedSuitStones[cur.activeSuit] ?? cur.collectedStones)],
        suitStones: clonedSuitStones,
        suitTiers: { ...(cur.suitTiers || {}) },
        villainLevels: { ...(cur.villainLevels || {}) },
        resources: normalizeResources(cur.resources),
        recruitedVillains: [...(cur.recruitedVillains || [])],
        activeCompanions: [...(cur.activeCompanions || [])],
        claimedLevelRewards: [...(cur.claimedLevelRewards || [])],
        claimedChallenges: [...(cur.claimedChallenges || [])],
        completedVillainMissions: [...(cur.completedVillainMissions || [])],
        unlockedVillainAchievements: [...(cur.unlockedVillainAchievements || [])],
        transactions: [...(cur.transactions || [])],
        completedMissions: [...cur.completedMissions],
        achievements: [...cur.achievements],
        friends: [...cur.friends],
        stats: { ...cur.stats },
      };

      mutate(next);

      const xpDelta = Math.max(0, next.xp - prevXp);
      if (xpDelta > 0) {
        next.stats.totalXpEarned = (next.stats.totalXpEarned || 0) + xpDelta;
      }

      let totalLvCoins = 0;
      let totalAlloy = 0;
      let totalCores = 0;
      let totalShards = 0;
      let leveled = false;
      while (next.xp >= xpForNextLevel(next.level)) {
        next.xp -= xpForNextLevel(next.level);
        next.level += 1;
        leveled = true;
        if (!next.claimedLevelRewards!.includes(next.level)) {
          next.claimedLevelRewards!.push(next.level);
          const rw = getLevelReward(next.level);
          next.coins += rw.coins;
          next.resources!.alloy += rw.resources.alloy;
          next.resources!.energyCore += rw.resources.energyCore;
          next.resources!.cosmicShard += rw.resources.cosmicShard;
          totalLvCoins += rw.coins;
          totalAlloy += rw.resources.alloy;
          totalCores += rw.resources.energyCore;
          totalShards += rw.resources.cosmicShard;
          next.transactions!.unshift({
            id: `tx-lv-${next.level}-${Date.now()}`,
            type: 'level_reward',
            label: `Reached Level ${next.level}${rw.title ? ` (${rw.title})` : ''}`,
            coinsDelta: rw.coins,
            timestamp: Date.now(),
          });
          if (next.transactions!.length > 60) next.transactions!.length = 60;
        }
      }

      if (leveled) {
        const resParts: string[] = [];
        if (totalAlloy > 0) resParts.push(`+${totalAlloy} Alloy`);
        if (totalCores > 0) resParts.push(`+${totalCores} Core`);
        if (totalShards > 0) resParts.push(`+${totalShards} Shard`);
        const summary = resParts.length > 0 ? resParts.join(' · ') : 'Rank Bonus Unlocked';
        showCallout(
          `LEVEL ${next.level}! +${totalLvCoins} COINS${resParts.length ? ` (${summary})` : ''}`,
          '#fbbf24'
        );
        triggerLevelUpBanner(next.level, totalLvCoins, summary);
        engineRef.current?.playLevelUpVfx(next.level);
        soundEngine.playUnlock();
      }

      for (const m of MISSIONS) {
        if (next.completedMissions.includes(m.id)) continue;
        let met = false;
        if (
          m.targetType === 'place' &&
          next.stats.blocksPlaced + next.stats.blocksBroken >= m.targetCount
        ) {
          met = true;
        } else if (m.targetType === 'break' && next.stats.blocksBroken >= m.targetCount) {
          met = true;
        } else if (m.targetType === 'power' && next.stats.powersUsed >= m.targetCount) {
          met = true;
        } else if (m.targetType === 'base' && next.stats.basesDiscovered >= m.targetCount) {
          met = true;
        } else if (m.targetType === 'boss' && next.stats.bossesDefeated >= m.targetCount) {
          met = true;
        } else if (m.targetType === 'stone' && next.collectedStones.length >= m.targetCount) {
          met = true;
        }

        if (met) {
          next.completedMissions.push(m.id);
          next.xp += m.rewardXp;
          next.coins += m.rewardCoins;
          if (m.rewardPower && !next.unlockedPowers.includes(m.rewardPower)) {
            next.unlockedPowers.push(m.rewardPower);
            next.powerLevels[m.rewardPower] = 1;
            const emptyIdx = next.equippedPowers.findIndex((x) => x === null);
            if (emptyIdx !== -1) {
              next.equippedPowers[emptyIdx] = m.rewardPower;
            }
            engineRef.current?.triggerHeroTransformEffect(POWERS[m.rewardPower].accentHex);
            showCallout(
              `UNLOCKED ${POWERS[m.rewardPower].name.toUpperCase()}!`,
              POWERS[m.rewardPower].color
            );
          } else if (m.rewardCharacterId && !next.unlockedCharacters.includes(m.rewardCharacterId)) {
            next.unlockedCharacters.push(m.rewardCharacterId);
            const rc = CHARACTER_MAP[m.rewardCharacterId];
            showCallout(`SECRET UNLOCK: ${(rc?.name || m.rewardCharacterId).toUpperCase()}!`, '#facc15');
            soundEngine.playUnlock();
          } else {
            showCallout(`MISSION COMPLETE: ${m.title.toUpperCase()}!`, '#10b981');
          }
        }
      }

      const grantAch = (id: string) => {
        if (next.achievements.includes(id)) return;
        const def = ACHIEVEMENTS.find((a) => a.id === id);
        if (!def) return;
        next.achievements.push(id);
        next.coins += def.rewardCoins;
      };

      if (next.unlockedPowers.length >= 1) grantAch('ach-first-power');
      if (next.unlockedPowers.length >= 6) grantAch('ach-half-powers');
      if (next.stats.blocksPlaced >= 50) grantAch('ach-master-builder');
      if (next.stats.basesDiscovered >= 1) grantAch('ach-lab-finder');
      if (next.collectedStones.length >= 6) grantAch('ach-gauntlet');
      if (next.stats.bossesDefeated >= 1) grantAch('ach-boss-victor');

      syncProfilePatch(next);
    },
    [showCallout, syncProfilePatch]
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPowerCooldowns((prev) => {
        let changed = false;
        const next: Partial<Record<PowerId, number>> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (typeof v === 'number' && v > 0.1) {
            next[k as PowerId] = Number((v - 0.1).toFixed(1));
            changed = true;
          } else if (v) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setStoneCooldowns((prev) => {
        let changed = false;
        const next: Partial<Record<InfinityStoneId, number>> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (typeof v === 'number' && v > 0.1) {
            next[k as InfinityStoneId] = Number((v - 0.1).toFixed(1));
            changed = true;
          } else if (v) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setSnapCooldown((prev) => (prev > 0.1 ? Number((prev - 0.1).toFixed(1)) : 0));
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const activatePowerById = useCallback(
    (powerId: PowerId) => {
      const p = profileRef.current;
      const eng = engineRef.current;
      if (!p || !eng || eng.isDead) return;
      if (!p.unlockedPowers.includes(powerId)) return;

      const cd = powerCooldownsRef.current[powerId] || 0;
      if (cd > 0) return;

      const lv = p.powerLevels[powerId] || 1;
      const ok = eng.activatePower(powerId, lv);
      if (!ok) return;

      const def = POWERS[powerId];
      const tierCdMult =
        transformFormRef.current !== 'civilian' &&
        p.activeCharacterId &&
        p.unlockedCharacters.includes(p.activeCharacterId)
          ? SUIT_TIERS[getCharacterSuitTier(p, p.activeCharacterId)].cooldownMult
          : 1;
      const finalCd = Math.max(0.5, def.cooldown * (1 - (lv - 1) * 0.12) * tierCdMult);
      setPowerCooldowns((prev) => ({ ...prev, [powerId]: finalCd }));

      if (gameModeRef.current === 'team_missions') {
        mpRef.current?.sendTeamMission(1);
      }

      applyProgression((np) => {
        np.stats.powersUsed += 1;
        np.xp += 12;
        const activeChar = CHARACTER_MAP[np.activeCharacterId];
        if (transformFormRef.current !== 'civilian' && activeChar?.faction === 'villain') {
          np.stats.evilActions = (np.stats.evilActions || 0) + 1;
          np.evilReputation = (np.evilReputation || 0) + 5;
          const prevMastery = getVillainMastery(np, activeChar.id);
          const { next: nextMastery, leveledUpTo } = applyVillainMasteryXp(prevMastery, 18);
          np.villainLevels = { ...(np.villainLevels || {}), [activeChar.id]: nextMastery };
          if (leveledUpTo.length > 0) {
            showCallout(
              `${activeChar.name.toUpperCase()} MASTERY LV.${leveledUpTo[leveledUpTo.length - 1]}!`,
              '#c084fc'
            );
          }
        }
      });
    },
    [applyProgression, showCallout]
  );

  const activatePowerSlot = useCallback(
    (slotIdx: number) => {
      const p = profileRef.current;
      if (!p) return;
      const powerId = p.equippedPowers[slotIdx];
      if (!powerId) return;
      activatePowerById(powerId);
    },
    [activatePowerById]
  );

  const activateStoneById = useCallback(
    (stoneId: InfinityStoneId) => {
      const p = profileRef.current;
      const eng = engineRef.current;
      const def = STONE_MAP[stoneId];
      if (!p || !eng || !def || eng.isDead) return;
      const owned = p.collectedStones.includes(stoneId) || gameModeRef.current === 'creative';
      if (!owned) {
        showCallout(
          `FIND ${def.name.toUpperCase()} AT X=${def.shrineCoords.x}, Z=${def.shrineCoords.z}`,
          def.color
        );
        return;
      }
      const cd = stoneCooldownsRef.current[stoneId] || 0;
      if (cd > 0) return;
      eng.activateInfinityStone(stoneId);
      setStoneCooldowns((prev) => ({ ...prev, [stoneId]: def.cooldown }));
    },
    [showCallout]
  );

  const triggerGauntletSnap = useCallback(() => {
    const p = profileRef.current;
    const eng = engineRef.current;
    if (!p || !eng || eng.isDead) return;
    if (p.collectedStones.length < 6 && gameModeRef.current !== 'creative') {
      showCallout(`NEED ALL 6 STONES (${p.collectedStones.length}/6) FOR SNAP!`, '#a855f7');
      return;
    }
    if (snapCooldownRef.current > 0) return;
    eng.activatePower('gauntlet_snap', 5);
    setSnapCooldown(12);
  }, [showCallout]);

  const handleEatFood = useCallback(() => {
    const eng = engineRef.current;
    if (!eng || eng.isDead) return;
    if (gameModeRef.current !== 'creative' && foodCountRef.current <= 0) {
      showCallout('NO FOOD! HUNT ANIMALS OR BREAK LEAVES', '#f59e0b');
      return;
    }
    const ate = eng.eatFood(6, 22);
    if (ate && gameModeRef.current !== 'creative') {
      setFoodCount((c) => Math.max(0, c - 1));
    }
  }, [showCallout]);

  useEffect(() => {
    if (!activeWorld || !profileRef.current || !canvasMountRef.current) return;

    const container = canvasMountRef.current;
    const currentProfile = profileRef.current;
    const modeForWorld = gameModeRef.current;

    remotePlayerIdsRef.current.clear();
    const mp = new MultiplayerClient({
      onWorldInit: ({ deltas, players, chat, teamScore: ts }) => {
        setChatMessages(chat);
        remotePlayerIdsRef.current = new Set(players.map((p) => p.id));
        setOnlineCount(remotePlayerIdsRef.current.size + 1);
        if (ts) setTeamScore(ts);
        engineRef.current?.applyRemoteDeltas(deltas);
        for (const rp of players) {
          engineRef.current?.upsertRemotePlayer(rp);
        }
      },
      onPlayerJoined: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
        remotePlayerIdsRef.current.add(player.id);
        setOnlineCount(remotePlayerIdsRef.current.size + 1);
      },
      onPlayerMoved: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
        if (!remotePlayerIdsRef.current.has(player.id)) {
          remotePlayerIdsRef.current.add(player.id);
          setOnlineCount(remotePlayerIdsRef.current.size + 1);
        }
      },
      onPlayerLeft: (playerId) => {
        engineRef.current?.removeRemotePlayer(playerId);
        remotePlayerIdsRef.current.delete(playerId);
        setOnlineCount(remotePlayerIdsRef.current.size + 1);
      },
      onBlockUpdated: (x, y, z, b) => {
        engineRef.current?.setBlockAndMesh(x, y, z, b, false);
      },
      onPowerFx: (_actorId, powerId, origin, target) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.vfx.triggerRemotePowerFx(
          powerId,
          new THREE.Vector3(origin[0], origin[1], origin[2]),
          new THREE.Vector3(target[0], target[1], target[2])
        );
      },
      onPvpDamaged: (attackerName, damage) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.applyDamage(damage, `Defeated by ${attackerName}`);
        showCallout(`HIT BY ${attackerName.toUpperCase()} (-${damage})`, '#ef4444');
      },
      onTeamState: (score) => {
        setTeamScore(score);
      },
      onChatMessage: (msg) => {
        setChatMessages((prev) =>
          prev.some((existing) => existing.id === msg.id) ? prev : [...prev.slice(-59), msg]
        );
      },
      onRoomInvite: (invite) => {
        setInvites((prev) => [invite, ...prev.filter((i) => i.id !== invite.id)]);
        showCallout(
          `INVITE FROM ${invite.fromUsername.toUpperCase()}: ${invite.worldName.toUpperCase()}`,
          '#38bdf8'
        );
      },
      onServerError: (message) => {
        setSavingToast(message);
        window.setTimeout(() => setSavingToast(null), 3200);
      },
      onConnectionChange: (connected) => {
        setWsConnected(connected);
      },
    });
    mpRef.current = mp;

    const engine = new VoxelEngine(
      container,
      activeWorld.seed,
      activeWorld.theme || 'futuristic_city',
      modeForWorld,
      currentProfile.activeSuit,
      currentProfile.activeCharacterId,
      currentProfile.collectedStones,
      {
        onBlockBroken: (blockId) => {
          const prevInv = inventoryRef.current;
          const prevEntry = prevInv.find((item) => item.blockId === blockId);
          const isNewMaterial = !prevEntry || prevEntry.count === 0;
          const newTotal = (prevEntry?.count ?? 0) + 1;

          setInventory((prev) => {
            const idx = prev.findIndex((item) => item.blockId === blockId);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = { ...copy[idx], count: copy[idx].count + 1 };
              return copy;
            }
            return [...prev, { blockId, count: 1 }];
          });

          // Minecraft-style auto-slot: put newly collected materials straight onto the hotbar
          let slottedAt: number | null = null;
          const currentBar = hotbarBlocksRef.current;
          if (!currentBar.includes(blockId)) {
            const emptyIdx = currentBar.findIndex((id) => id === 0);
            const depletedIdx =
              emptyIdx !== -1
                ? emptyIdx
                : gameModeRef.current !== 'creative'
                  ? currentBar.findIndex(
                      (id) => (prevInv.find((it) => it.blockId === id)?.count ?? 0) === 0
                    )
                  : -1;
            if (depletedIdx !== -1) {
              slottedAt = depletedIdx;
              const nextBar = [...currentBar];
              nextBar[depletedIdx] = blockId;
              hotbarBlocksRef.current = nextBar;
              setHotbarBlocks(nextBar);
              if (depletedIdx === hotbarIndexRef.current && engineRef.current) {
                engineRef.current.selectedBlockId = blockId;
              }
            }
          }

          const now = Date.now();
          setPickupFeed((prev) => {
            const existingIdx = prev.findIndex((p) => p.blockId === blockId);
            if (existingIdx >= 0) {
              const copy = [...prev];
              const existing = copy[existingIdx];
              copy.splice(existingIdx, 1);
              copy.unshift({
                ...existing,
                added: existing.added + 1,
                total: newTotal,
                slottedAt: existing.slottedAt ?? slottedAt,
                ts: now,
              });
              return copy.slice(0, 4);
            }
            return [
              { blockId, added: 1, total: newTotal, isNew: isNewMaterial, slottedAt, ts: now },
              ...prev,
            ].slice(0, 4);
          });

          const reward = getBlockCoinReward(blockId);
          const hiddenStash =
            !reward.isTreasure && Math.random() < 0.25
              ? 25 + Math.floor(Math.random() * 51)
              : 0;
          const totalCoins = reward.coins + hiddenStash;

          if (reward.isTreasure) {
            soundEngine.playUnlock();
            showCallout(`${reward.label.toUpperCase()}! +${totalCoins} COINS`, '#fbbf24');
          } else if (hiddenStash > 0) {
            soundEngine.playUnlock();
            showCallout(`BURIED STASH! +${totalCoins} COINS`, '#facc15');
          }

          applyProgression((np) => {
            np.stats.blocksBroken += 1;
            np.xp += reward.isTreasure ? 25 : 8;
            np.coins += totalCoins;
            const res = normalizeResources(np.resources);
            if (np.stats.blocksBroken % 3 === 0) {
              res.alloy += 1;
            }
            if (reward.isTreasure && Math.random() < 0.35) {
              res.cosmicShard += 1;
            }
            np.resources = res;
          });
        },
        onBlockPlaced: (blockId) => {
          setInventory((prev) =>
            prev
              .map((item) =>
                item.blockId === blockId ? { ...item, count: Math.max(0, item.count - 1) } : item
              )
              .filter((item) => item.count > 0)
          );
          if (gameModeRef.current === 'team_missions') {
            mpRef.current?.sendTeamMission(1);
          }
          applyProgression((np) => {
            np.stats.blocksPlaced += 1;
            np.xp += 6;
          });
        },
        onRemoteBlockSync: (x, y, z, b) => {
          mpRef.current?.sendBlockUpdate(x, y, z, b);
        },
        onPlayerMoveSync: (st) => {
          const curP = profileRef.current;
          const activeChar =
            curP?.activeCharacterId && curP.unlockedCharacters.includes(curP.activeCharacterId)
              ? curP.activeCharacterId
              : '';
          const charDef = activeChar ? CHARACTER_MAP[activeChar] : undefined;
          const evilMode = Boolean(
            curP && transformFormRef.current !== 'civilian' && charDef?.faction === 'villain'
          );
          const evilRankLevel = curP ? getEvilRank(curP.evilReputation || 0).rank : 1;
          mpRef.current?.sendMove({
            ...st,
            suitId: curP?.activeSuit || 'rookie',
            characterId: activeChar,
            faction: curP?.faction || 'hero',
            playerLevel: curP?.level || 1,
            suitTier: activeChar && curP ? getCharacterSuitTier(curP, activeChar) : 1,
            upgradeSeq: upgradeSeqRef.current,
            activeCompanions: curP?.activeCompanions || [],
            evilMode,
            evilRankLevel,
          });
        },
        onPowerFxSync: (powerId, origin, target) => {
          mpRef.current?.sendPowerFx(powerId, origin, target);
        },
        onBaseDiscovered: (base) => {
          showCallout(`DISCOVERED: ${base.name.toUpperCase()}!`, '#fbbf24');
          applyProgression((np) => {
            np.stats.basesDiscovered += 1;
            np.xp += 100;
            np.coins += 120;
          });
        },
        onStoneCollected: (stoneId) => {
          const st = STONE_MAP[stoneId];
          const suitName =
            SUITS[profileRef.current?.activeSuit || 'rookie']?.name || 'Current Armour';
          showCallout(`CLAIMED ${st.name.toUpperCase()} (${suitName.toUpperCase()})!`, st.color);
          soundEngine.playUnlock();
          applyProgression((np) => {
            const map = np.suitStones || {};
            const currentArmourStones = [...(map[np.activeSuit] ?? np.collectedStones)];
            if (!currentArmourStones.includes(stoneId)) {
              currentArmourStones.push(stoneId);
              map[np.activeSuit] = currentArmourStones;
              np.suitStones = map;
              np.collectedStones = currentArmourStones;
              const uniqueTotal = new Set(Object.values(map).flat()).size;
              np.stats.stonesCollected = Math.max(np.stats.stonesCollected, uniqueTotal);
              np.xp += 180;
              np.coins += 200;
            }
          });
        },
        onBossUpdate: (boss) => {
          setActiveBoss(boss);
        },
        onBossDefeated: (bossName) => {
          showCallout(`DEFEATED ${bossName.toUpperCase()}! +400 COINS`, '#facc15');
          soundEngine.playUnlock();
          if (gameModeRef.current === 'team_missions') {
            mpRef.current?.sendTeamMission(10);
          }
          applyProgression((np) => {
            np.stats.bossesDefeated += 1;
            np.xp += 350;
            np.coins += 400;
            const res = normalizeResources(np.resources);
            res.alloy += 6;
            res.energyCore += 3;
            res.cosmicShard += 2;
            np.resources = res;
          });
        },
        onEntityDefeated: ({ kind, name, xp, coins, healed }) => {
          const healNote = healed > 0 ? ` · +${healed} HP` : '';
          const foodNote = kind === 'animal' ? ' · +2 Food' : '';
          if (kind === 'animal') {
            setFoodCount((c) => c + 2);
          }
          showCallout(
            `${kind === 'villain' ? 'DEFEATED' : 'HUNTED'} ${name.toUpperCase()}! +${coins}c${healNote}${foodNote}`,
            kind === 'villain' ? '#f43f5e' : '#4ade80'
          );
          if (kind === 'villain' && gameModeRef.current === 'team_missions') {
            mpRef.current?.sendTeamMission(2);
          }
          applyProgression((np) => {
            np.xp += xp;
            np.coins += coins;
            if (kind === 'villain') {
              np.stats.enemiesDefeated = (np.stats.enemiesDefeated || 0) + 1;
              const res = normalizeResources(np.resources);
              res.alloy += 2;
              res.energyCore += 1;
              np.resources = res;
            }
          });
        },
        onDistanceStep: (meters) => {
          applyProgression((np) => {
            np.stats.distanceTraveled += meters;
            np.xp += 8;
            np.coins += 5;
          });
        },
        onNpcReaction: (_reaction, _npcName) => {
          applyProgression((np) => {
            np.stats.npcReactionsTriggered = (np.stats.npcReactionsTriggered || 0) + 1;
            np.evilReputation = (np.evilReputation || 0) + 5;
          });
        },
        onPvpHit: (targetId, dmg) => {
          mpRef.current?.sendPvpHit(targetId, dmg);
        },
        onHeightUpdate: (y) => {
          const p = profileRef.current;
          if (!p) return;
          const m = MISSIONS.find((ms) => ms.id === 'mission-sky-peak');
          if (m && y >= m.targetCount && !p.completedMissions.includes(m.id)) {
            applyProgression((np) => {
              if (!np.completedMissions.includes(m.id)) {
                np.completedMissions.push(m.id);
                np.xp += m.rewardXp;
                np.coins += m.rewardCoins;
                if (m.rewardPower && !np.unlockedPowers.includes(m.rewardPower)) {
                  np.unlockedPowers.push(m.rewardPower);
                  np.powerLevels[m.rewardPower] = 1;
                  const emptyIdx = np.equippedPowers.findIndex((x) => x === null);
                  if (emptyIdx !== -1) np.equippedPowers[emptyIdx] = m.rewardPower;
                }
                showCallout('SKYLINE ASCENT! FLIGHT UNLOCKED!', '#60a5fa');
                engineRef.current?.triggerHeroTransformEffect(0x60a5fa);
              }
            });
          }
        },
        onVitalsUpdate: (v) => setVitals({ ...v, maxEnergy: v.maxEnergy ?? 100 }),
        onSelectHotbarIndex: (idx) => {
          setHotbarIndex(idx);
          if (engineRef.current) {
            engineRef.current.selectedBlockId = hotbarBlocksRef.current[idx] ?? 0;
          }
        },
        onPickBlock: (blockId) => {
          const copy = [...hotbarBlocksRef.current];
          const existingIdx = copy.indexOf(blockId);
          if (existingIdx !== -1) {
            setHotbarIndex(existingIdx);
          } else {
            copy[hotbarIndexRef.current] = blockId;
            setHotbarBlocks(copy);
          }
          if (engineRef.current) {
            engineRef.current.selectedBlockId = blockId;
          }
        },
        onToggleInventory: () => {
          document.exitPointerLock?.();
          setActiveModal((m) => (m === 'inventory' ? null : 'inventory'));
        },
        onToggleCraftTable: () => {
          document.exitPointerLock?.();
          setActiveModal('inventory');
          showCallout('CRAFTING TABLE OPENED!', '#fbbf24');
        },
        onTogglePowers: () => {
          document.exitPointerLock?.();
          setActiveModal((m) => (m === 'powers' ? null : 'powers'));
        },
        onToggleGauntlet: () => {
          document.exitPointerLock?.();
          setActiveModal((m) => (m === 'gauntlet' ? null : 'gauntlet'));
        },
        onToggleWeapons: () => {
          document.exitPointerLock?.();
          setActiveModal((m) => (m === 'weapons' ? null : 'weapons'));
        },
        onToggleTransformKey: () => {
          const p = profileRef.current;
          const unlocked = p?.unlockedCharacters ?? [];
          if (unlocked.length === 0) {
            showCallout('UNLOCK A HERO OR VILLAIN FIRST!', '#f59e0b');
            document.exitPointerLock?.();
            setActiveModal('characters');
            return;
          }
          const hasHulk = unlocked.includes('hulk');
          const cur = transformFormRef.current;
          const activeHeroId =
            p?.activeCharacterId && unlocked.includes(p.activeCharacterId)
              ? p.activeCharacterId
              : unlocked[0];
          let next: TransformForm = 'civilian';
          if (cur === 'civilian') {
            next = activeHeroId === 'hulk' ? 'hulk' : 'hero';
          } else if (cur === 'hero') {
            next = hasHulk ? 'hulk' : 'civilian';
          } else {
            next = 'civilian';
          }
          setTransformForm(next);
          if (next === 'hero') {
            engineRef.current?.playCharacterTransform(activeHeroId, 'hero');
          } else if (next === 'hulk') {
            engineRef.current?.playCharacterTransform('hulk', 'hulk');
          } else {
            engineRef.current?.setTransformForm('civilian', false);
          }
        },
        onTogglePetSummonKey: () => {
          const aid = activePetIdRef.current;
          const list = ownedPetsRef.current;
          const active = list.find((p) => p.id === aid) ?? null;
          if (!active) {
            document.exitPointerLock?.();
            setActiveModal('pets');
            return;
          }
          const nextSummoned = !petSummonedRef.current;
          setPetSummoned(nextSummoned);
          engineRef.current?.syncActivePet(nextSummoned ? active : null);
          showCallout(
            nextSummoned
              ? `SUMMONED ${active.name.toUpperCase()}!`
              : `DISMISSED ${active.name.toUpperCase()}`,
            nextSummoned ? '#34d399' : '#94a3b8'
          );
        },
        onPetTamed: (pet) => {
          setOwnedPets((prev) => {
            if (prev.some((p) => p.id === pet.id)) return prev;
            return [...prev, pet];
          });
          setActivePetId(pet.id);
          setPetSummoned(true);
          showCallout(`TAMED ${pet.name.toUpperCase()}! SAVED TO PETS`, '#f472b6');
        },
        onVehicleStateChange: (vid) => {
          setActiveVehicleId(vid);
        },
        onToggleChat: () => {
          document.exitPointerLock?.();
          setChatOpen((o) => !o);
        },
        onToggleDebug: () => {
          setDebugOpen((o) => !o);
        },
        onPowerKey: (slotIdx) => {
          activatePowerSlot(slotIdx);
        },
        onStoneKey: (stoneId) => {
          activateStoneById(stoneId);
        },
        onSnapKey: () => {
          triggerGauntletSnap();
        },
        onEatFoodKey: () => {
          handleEatFood();
        },
        onFoodGained: (amount, source) => {
          setFoodCount((c) => c + amount);
          showCallout(`+${amount} ${source.toUpperCase()} FOUND!`, '#4ade80');
        },
        onCallout: (text, color) => showCallout(text, color),
        onContextLostChange: (lost) => setContextLost(lost),
      },
      (blockId) => {
        if (blockId <= 0) return false;
        if (gameModeRef.current === 'creative') return true;
        const found = inventoryRef.current.find((i) => i.blockId === blockId);
        return Boolean(found && found.count > 0);
      },
      enemiesEnabledRef.current
    );

    engine.faction = currentProfile.faction;
    engine.selectedBlockId = hotbarBlocksRef.current[hotbarIndexRef.current] || BLOCK_GRASS;
    engine.setRenderDistance(settings.renderDistance);
    if (
      activeWorld.theme !== 'frozen_world' &&
      activeWorld.theme !== 'cosmic_dimension' &&
      activeWorld.theme !== 'alien_planet' &&
      activeWorld.theme !== 'space_station'
    ) {
      engine.setWeather(settings.weather);
      engine.setTimeOfDay(settings.timeOfDay);
    }
    engine.thirdPerson = settings.thirdPerson;
    engine.setLocalUsername(currentProfile.username, currentProfile.level);
    engine.setAvatarAppearance(avatarAppearanceRef.current);
    const hasUnlockedInit =
      currentProfile.unlockedCharacters.length > 0 &&
      Boolean(currentProfile.activeCharacterId) &&
      currentProfile.unlockedCharacters.includes(currentProfile.activeCharacterId);
    const safeInitialForm: TransformForm =
      transformFormRef.current === 'hulk' && currentProfile.unlockedCharacters.includes('hulk')
        ? 'hulk'
        : transformFormRef.current === 'hero' && hasUnlockedInit
          ? 'hero'
          : 'civilian';
    if (safeInitialForm !== transformFormRef.current) {
      setTransformForm(safeInitialForm);
    }
    engine.setTransformForm(safeInitialForm, true);
    engine.setSuitTier(
      hasUnlockedInit ? getCharacterSuitTier(currentProfile, currentProfile.activeCharacterId) : 1,
      false
    );
    const initVillainRank = hasUnlockedInit
      ? getVillainMastery(currentProfile, currentProfile.activeCharacterId).powerRank
      : 1;
    engine.setVillainMastery(initVillainRank, getEvilRank(currentProfile.evilReputation || 0).rank);
    engine.setActiveCompanions(currentProfile.activeCompanions || [], currentProfile.username);
    engine.setShieldEquipped(shieldEquippedRef.current);
    engine.setGraphicsQuality(settings.graphicsQuality);
    if (petSummonedRef.current && activePetIdRef.current) {
      const savedPet = ownedPetsRef.current.find((p) => p.id === activePetIdRef.current) ?? null;
      engine.syncActivePet(savedPet);
    } else {
      engine.syncActivePet(null);
    }
    engineRef.current = engine;

    loadWorldSave(activeWorld.id)
      .then((save) => {
        if (save && engineRef.current) {
          if (save.inventory?.length) setInventory(save.inventory);
          engineRef.current.pos.set(save.position.x, save.position.y, save.position.z);
          engineRef.current.health = save.health;
          engineRef.current.energy = save.energy;
        }
      })
      .catch(() => {});

    mp.connect(
      activeWorld.id,
      currentProfile.activeSuit,
      currentProfile.activeCharacterId,
      currentProfile.faction
    );

    const autoSaveId = window.setInterval(() => {
      if (engineRef.current && activeWorldRef.current) {
        saveWorldProgress(
          activeWorldRef.current.id,
          engineRef.current.world.getAllDeltas(),
          {
            worldId: activeWorldRef.current.id,
            inventory: inventoryRef.current,
            position: {
              x: engineRef.current.pos.x,
              y: engineRef.current.pos.y,
              z: engineRef.current.pos.z,
            },
            health: engineRef.current.health,
            energy: engineRef.current.energy,
          }
        ).catch(() => {});
      }
    }, 30000);

    return () => {
      window.clearInterval(autoSaveId);
      mp.disconnect();
      engine.dispose();
      engineRef.current = null;
      mpRef.current = null;
      setActiveBoss(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorld?.id]);

  useEffect(() => {
    soundEngine.enabled = settings.soundEnabled;
    if (!engineRef.current) return;
    engineRef.current.setRenderDistance(settings.renderDistance);
    engineRef.current.setWeather(settings.weather);
    engineRef.current.setTimeOfDay(settings.timeOfDay);
    engineRef.current.thirdPerson = settings.thirdPerson;
    engineRef.current.setGraphicsQuality(settings.graphicsQuality);
  }, [settings]);

  const handleSaveWorld = async () => {
    if (!activeWorld || !engineRef.current) return;
    try {
      await saveWorldProgress(activeWorld.id, engineRef.current.world.getAllDeltas(), {
        worldId: activeWorld.id,
        inventory,
        position: {
          x: engineRef.current.pos.x,
          y: engineRef.current.pos.y,
          z: engineRef.current.pos.z,
        },
        health: engineRef.current.health,
        energy: engineRef.current.energy,
      });
      setSavingToast('World & Progress Saved!');
      setTimeout(() => setSavingToast(null), 2200);
    } catch {
      setSavingToast('Save failed — retry');
      setTimeout(() => setSavingToast(null), 2200);
    }
  };

  const handleJoinWorld = (world: WorldMeta, modeOverride?: GameMode) => {
    const modeToUse = modeOverride || world.mode;
    setPendingJoin({ world, mode: modeToUse });
  };

  const confirmJoinWorld = (withEnemies: boolean) => {
    if (!pendingJoin) return;
    const { world, mode: modeToUse } = pendingJoin;
    setPendingJoin(null);
    setEnemiesEnabled(withEnemies);
    enemiesEnabledRef.current = withEnemies;
    setGameMode(modeToUse);
    setActiveModal(null);
    setActiveWorld(world);
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const handleToggleEnemies = (enabled: boolean) => {
    setEnemiesEnabled(enabled);
    enemiesEnabledRef.current = enabled;
    engineRef.current?.setEnemiesEnabled(enabled);
  };

  const handleExitToMenu = async () => {
    await handleSaveWorld();
    setActiveWorld(null);
    setActiveModal(null);
    setChatOpen(false);
    refreshWorlds();
  };

  const handleCraftRecipe = (recipe: CraftingRecipe) => {
    if (gameMode !== 'creative') {
      const canCraft = recipe.ingredients.every(
        (ing) => (inventory.find((i) => i.blockId === ing.blockId)?.count ?? 0) >= ing.count
      );
      if (!canCraft) return;
      setInventory((prev) => {
        let next = prev.map((item) => {
          const ing = recipe.ingredients.find((x) => x.blockId === item.blockId);
          return ing ? { ...item, count: item.count - ing.count } : item;
        });
        next = next.filter((i) => i.count > 0);
        const existing = next.find((i) => i.blockId === recipe.outputBlockId);
        if (existing) {
          existing.count += recipe.outputCount;
        } else {
          next.push({ blockId: recipe.outputBlockId, count: recipe.outputCount });
        }
        return next;
      });
    } else {
      setInventory((prev) => {
        const next = prev.map((i) => ({ ...i }));
        const existing = next.find((i) => i.blockId === recipe.outputBlockId);
        if (existing) {
          existing.count += recipe.outputCount;
        } else {
          next.push({ blockId: recipe.outputBlockId, count: recipe.outputCount });
        }
        return next;
      });
    }
    soundEngine.playUnlock();
    showCallout(`CRAFTED ${recipe.name.toUpperCase()}`, '#06b6d4');
  };

  const handleSelectNormalAvatar = () => {
    setTransformForm('civilian');
    engineRef.current?.setTransformForm('civilian', false);
  };

  const handleSelectCharacter = (characterId: string) => {
    const def = CHARACTER_MAP[characterId];
    if (!def || !profile) return;
    // Strict unlock check: locked characters cannot be selected or transformed into
    if (!profile.unlockedCharacters.includes(characterId)) {
      showCallout(`LOCKED! UNLOCK ${def.name.toUpperCase()} FIRST`, '#f59e0b');
      return;
    }

    const targetForm: TransformForm = characterId === 'hulk' ? 'hulk' : 'hero';
    applyProgression((np) => {
      np.activeCharacterId = characterId;
      np.faction = def.faction;
      for (const ab of def.abilities) {
        if (!np.unlockedPowers.includes(ab)) {
          np.unlockedPowers.push(ab);
          np.powerLevels[ab] = 1;
        }
      }
      const nextSlots = padPowerSlots(np.equippedPowers);
      def.abilities.forEach((ab, i) => {
        nextSlots[i] = ab;
      });
      np.equippedPowers = nextSlots;
      if (def.faction === 'villain') {
        np.stats.evilActions = (np.stats.evilActions || 0) + 1;
        np.evilReputation = (np.evilReputation || 0) + 6;
      }
    });

    setTransformForm(targetForm);
    if (engineRef.current) {
      engineRef.current.faction = def.faction;
      engineRef.current.setSuitTier(getCharacterSuitTier(profile, characterId), false);
      const mastery = getVillainMastery(profile, characterId);
      engineRef.current.setVillainMastery(
        mastery.powerRank,
        getEvilRank((profile.evilReputation || 0) + (def.faction === 'villain' ? 6 : 0)).rank
      );
      engineRef.current.playCharacterTransform(characterId, targetForm);
    } else {
      showCallout(
        def.faction === 'villain'
          ? `EVIL MODE: ${def.name.toUpperCase()} READY!`
          : `${def.name.toUpperCase()} READY TO SUIT UP!`,
        `#${def.colors.accent.toString(16).padStart(6, '0')}`
      );
    }
  };

  const handleBuyCharacter = async (characterId: string): Promise<void> => {
    const cur = profileRef.current;
    const def = CHARACTER_MAP[characterId];
    if (!cur || !def) throw new Error('Character not available.');
    if (def.isSecret) throw new Error(`${def.name} unlocks via Story Missions.`);

    const res = await buyCharacterApi(characterId, true, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;

    const targetForm: TransformForm = characterId === 'hulk' ? 'hulk' : 'hero';
    setTransformForm(targetForm);
    soundEngine.playUnlock();

    if (res.unlockedAchievements.length > 0) {
      const firstAch = VILLAIN_ACHIEVEMENT_MAP[res.unlockedAchievements[0]];
      if (firstAch) {
        showCallout(`ACHIEVEMENT: ${firstAch.title.toUpperCase()}!`, '#c084fc');
      }
    }

    if (engineRef.current) {
      engineRef.current.faction = def.faction;
      engineRef.current.setSuitTier(getCharacterSuitTier(hydrated, characterId), false);
      engineRef.current.setVillainMastery(
        getVillainMastery(hydrated, characterId).powerRank,
        getEvilRank(hydrated.evilReputation || 0).rank
      );
      engineRef.current.playCharacterTransform(characterId, targetForm);
    } else {
      showCallout(
        def.faction === 'villain'
          ? `UNLOCKED EVIL VILLAIN: ${def.name.toUpperCase()}!`
          : `UNLOCKED ${def.name.toUpperCase()}!`,
        `#${def.colors.accent.toString(16).padStart(6, '0')}`
      );
    }
  };

  const handleBecomeVillain = (characterId: string) => {
    handleSelectCharacter(characterId);
  };

  const handleSwitchToHeroOrNormal = () => {
    const cur = profileRef.current;
    if (!cur) {
      handleSelectNormalAvatar();
      return;
    }
    const unlockedHeroId = cur.unlockedCharacters.find(
      (id) => CHARACTER_MAP[id]?.faction === 'hero'
    );
    if (unlockedHeroId) {
      handleSelectCharacter(unlockedHeroId);
      showCallout(`SWITCHED TO HERO: ${CHARACTER_MAP[unlockedHeroId]!.name.toUpperCase()}`, '#38bdf8');
    } else {
      applyProgression((np) => {
        np.faction = 'hero';
      });
      if (engineRef.current) {
        engineRef.current.faction = 'hero';
      }
      handleSelectNormalAvatar();
      showCallout('RETURNED TO HUMAN AVATAR', '#38bdf8');
    }
  };

  const handleUpgradeVillainMastery = async (villainId: string): Promise<void> => {
    const cur = profileRef.current;
    if (!cur) throw new Error('No active profile.');
    const res = await upgradeVillainMasteryApi(villainId, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;
    soundEngine.playUnlock();
    const charName = CHARACTER_MAP[villainId]?.name || villainId;
    showCallout(
      `${charName.toUpperCase()} → POWER RANK ${res.newPowerRank}/5!`,
      '#e11d48'
    );
    if (engineRef.current && hydrated.activeCharacterId === villainId) {
      upgradeSeqRef.current += 1;
      engineRef.current.setVillainMastery(
        res.newPowerRank,
        getEvilRank(hydrated.evilReputation || 0).rank
      );
      engineRef.current.setSuitTier(res.newPowerRank, true);
    }
  };

  const handleClaimVillainMission = async (missionId: string): Promise<void> => {
    const cur = profileRef.current;
    if (!cur) throw new Error('No active profile.');
    const res = await claimVillainMissionApi(missionId, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;
    soundEngine.playUnlock();
    showCallout(
      res.evilRankUp
        ? `EVIL RANK ${res.evilRankUp} ACHIEVED!`
        : 'VILLAIN MISSION REWARDS CLAIMED!',
      '#c084fc'
    );
    if (engineRef.current && hydrated.activeCharacterId) {
      engineRef.current.setVillainMastery(
        getVillainMastery(hydrated, hydrated.activeCharacterId).powerRank,
        getEvilRank(hydrated.evilReputation || 0).rank
      );
    }
  };

  const handleUpgradeSuit = async (characterId: string): Promise<SuitTier> => {
    const cur = profileRef.current;
    if (!cur) throw new Error('No active profile.');
    const res = await upgradeSuitTierApi(characterId, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;
    soundEngine.playUnlock();
    const charName = CHARACTER_MAP[characterId]?.name || characterId;
    const tierInfo = SUIT_TIERS[res.newTier];
    showCallout(
      `${charName.toUpperCase()} → ${tierInfo.name.toUpperCase()} (TIER ${res.newTier})!`,
      tierInfo.color
    );
    if (engineRef.current && hydrated.activeCharacterId === characterId) {
      upgradeSeqRef.current += 1;
      engineRef.current.setSuitTier(res.newTier, true);
    }
    return res.newTier;
  };

  const handleRecruitVillain = async (villainId: string): Promise<void> => {
    const cur = profileRef.current;
    if (!cur) throw new Error('No active profile.');
    const res = await recruitVillainApi(villainId, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;
    soundEngine.playUnlock();
    const vDef = VILLAIN_COMPANION_MAP[villainId];
    showCallout(
      `RECRUITED ${(vDef?.name || villainId).toUpperCase()}${res.autoSummoned ? ' · SUMMONED!' : '!'}`,
      vDef ? `#${vDef.accentHex.toString(16).padStart(6, '0')}` : '#a855f7'
    );
    engineRef.current?.setActiveCompanions(hydrated.activeCompanions || [], hydrated.username);
  };

  const handleToggleCompanion = async (
    villainId: string,
    action: 'summon' | 'dismiss'
  ): Promise<void> => {
    const cur = profileRef.current;
    if (!cur) throw new Error('No active profile.');
    const res = await toggleCompanionApi(villainId, action, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;
    const vDef = VILLAIN_COMPANION_MAP[villainId];
    showCallout(
      action === 'summon'
        ? `SUMMONED ${(vDef?.name || villainId).toUpperCase()}!`
        : `DISMISSED ${(vDef?.name || villainId).toUpperCase()}`,
      action === 'summon'
        ? vDef
          ? `#${vDef.accentHex.toString(16).padStart(6, '0')}`
          : '#38bdf8'
        : '#94a3b8'
    );
    engineRef.current?.setActiveCompanions(hydrated.activeCompanions || [], hydrated.username);
  };

  const handleClaimChallenge = async (challengeId: string): Promise<void> => {
    const cur = profileRef.current;
    if (!cur) throw new Error('No active profile.');
    const res = await claimChallengeApi(challengeId, cur);
    const hydrated = hydrateProfileArmourStones(res.profile);
    setProfile(hydrated);
    profileRef.current = hydrated;
    soundEngine.playUnlock();
    showCallout(`CHALLENGE CLAIMED! +${res.coinsGranted} COINS`, '#fbbf24');
    if (res.leveledUpTo.length > 0) {
      const topLv = res.leveledUpTo[res.leveledUpTo.length - 1];
      const parts: string[] = [];
      if (res.resourcesGranted.alloy > 0) parts.push(`+${res.resourcesGranted.alloy} Alloy`);
      if (res.resourcesGranted.energyCore > 0) parts.push(`+${res.resourcesGranted.energyCore} Core`);
      if (res.resourcesGranted.cosmicShard > 0) parts.push(`+${res.resourcesGranted.cosmicShard} Shard`);
      triggerLevelUpBanner(topLv, res.coinsGranted, parts.join(' · ') || 'Challenge Level Bonus');
      engineRef.current?.playLevelUpVfx(topLv);
    } else {
      engineRef.current?.setLocalPlayerLevel(hydrated.level);
    }
  };

  const handleSelectFaction = (faction: Faction) => {
    if (!profile) return;
    applyProgression((np) => {
      np.faction = faction;
    });
    if (engineRef.current) {
      engineRef.current.faction = faction;
    }
  };

  const handleUnlockPower = (powerId: PowerId) => {
    const def = POWERS[powerId];
    if (!profile || profile.unlockedPowers.includes(powerId)) return;
    if (profile.coins < def.unlockCostCoins || profile.level < def.requiredLevel) return;

    applyProgression((np) => {
      np.coins -= def.unlockCostCoins;
      np.unlockedPowers.push(powerId);
      np.powerLevels[powerId] = 1;
      const emptyIdx = np.equippedPowers.findIndex((x) => x === null);
      if (emptyIdx !== -1) np.equippedPowers[emptyIdx] = powerId;
    });
    engineRef.current?.triggerHeroTransformEffect(def.accentHex);
    showCallout(`${def.name.toUpperCase()} UNLOCKED!`, def.color);
  };

  const handleUpgradePower = (powerId: PowerId) => {
    if (!profile) return;
    const lv = profile.powerLevels[powerId] || 1;
    const cost = lv * 140;
    if (lv >= 5 || profile.coins < cost) return;
    applyProgression((np) => {
      np.coins -= cost;
      np.powerLevels[powerId] = lv + 1;
    });
    soundEngine.playUnlock();
  };

  const handleEquipPower = (slotIdx: number, powerId: PowerId) => {
    applyProgression((np) => {
      const existing = np.equippedPowers.indexOf(powerId);
      if (existing !== -1) np.equippedPowers[existing] = null;
      np.equippedPowers[slotIdx] = powerId;
    });
  };

  const handleSelectOrBuyWeapon = (weaponId: WeaponId) => {
    const def = WEAPONS[weaponId];
    if (!def) return;
    if (unlockedWeapons.includes(weaponId)) {
      setActiveWeapon(weaponId);
      engineRef.current?.setWeapon(weaponId);
      return;
    }
    if (!profile || profile.coins < def.costCoins) {
      showCallout(`NEED ${def.costCoins} COINS FOR ${def.shortName.toUpperCase()}`, '#f59e0b');
      return;
    }
    applyProgression((np) => {
      np.coins -= def.costCoins;
    });
    setUnlockedWeapons((prev) => {
      const next = prev.includes(weaponId) ? prev : [...prev, weaponId];
      try {
        localStorage.setItem(`buiders_unlocked_weapons_v1_${profile.id}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setActiveWeapon(weaponId);
    engineRef.current?.setWeapon(weaponId);
    soundEngine.playUnlock();
    showCallout(`UNLOCKED ${def.name.toUpperCase()}!`, def.badgeColor);
  };

  const handleSelectSuit = (suitId: SuitId) => {
    const cur = profileRef.current;
    const restoredStones = [...(cur?.suitStones?.[suitId] ?? [])];
    applyProgression((np) => {
      const map = np.suitStones || {};
      map[np.activeSuit] = [...np.collectedStones];
      if (!map[suitId]) map[suitId] = [];
      np.suitStones = map;
      np.activeSuit = suitId;
      np.collectedStones = [...map[suitId]!];
    });
    engineRef.current?.setSuit(suitId);
    engineRef.current?.syncCollectedStones(restoredStones);
    engineRef.current?.triggerHeroTransformEffect(SUITS[suitId].accentColor);
    showCallout(
      `${SUITS[suitId].name.toUpperCase()} · ${restoredStones.length}/6 STONES`,
      `#${SUITS[suitId].accentColor.toString(16).padStart(6, '0')}`
    );
  };

  const handleBuySuit = (suitId: SuitId) => {
    const suit = SUITS[suitId];
    if (!profile || profile.coins < suit.costCoins) return;
    applyProgression((np) => {
      np.coins -= suit.costCoins;
      if (!np.unlockedSuits.includes(suitId)) np.unlockedSuits.push(suitId);
      const map = np.suitStones || {};
      map[np.activeSuit] = [...np.collectedStones];
      if (!map[suitId]) map[suitId] = [];
      np.suitStones = map;
      np.activeSuit = suitId;
      np.collectedStones = [...map[suitId]!];
    });
    engineRef.current?.setSuit(suitId);
    engineRef.current?.syncCollectedStones(profile.suitStones?.[suitId] ?? []);
    engineRef.current?.triggerHeroTransformEffect(suit.accentColor);
    showCallout(
      `UNLOCKED ${suit.name.toUpperCase()}!`,
      `#${suit.accentColor.toString(16).padStart(6, '0')}`
    );
  };

  // --- Realistic Avatar, Transform, Star-Shield, Pets & Vehicles handlers ---
  const handleChangeAvatarAppearance = (next: AvatarAppearance) => {
    setAvatarAppearance(next);
    engineRef.current?.setAvatarAppearance(next);
  };

  const handleChangeTransformForm = (form: TransformForm) => {
    const unlocked = profile?.unlockedCharacters ?? [];
    if (form === 'hulk') {
      if (!unlocked.includes('hulk')) {
        showCallout('UNLOCK HULK (220c) IN ROSTER FIRST!', '#f59e0b');
        setActiveModal('characters');
        return;
      }
      setTransformForm('hulk');
      engineRef.current?.playCharacterTransform('hulk', 'hulk');
      return;
    }
    if (form === 'hero') {
      if (unlocked.length === 0) {
        showCallout('UNLOCK A HERO OR VILLAIN FIRST!', '#f59e0b');
        setActiveModal('characters');
        return;
      }
      const heroId =
        profile?.activeCharacterId && unlocked.includes(profile.activeCharacterId)
          ? profile.activeCharacterId
          : unlocked[0];
      setTransformForm('hero');
      engineRef.current?.playCharacterTransform(heroId, 'hero');
      return;
    }
    setTransformForm('civilian');
    engineRef.current?.setTransformForm('civilian', false);
  };

  const handleCycleTransform = () => {
    const unlocked = profile?.unlockedCharacters ?? [];
    if (unlocked.length === 0) {
      showCallout('UNLOCK A HERO OR VILLAIN FIRST!', '#f59e0b');
      setActiveModal('characters');
      return;
    }
    const hasHulk = unlocked.includes('hulk');
    const next: TransformForm =
      transformForm === 'civilian'
        ? profile?.activeCharacterId === 'hulk'
          ? 'hulk'
          : 'hero'
        : transformForm === 'hero'
          ? hasHulk
            ? 'hulk'
            : 'civilian'
          : 'civilian';
    handleChangeTransformForm(next);
  };

  const handleToggleShieldEquip = () => {
    const next = !shieldEquipped;
    setShieldEquipped(next);
    engineRef.current?.setShieldEquipped(next);
    showCallout(next ? 'STAR-SHIELD EQUIPPED!' : 'STAR-SHIELD STORED', '#3b82f6');
  };

  const handleToggleShieldBlock = () => {
    engineRef.current?.toggleShieldBlock();
  };

  const handleThrowShield = () => {
    if (!shieldEquipped) {
      setShieldEquipped(true);
      engineRef.current?.setShieldEquipped(true);
    }
    engineRef.current?.throwStarShield();
  };

  const handleEquipPet = (petId: string | null) => {
    if (!petId) {
      setActivePetId(null);
      setPetSummoned(false);
      engineRef.current?.dismissAllPets();
      showCallout('PET UNEQUIPPED & STORED', '#94a3b8');
      return;
    }
    const found = ownedPets.find((p) => p.id === petId) ?? null;
    setActivePetId(found ? found.id : null);
    setPetSummoned(Boolean(found));
    engineRef.current?.syncActivePet(found);
    if (found) showCallout(`SUMMONED ${found.name.toUpperCase()}!`, '#34d399');
  };

  const handleTogglePetSummon = () => {
    const active = ownedPets.find((p) => p.id === activePetId) ?? null;
    if (!active) {
      setActiveModal('pets');
      return;
    }
    const next = !petSummoned;
    setPetSummoned(next);
    engineRef.current?.syncActivePet(next ? active : null);
    showCallout(
      next ? `SUMMONED ${active.name.toUpperCase()}!` : `DISMISSED ${active.name.toUpperCase()}`,
      next ? '#34d399' : '#94a3b8'
    );
  };

  const handleDismissPet = () => {
    setActivePetId(null);
    setPetSummoned(false);
    engineRef.current?.dismissAllPets();
    showCallout('ACTIVE PET SLOT CLEARED', '#94a3b8');
  };

  const handleRenamePet = (petId: string, name: string) => {
    setOwnedPets((prev) => {
      const updated = prev.map((p) => (p.id === petId ? { ...p, name } : p));
      if (petId === activePetId && petSummoned) {
        const cur = updated.find((p) => p.id === petId) ?? null;
        engineRef.current?.syncActivePet(cur);
      }
      return updated;
    });
  };

  const handleChangePetCollar = (petId: string, collarColor: string) => {
    setOwnedPets((prev) => {
      const updated = prev.map((p) => (p.id === petId ? { ...p, collarColor } : p));
      if (petId === activePetId && petSummoned) {
        const cur = updated.find((p) => p.id === petId) ?? null;
        engineRef.current?.syncActivePet(cur);
      }
      return updated;
    });
  };

  const handleReleasePet = (petId: string) => {
    setOwnedPets((prev) => prev.filter((p) => p.id !== petId));
    if (activePetId === petId) {
      setActivePetId(null);
      setPetSummoned(false);
      engineRef.current?.dismissAllPets();
    }
    showCallout('PET REMOVED FROM INVENTORY', '#f43f5e');
  };

  const handleAdoptPet = (species: PetSpecies, cost: number) => {
    if (!profile || profile.coins < cost) return;
    if (cost > 0) {
      applyProgression((np) => {
        np.coins = Math.max(0, np.coins - cost);
      });
    }
    const labelMap: Record<PetSpecies, string> = {
      wolf: 'Nova Wolf',
      sheep: 'Cloud Sheep',
      pig: 'Turbo Pig',
      chicken: 'Sky Cluck',
    };
    const statsMap: Record<PetSpecies, { maxHp: number; attackDamage: number }> = {
      wolf: { maxHp: 60, attackDamage: 12 },
      sheep: { maxHp: 45, attackDamage: 5 },
      pig: { maxHp: 50, attackDamage: 6 },
      chicken: { maxHp: 30, attackDamage: 4 },
    };
    const st = statsMap[species];
    const newPet: OwnedPet = {
      id: `pet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      species,
      name: labelMap[species],
      collarColor: '#3b82f6',
      hp: st.maxHp,
      maxHp: st.maxHp,
      attackDamage: st.attackDamage,
    };
    setOwnedPets((prev) => [...prev, newPet]);
    setActivePetId(newPet.id);
    setPetSummoned(true);
    engineRef.current?.syncActivePet(newPet);
    soundEngine.playUnlock();
    showCallout(`ADOPTED ${newPet.name.toUpperCase()}!`, '#34d399');
  };

  const handleUnlockVehicle = (vehicle: VehicleDef) => {
    if (!profile || profile.coins < vehicle.costCoins) return;
    if (unlockedVehicles.includes(vehicle.id)) return;
    applyProgression((np) => {
      np.coins = Math.max(0, np.coins - vehicle.costCoins);
    });
    setUnlockedVehicles((prev) => Array.from(new Set([...prev, vehicle.id])));
    setSelectedVehicleId(vehicle.id);
    soundEngine.playUnlock();
    showCallout(`UNLOCKED ${vehicle.name.toUpperCase()}!`, vehicle.badgeColor);
  };

  const handleSpawnAndRideVehicle = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    engineRef.current?.spawnVehicle(vehicleId, true);
    setActiveVehicleId(vehicleId);
  };

  const handleParkVehicleNearby = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    if (engineRef.current) {
      engineRef.current.spawnVehicle(vehicleId, false);
      showCallout(`PARKED ${VEHICLES[vehicleId]?.shortName?.toUpperCase() || 'VEHICLE'} NEARBY`, '#38bdf8');
    }
  };

  const handleStoreVehicle = () => {
    engineRef.current?.despawnVehicle();
    setActiveVehicleId(null);
    showCallout('VEHICLE STORED IN GARAGE', '#94a3b8');
  };

  const handleToggleVehicle = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const handled = eng.toggleEnterExitVehicle();
    if (!handled) {
      const vid = selectedVehicleIdRef.current || 'star_cycle';
      eng.spawnVehicle(vid, true);
      setActiveVehicleId(vid);
    }
  };

  return (
    <div className="fixed inset-0 w-full h-full bg-[#070a11] overflow-hidden">
      {!activeWorld && (
        <MainMenu
          profile={profile}
          authChecking={authChecking}
          recoveryKeyBanner={recoveryKeyBanner}
          onDismissRecoveryKey={() => setRecoveryKeyBanner(null)}
          invites={invites}
          onAcceptInvite={async (inv) => {
            try {
              await dismissRoomInvite(inv.id).catch(() => {});
              setInvites((prev) => prev.filter((i) => i.id !== inv.id));
              const w = await findWorldById(inv.worldId).catch(() => findWorldByCode(inv.roomCode));
              handleJoinWorld(w);
            } catch {
              setSavingToast('Could not join invited room.');
              window.setTimeout(() => setSavingToast(null), 2600);
            }
          }}
          onDismissInvite={async (invId) => {
            await dismissRoomInvite(invId).catch(() => {});
            setInvites((prev) => prev.filter((i) => i.id !== invId));
          }}
          publicWorlds={publicWorlds}
          myWorlds={myWorlds}
          selectedMode={selectedMode}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onSelectMode={setSelectedMode}
          onSelectFaction={handleSelectFaction}
          onAuthRegister={async (u, p, email) => {
            const res = await registerAccount(u, p, email);
            const hydrated = hydrateProfileArmourStones(res.profile);
            setProfile(hydrated);
            profileRef.current = hydrated;
            setRecoveryKeyBanner(res.recoveryCode);
            refreshWorlds();
          }}
          onAuthLogin={async (u, p) => {
            const res = await loginAccount(u, p);
            const hydrated = hydrateProfileArmourStones(res.profile);
            setProfile(hydrated);
            profileRef.current = hydrated;
            refreshWorlds();
          }}
          onAuthRecover={async (u, code, newPass) => {
            const res = await recoverPassword(u, code, newPass);
            const hydrated = hydrateProfileArmourStones(res.profile);
            setProfile(hydrated);
            profileRef.current = hydrated;
            setRecoveryKeyBanner(res.recoveryCode);
            refreshWorlds();
          }}
          onAuthGuest={async (u) => {
            const res = await createGuestSession(u);
            const hydrated = hydrateProfileArmourStones(res.profile);
            setProfile(hydrated);
            profileRef.current = hydrated;
            refreshWorlds();
          }}
          onLogout={async () => {
            await logoutAccount();
            setProfile(null);
            profileRef.current = null;
            setInvites([]);
            setMyWorlds([]);
            setRecoveryKeyBanner(null);
          }}
          onJoinWorld={handleJoinWorld}
          onCreateWorld={async (params) => {
            const created = await createWorld(params);
            await refreshWorlds();
            handleJoinWorld(created, params.mode);
          }}
          onJoinByCode={async (code) => {
            const w = await findWorldByCode(code);
            handleJoinWorld(w);
          }}
          onOpenModal={(m) => setActiveModal(m)}
          onRefreshWorlds={refreshWorlds}
          onServerConnected={async () => {
            try {
              const restored = await restoreSession();
              if (restored) {
                const hydrated = hydrateProfileArmourStones(restored.profile);
                setProfile(hydrated);
                profileRef.current = hydrated;
              }
            } catch {
              // no active session yet
            }
            refreshWorlds();
          }}
          avatarAppearance={avatarAppearance}
          transformForm={transformForm}
        />
      )}

      <div
        ref={canvasMountRef}
        className={activeWorld ? 'fixed inset-0 w-full h-full' : 'hidden'}
      />

      {contextLost && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-6 text-center">
          <div className="max-w-sm space-y-3 flex flex-col items-center">
            <img
              src="/logo-icon.png"
              alt="THE ULTIMATE BLOCKVERSE .io icon"
              width={48}
              height={48}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl border border-sky-400/40"
            />
            <h3 className="font-display text-xl font-bold text-white">
              Restoring THE ULTIMATE BLOCKVERSE .io
            </h3>
            <p className="text-sm text-slate-400">
              WebGL context was temporarily suspended by the browser. Waiting for recovery...
            </p>
          </div>
        </div>
      )}

      {activeWorld && profile && (
        <GameHUD
          world={activeWorld}
          mode={gameMode}
          profile={profile}
          vitals={vitals}
          activeBoss={activeBoss}
          teamScore={teamScore}
          hotbarBlocks={hotbarBlocks}
          hotbarIndex={hotbarIndex}
          inventory={inventory}
          powerCooldowns={powerCooldowns}
          stoneCooldowns={stoneCooldowns}
          snapCooldown={snapCooldown}
          foodCount={foodCount}
          debugOpen={debugOpen}
          onlineCount={onlineCount}
          wsConnected={wsConnected}
          chatMessages={chatMessages}
          chatOpen={chatOpen}
          callout={callout}
          levelUpBanner={levelUpBanner}
          touchControls={settings.touchControls}
          savingToast={savingToast}
          pickupFeed={pickupFeed}
          activeWeapon={activeWeapon}
          unlockedWeapons={unlockedWeapons}
          onSelectWeapon={handleSelectOrBuyWeapon}
          onTameAnimal={() => engineRef.current?.tryTameTargetAnimal(true)}
          transformForm={transformForm}
          hasActivePet={Boolean(activePetId && ownedPets.some((p) => p.id === activePetId))}
          petSummoned={petSummoned}
          shieldEquipped={shieldEquipped}
          onCycleTransform={handleCycleTransform}
          onSwitchToHeroOrNormal={handleSwitchToHeroOrNormal}
          onTogglePetSummon={handleTogglePetSummon}
          onToggleVehicle={handleToggleVehicle}
          onToggleShieldEquip={handleToggleShieldEquip}
          onToggleShieldBlock={handleToggleShieldBlock}
          onThrowShield={handleThrowShield}
          enemiesEnabled={enemiesEnabled}
          onSpawnVillains={() => engineRef.current?.spawnVillainWave(4)}
          onActivateStone={activateStoneById}
          onGauntletSnap={triggerGauntletSnap}
          onEatFood={handleEatFood}
          onRespawn={() => engineRef.current?.respawnPlayer()}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onSelectHotbarIndex={(idx) => {
            setHotbarIndex(idx);
            if (engineRef.current) {
              engineRef.current.selectedBlockId = hotbarBlocks[idx] ?? 0;
            }
          }}
          onEquipBlock={(blockId) => {
            const copy = [...hotbarBlocks];
            const existingIdx = copy.indexOf(blockId);
            if (existingIdx !== -1) {
              setHotbarIndex(existingIdx);
            } else {
              copy[hotbarIndex] = blockId;
              setHotbarBlocks(copy);
            }
            if (engineRef.current) {
              engineRef.current.selectedBlockId = blockId;
            }
          }}
          onActivatePowerSlot={activatePowerSlot}
          onActivatePowerById={activatePowerById}
          onEquipPower={handleEquipPower}
          onOpenModal={(m) => {
            document.exitPointerLock?.();
            setActiveModal(m);
          }}
          onToggleChat={() => setChatOpen((o) => !o)}
          onSendChat={(text) => mpRef.current?.sendChat(text)}
          onSaveWorld={handleSaveWorld}
          onExitToMenu={handleExitToMenu}
          onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onTouchLook={(dx, dy) => engineRef.current?.rotateCameraBy(dx, dy)}
          onTouchJump={() =>
            engineRef.current?.triggerJump(
              gameMode === 'creative' ||
                profile.unlockedPowers.includes('flight') ||
                Boolean(CHARACTER_MAP[profile.activeCharacterId]?.traits.canFly)
            )
          }
          onTouchBreak={() => engineRef.current?.triggerBreakAction(true)}
          onTouchPlace={() => engineRef.current?.triggerPlaceAction()}
        />
      )}

      {profile && (
        <Modals
          activeModal={activeModal}
          onClose={() => setActiveModal(null)}
          profile={profile}
          inventory={inventory}
          hotbarIndex={hotbarIndex}
          mode={activeWorld ? gameMode : selectedMode}
          inWorld={Boolean(activeWorld)}
          onSelectHotbarBlock={(blockId) => {
            const copy = [...hotbarBlocks];
            const existingIdx = copy.indexOf(blockId);
            if (existingIdx !== -1) {
              setHotbarIndex(existingIdx);
            } else {
              copy[hotbarIndex] = blockId;
              setHotbarBlocks(copy);
            }
            if (engineRef.current) {
              engineRef.current.selectedBlockId = blockId;
            }
          }}
          onCraftRecipe={handleCraftRecipe}
          onDeployBlueprint={(bp) => engineRef.current?.deployBlueprint(bp)}
          onUnlockPower={handleUnlockPower}
          onUpgradePower={handleUpgradePower}
          onEquipPower={handleEquipPower}
          onUsePower={activatePowerById}
          onSelectCharacter={handleSelectCharacter}
          onSelectNormalAvatar={handleSelectNormalAvatar}
          onBuyCharacter={handleBuyCharacter}
          onActivateStone={activateStoneById}
          onGauntletSnap={triggerGauntletSnap}
          onSpawnBoss={(idx) => engineRef.current?.spawnBoss(idx)}
          onSelectSuit={handleSelectSuit}
          onBuySuit={handleBuySuit}
          onJoinFriendWorld={async (worldId, roomCode) => {
            const localMatch =
              publicWorlds.find((w) => w.id === worldId) ||
              myWorlds.find((w) => w.id === worldId);
            if (localMatch) {
              handleJoinWorld(localMatch);
              return;
            }
            try {
              const fetched = roomCode
                ? await findWorldById(worldId).catch(() => findWorldByCode(roomCode))
                : await findWorldById(worldId);
              handleJoinWorld(fetched);
            } catch {
              setSavingToast('Unable to locate friend room.');
              window.setTimeout(() => setSavingToast(null), 2600);
            }
          }}
          activeWorldId={activeWorld?.id}
          activeWorldName={activeWorld?.name}
          onUpdateProfileMeta={async (patch) => {
            const updated = await saveProfileToServer(patch);
            const hydrated = hydrateProfileArmourStones(updated);
            setProfile(hydrated);
            profileRef.current = hydrated;
          }}
          onRecoveryKeyGenerated={(key) => setRecoveryKeyBanner(key)}
          onInvitesChanged={(list) => setInvites(list)}
          settings={settings}
          enemiesEnabled={enemiesEnabled}
          onToggleEnemies={handleToggleEnemies}
          activeWeapon={activeWeapon}
          unlockedWeapons={unlockedWeapons}
          onSelectOrBuyWeapon={handleSelectOrBuyWeapon}
          avatarAppearance={avatarAppearance}
          transformForm={transformForm}
          shieldEquipped={shieldEquipped}
          shieldState={vitals.shieldState || (shieldEquipped ? 'equipped' : 'none')}
          onChangeAvatarAppearance={handleChangeAvatarAppearance}
          onChangeTransformForm={handleChangeTransformForm}
          onToggleShieldEquip={handleToggleShieldEquip}
          onThrowShield={handleThrowShield}
          onToggleShieldBlock={handleToggleShieldBlock}
          onSwitchModal={(m) => setActiveModal(m)}
          ownedPets={ownedPets}
          activePetId={activePetId}
          petSummoned={petSummoned}
          onEquipPet={handleEquipPet}
          onTogglePetSummon={handleTogglePetSummon}
          onDismissPet={handleDismissPet}
          onRenamePet={handleRenamePet}
          onChangePetCollar={handleChangePetCollar}
          onReleasePet={handleReleasePet}
          onAdoptPet={handleAdoptPet}
          unlockedVehicles={unlockedVehicles}
          selectedVehicleId={selectedVehicleId}
          activeVehicleId={activeVehicleId}
          onUnlockVehicle={handleUnlockVehicle}
          onSpawnAndRideVehicle={handleSpawnAndRideVehicle}
          onParkVehicleNearby={handleParkVehicleNearby}
          onStoreVehicle={handleStoreVehicle}
          onUpgradeSuit={handleUpgradeSuit}
          onRecruitVillain={handleRecruitVillain}
          onToggleCompanion={handleToggleCompanion}
          onClaimChallenge={handleClaimChallenge}
          onUpgradeVillain={handleUpgradeVillainMastery}
          onClaimVillainMission={handleClaimVillainMission}
          onBecomeVillain={handleBecomeVillain}
          onSwitchToHeroOrNormal={handleSwitchToHeroOrNormal}
          onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
          onChangeMode={(m) => {
            if (activeWorld) {
              setGameMode(m);
              engineRef.current?.setMode(m);
            } else {
              setSelectedMode(m);
            }
          }}
        />
      )}

      {/* PRE-GAME ENEMIES WARNING PROMPT */}
      {pendingJoin && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0b1224] border border-sky-400/40 shadow-2xl p-6 space-y-5 text-center">
            <div className="space-y-2 flex flex-col items-center">
              <img
                src="/logo-icon.png"
                alt="THE ULTIMATE BLOCKVERSE .io emblem"
                width={44}
                height={44}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl border border-sky-400/40 shadow"
              />
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-bold uppercase tracking-wider">
                THE ULTIMATE BLOCKVERSE .io
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                Do you want enemies in your game?
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Entering <span className="text-white font-semibold">{pendingJoin.world.name}</span>{' '}
                (<span className="capitalize text-cyan-300">{pendingJoin.mode.replaceAll('_', ' ')}</span>).
                Enabling enemies spawns hostile villain opponents that attack you. Friendly animals
                stay in both modes, and you can change this anytime in Settings.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => confirmJoinWorld(true)}
                className="py-3 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-display font-bold text-sm shadow-lg transition-colors"
              >
                Yes, Enable Enemies
              </button>
              <button
                onClick={() => confirmJoinWorld(false)}
                className="py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm shadow-lg transition-colors"
              >
                No, Peaceful Mode
              </button>
            </div>

            <button
              onClick={() => setPendingJoin(null)}
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Cancel & go back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
