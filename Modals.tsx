import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Coins,
  Copy,
  Gem,
  Hammer,
  KeyRound,
  Lock,
  Mail,
  Search,
  Send,
  Server,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  AvatarAppearance,
  CharacterRarity,
  Faction,
  FriendStatus,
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
  TransformForm,
  WeatherType,
} from '../shared/types.ts';
import {
  ALL_PLACEABLE_BLOCKS,
  BLOCKS,
  CRAFTING_RECIPES,
  type CraftingRecipe,
} from '../game/blocks.ts';
import { BLUEPRINTS, type StructureBlueprint } from '../game/blueprints.ts';
import { BOSS_TEMPLATES } from '../game/bosses.ts';
import { CHARACTERS, CHARACTER_MAP } from '../game/characters.ts';
import {
  GAUNTLET_SNAP_KEY,
  INFINITY_STONES,
  POWER_SLOT_KEYS,
} from '../game/infinityStones.ts';
import {
  ACHIEVEMENTS,
  MISSIONS,
  POWERS,
  POWER_LIST,
  SUITS,
  xpForNextLevel,
} from '../game/powers.ts';
import {
  addFriend,
  checkServerHealth,
  dismissRoomInvite,
  fetchFriends,
  fetchRoomInvites,
  getCustomServerUrl,
  regenerateRecoveryCode,
  removeFriend,
  sendRoomInvite,
  setCustomServerUrl,
} from '../services/api.ts';
import { HeroPreview3D } from './HeroPreview3D.tsx';
import { AVATAR_COLORS, AVATAR_PRESETS, PlayerAvatar } from './PlayerAvatar.tsx';
import { WeaponGalleryPanel } from './WeaponGalleryModal.tsx';
import type { WeaponId } from '../game/weapons.ts';
import { AvatarPanel, GaragePanel, PetsPanel } from './FeaturePanels.tsx';
import type { VehicleDef } from '../game/vehicles.ts';
import { DEFAULT_AVATAR_APPEARANCE } from '../game/playerModel.ts';
import { getSuitTransformSpec } from '../game/suitTransform.ts';
import {
  LevelProgressPanel,
  SuitWorkshopPanel,
  VillainShopPanel,
} from './ProgressionPanels.tsx';
import { VillainHqModal } from './VillainHqModal.tsx';

export type ActiveModalType =
  | null
  | 'inventory'
  | 'powers'
  | 'weapons'
  | 'characters'
  | 'gauntlet'
  | 'customize'
  | 'avatar'
  | 'vehicles'
  | 'pets'
  | 'level'
  | 'workshop'
  | 'villains'
  | 'villain_hq'
  | 'missions'
  | 'friends'
  | 'settings';

const RARITY_COLOR: Record<CharacterRarity, string> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#a855f7',
  legendary: '#f59e0b',
  cosmic: '#f43f5e',
};

const ALL_MODES: { id: GameMode; label: string }[] = [
  { id: 'creative', label: 'Creative Sandbox' },
  { id: 'survival', label: 'Survival' },
  { id: 'superhero', label: 'Superhero Story' },
  { id: 'villain', label: 'Villain Story' },
  { id: 'heroes_vs_villains', label: 'Heroes vs Villains' },
  { id: 'multiplayer', label: 'Multiplayer' },
  { id: 'boss_battle', label: 'Boss Battle' },
  { id: 'free_roam', label: 'Free Roam' },
  { id: 'team_missions', label: 'Team Missions' },
];

interface ModalsProps {
  activeModal: ActiveModalType;
  onClose: () => void;
  profile: PlayerProfile;
  inventory: InventoryItem[];
  hotbarIndex: number;
  mode: GameMode;
  inWorld: boolean;
  onSelectHotbarBlock: (blockId: number) => void;
  onCraftRecipe: (recipe: CraftingRecipe) => void;
  onDeployBlueprint: (bp: StructureBlueprint) => void;
  onUnlockPower: (powerId: PowerId) => void;
  onUpgradePower: (powerId: PowerId) => void;
  onEquipPower: (slotIdx: number, powerId: PowerId) => void;
  onUsePower?: (powerId: PowerId) => void;
  onSelectCharacter: (characterId: string) => void;
  onSelectNormalAvatar?: () => void;
  onBuyCharacter: (characterId: string) => void;
  onActivateStone: (stoneId: InfinityStoneId) => void;
  onGauntletSnap: () => void;
  onSpawnBoss: (templateIdx: number) => void;
  onSelectSuit: (suitId: SuitId) => void;
  onBuySuit: (suitId: SuitId) => void;
  onJoinFriendWorld: (worldId: string, roomCode?: string) => void;
  activeWorldId?: string;
  activeWorldName?: string;
  onUpdateProfileMeta?: (patch: {
    avatarId?: string;
    avatarColor?: string;
    avatarUrl?: string;
    email?: string;
  }) => Promise<void>;
  onRecoveryKeyGenerated?: (key: string) => void;
  onInvitesChanged?: (invites: RoomInvite[]) => void;
  settings: {
    renderDistance: number;
    weather: WeatherType;
    timeOfDay: number;
    soundEnabled: boolean;
    touchControls: boolean;
    thirdPerson: boolean;
    graphicsQuality?: GraphicsQuality;
  };
  enemiesEnabled?: boolean;
  onToggleEnemies?: (enabled: boolean) => void;
  activeWeapon?: WeaponId;
  unlockedWeapons?: WeaponId[];
  onSelectOrBuyWeapon?: (weaponId: WeaponId) => void;
  // Realistic Avatar, Transformation & Star-Shield
  avatarAppearance?: AvatarAppearance;
  transformForm?: TransformForm;
  shieldEquipped?: boolean;
  shieldState?: ShieldState;
  onChangeAvatarAppearance?: (next: AvatarAppearance) => void;
  onChangeTransformForm?: (form: TransformForm) => void;
  onToggleShieldEquip?: () => void;
  onThrowShield?: () => void;
  onToggleShieldBlock?: () => void;
  onSwitchModal?: (modal: ActiveModalType) => void;
  // Removable Pets
  ownedPets?: OwnedPet[];
  activePetId?: string | null;
  petSummoned?: boolean;
  onEquipPet?: (petId: string | null) => void;
  onTogglePetSummon?: () => void;
  onDismissPet?: () => void;
  onRenamePet?: (petId: string, name: string) => void;
  onChangePetCollar?: (petId: string, color: string) => void;
  onReleasePet?: (petId: string) => void;
  onAdoptPet?: (species: PetSpecies, cost: number) => void;
  // Vehicles
  unlockedVehicles?: string[];
  selectedVehicleId?: string;
  activeVehicleId?: string | null;
  onUnlockVehicle?: (vehicle: VehicleDef) => void;
  onSpawnAndRideVehicle?: (vehicleId: string) => void;
  onParkVehicleNearby?: (vehicleId: string) => void;
  onStoreVehicle?: () => void;
  // Level-Up, Suit Upgrade Workshop & Villain NPC Shop
  onUpgradeSuit?: (characterId: string) => Promise<SuitTier>;
  onRecruitVillain?: (villainId: string) => Promise<void>;
  onToggleCompanion?: (villainId: string, action: 'summon' | 'dismiss') => Promise<void>;
  onClaimChallenge?: (challengeId: string) => Promise<void>;
  // Playable Villain HQ & Evil System
  onUpgradeVillain?: (villainId: string) => Promise<void>;
  onClaimVillainMission?: (missionId: string) => Promise<void>;
  onBecomeVillain?: (villainId: string) => void;
  onSwitchToHeroOrNormal?: () => void;
  onUpdateSettings: (patch: Partial<ModalsProps['settings']>) => void;
  onChangeMode: (mode: GameMode) => void;
}

export function Modals({
  activeModal,
  onClose,
  profile,
  inventory,
  mode,
  inWorld,
  onSelectHotbarBlock,
  onCraftRecipe,
  onDeployBlueprint,
  onUnlockPower,
  onUpgradePower,
  onEquipPower,
  onUsePower,
  onSelectCharacter,
  onSelectNormalAvatar,
  onBuyCharacter,
  onActivateStone,
  onGauntletSnap,
  onSpawnBoss,
  onSelectSuit,
  onBuySuit,
  onJoinFriendWorld,
  activeWorldId,
  activeWorldName,
  onUpdateProfileMeta,
  onRecoveryKeyGenerated,
  onInvitesChanged,
  settings,
  enemiesEnabled = true,
  onToggleEnemies,
  activeWeapon = 'hand',
  unlockedWeapons = [],
  onSelectOrBuyWeapon,
  avatarAppearance = DEFAULT_AVATAR_APPEARANCE,
  transformForm = 'civilian',
  shieldEquipped = false,
  shieldState = 'none',
  onChangeAvatarAppearance,
  onChangeTransformForm,
  onToggleShieldEquip,
  onThrowShield,
  onToggleShieldBlock,
  onSwitchModal,
  ownedPets = [],
  activePetId = null,
  petSummoned = false,
  onEquipPet,
  onTogglePetSummon,
  onDismissPet,
  onRenamePet,
  onChangePetCollar,
  onReleasePet,
  onAdoptPet,
  unlockedVehicles = ['star_cycle'],
  selectedVehicleId = 'star_cycle',
  activeVehicleId = null,
  onUnlockVehicle,
  onSpawnAndRideVehicle,
  onParkVehicleNearby,
  onStoreVehicle,
  onUpgradeSuit,
  onRecruitVillain,
  onToggleCompanion,
  onClaimChallenge,
  onUpgradeVillain,
  onClaimVillainMission,
  onBecomeVillain,
  onSwitchToHeroOrNormal,
  onUpdateSettings,
  onChangeMode,
}: ModalsProps) {
  const [invTab, setInvTab] = useState<'blocks' | 'craft' | 'blueprints'>('blocks');
  const [selectedPowerForEquip, setSelectedPowerForEquip] = useState<PowerId | null>(null);
  const [charSearch, setCharSearch] = useState('');
  const [charFaction, setCharFaction] = useState<'all' | Faction>('all');
  const [charRarity, setCharRarity] = useState<'all' | CharacterRarity>('all');

  const [friends, setFriends] = useState<FriendStatus[]>([]);
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [friendInput, setFriendInput] = useState('');
  const [friendMsg, setFriendMsg] = useState<string | null>(null);
  const [friendErr, setFriendErr] = useState<string | null>(null);

  const [avatarUrlInput, setAvatarUrlInput] = useState(profile.avatarUrl || '');
  const [emailInput, setEmailInput] = useState(profile.email || '');
  const [profileSaveMsg, setProfileSaveMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [newRecoveryKey, setNewRecoveryKey] = useState<string | null>(null);

  const [serverUrlInput, setServerUrlInput] = useState(() => getCustomServerUrl());
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const [serverTesting, setServerTesting] = useState(false);

  useEffect(() => {
    setAvatarUrlInput(profile.avatarUrl || '');
    setEmailInput(profile.email || '');
  }, [profile.avatarUrl, profile.email]);

  useEffect(() => {
    if (activeModal === 'friends') {
      fetchFriends()
        .then(setFriends)
        .catch(() => setFriends([]));
      fetchRoomInvites()
        .then((list) => {
          setInvites(list);
          onInvitesChanged?.(list);
        })
        .catch(() => setInvites([]));
    }
  }, [activeModal, onInvitesChanged]);

  if (!activeModal) return null;

  const getCount = (blockId: number) =>
    inventory.find((i) => i.blockId === blockId)?.count ?? 0;

  const handleAddFriend = async () => {
    if (!friendInput.trim()) return;
    setFriendErr(null);
    setFriendMsg(null);
    try {
      await addFriend(friendInput.trim());
      const updated = await fetchFriends();
      setFriends(updated);
      setFriendMsg(`Added ${friendInput.trim()} to friends.`);
      setFriendInput('');
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'Unable to add friend');
    }
  };

  const handleRemoveFriend = async (uname: string) => {
    setFriendErr(null);
    setFriendMsg(null);
    try {
      await removeFriend(uname);
      setFriends((prev) => prev.filter((f) => f.username.toLowerCase() !== uname.toLowerCase()));
      setFriendMsg(`Removed ${uname}.`);
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'Unable to remove friend');
    }
  };

  const handleInviteFriend = async (uname: string) => {
    if (!activeWorldId) {
      setFriendErr('Enter a world first to invite a friend directly to your room.');
      return;
    }
    setFriendErr(null);
    setFriendMsg(null);
    try {
      await sendRoomInvite(uname, activeWorldId);
      setFriendMsg(`Invited ${uname} to ${activeWorldName || 'your world'}!`);
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'Unable to send invite');
    }
  };

  const handleDismissInvite = async (inviteId: string) => {
    try {
      await dismissRoomInvite(inviteId);
    } catch {
      // ignore
    }
    const next = invites.filter((i) => i.id !== inviteId);
    setInvites(next);
    onInvitesChanged?.(next);
  };

  const filteredCharacters = CHARACTERS.filter((c) => {
    if (charFaction !== 'all' && c.faction !== charFaction) return false;
    if (charRarity !== 'all' && c.rarity !== charRarity) return false;
    if (
      charSearch.trim() &&
      !c.name.toLowerCase().includes(charSearch.trim().toLowerCase()) &&
      !c.description.toLowerCase().includes(charSearch.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const activeChar = CHARACTER_MAP[profile.activeCharacterId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-[#0d1320] border border-white/15 rounded-xl shadow-2xl overflow-hidden text-slate-100">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0a0f1a]">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              {activeModal === 'inventory' && 'Inventory, Crafting & Blueprints'}
              {activeModal === 'powers' && `Superpower Arsenal (${POWER_LIST.length} Abilities)`}
              {activeModal === 'weapons' && 'Weapon Gallery & Armory (66 Weapons)'}
              {activeModal === 'characters' && `Multiverse Roster (${CHARACTERS.length} Heroes & Villains)`}
              {activeModal === 'gauntlet' && 'Cosmic Infinity Gauntlet (6 Stones)'}
              {activeModal === 'customize' && 'Multiverse Variant Armor'}
              {activeModal === 'avatar' && 'Realistic Avatar, Hero Suits & Hulk Form'}
              {activeModal === 'vehicles' && 'Vehicle Garage (8 Driveable & Flying Rides)'}
              {activeModal === 'pets' && 'Pet Inventory & Companion Manager'}
              {activeModal === 'level' && 'Player Level, XP & Challenges'}
              {activeModal === 'workshop' && 'Superhero Suit Upgrade Workshop (5 Tiers)'}
              {activeModal === 'villains' && 'Villain NPC Recruitment Shop (10 Allies)'}
              {activeModal === 'villain_hq' && 'Villain Headquarters & Evil Powers Arena'}
              {activeModal === 'missions' && 'Story Missions & Achievements'}
              {activeModal === 'friends' && 'Friends & Squad'}
              {activeModal === 'settings' && 'Game Modes, Bosses & Graphics'}
            </h2>
            <span className="text-xs text-slate-400 font-mono-num">
              Lv.{profile.level} · {profile.coins} Coins
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 custom-scroll">
          {/* CHARACTERS ROSTER */}
          {activeModal === 'characters' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-900/90 border border-white/10">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={charSearch}
                    onChange={(e) => setCharSearch(e.target.value)}
                    placeholder={`Search ${CHARACTERS.filter((c) => c.faction === 'hero').length} Heroes & ${CHARACTERS.filter((c) => c.faction === 'villain').length} Villains...`}
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-white/10">
                  {(
                    [
                      { id: 'all', label: `All (${CHARACTERS.length})` },
                      {
                        id: 'hero',
                        label: `Superheroes (${CHARACTERS.filter((c) => c.faction === 'hero').length})`,
                      },
                      {
                        id: 'villain',
                        label: `Villains (${CHARACTERS.filter((c) => c.faction === 'villain').length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setCharFaction(f.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        charFaction === f.id
                          ? f.id === 'villain'
                            ? 'bg-rose-500 text-white'
                            : 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <select
                  value={charRarity}
                  onChange={(e) => setCharRarity(e.target.value as 'all' | CharacterRarity)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="all">All Rarities</option>
                  <option value="common">Common</option>
                  <option value="rare">Rare</option>
                  <option value="epic">Epic</option>
                  <option value="legendary">Legendary</option>
                  <option value="cosmic">Cosmic</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-sky-400/35 bg-sky-950/30">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <span>Normal Human Avatar (Steve-Style)</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase">
                      Always Unlocked
                    </span>
                    {transformForm === 'civilian' && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500 text-slate-950 text-[10px] font-bold uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Unlocked Characters:{' '}
                    <span className="font-mono-num font-bold text-amber-300">
                      {profile.unlockedCharacters.length} / {CHARACTERS.length}
                    </span>{' '}
                    · Unlock a hero or villain with coins or missions to activate their unique 3D suit-up animation!
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSwitchModal?.('villain_hq')}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/40 text-xs font-bold text-rose-200 transition-colors"
                  >
                    Open Villain HQ
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchModal?.('avatar')}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-sky-200"
                  >
                    Customize Steve
                  </button>
                  {onSelectNormalAvatar && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNormalAvatar();
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
                    >
                      Use Normal Avatar
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredCharacters.map((c) => {
                  const unlocked = profile.unlockedCharacters.includes(c.id);
                  const active =
                    profile.activeCharacterId === c.id && transformForm !== 'civilian';
                  const canAfford =
                    !c.isSecret &&
                    profile.coins >= c.costCoins &&
                    profile.level >= c.requiredLevel;
                  const rColor = RARITY_COLOR[c.rarity];
                  const primaryHex = `#${c.colors.primary.toString(16).padStart(6, '0')}`;
                  const accentHex = `#${c.colors.accent.toString(16).padStart(6, '0')}`;
                  const tSpec = getSuitTransformSpec(c.id);

                  return (
                    <div
                      key={c.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                        active
                          ? c.faction === 'villain'
                            ? 'bg-rose-500/12 border-rose-400/75'
                            : 'bg-cyan-500/12 border-cyan-400/75'
                          : unlocked
                            ? 'bg-slate-900/90 border-emerald-500/25'
                            : 'bg-slate-950/85 border-white/10'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-9 h-9 rounded-lg border border-white/20 shrink-0 flex items-center justify-center"
                              style={{
                                background: `linear-gradient(135deg, ${primaryHex} 55%, ${accentHex} 100%)`,
                                opacity: unlocked ? 1 : 0.6,
                              }}
                            >
                              {!unlocked && <Lock className="w-4 h-4 text-white drop-shadow" />}
                            </div>
                            <div className="min-w-0">
                              <div className="font-display font-bold text-white truncate flex items-center gap-1.5">
                                {c.name}
                                {c.isSecret && (
                                  <span className="text-[10px] font-sans text-amber-400">
                                    · SECRET
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-semibold text-cyan-300/90 truncate">
                                {c.isPowerfulVillain ? 'Powerful Apex Villain' : `Suit-Up: ${tSpec.label}`}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-0.5 shrink-0">
                            <span
                              className="text-[10px] font-bold uppercase"
                              style={{ color: rColor }}
                            >
                              {c.rarity}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                unlocked
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {unlocked ? 'Unlocked' : 'Locked'}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-300 leading-snug line-clamp-2">
                          {c.description}
                        </p>

                        <div className="text-[11px] font-mono-num text-slate-400">
                          {c.faction === 'hero' ? 'Hero' : 'Villain'} · HP {c.traits.maxHealth} ·{' '}
                          {c.traits.canFly ? 'Flight' : c.traits.wallCrawl ? 'Wall Crawl' : `${c.traits.speedMult.toFixed(1)}x Spd`}
                        </div>

                        <div className="text-[11px] text-amber-300/90 truncate">
                          Abilities: {c.abilities.map((ab) => POWERS[ab]?.name.split(' ')[0]).join(' · ')}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                        {unlocked ? (
                          <button
                            onClick={() => {
                              onSelectCharacter(c.id);
                              onClose();
                            }}
                            className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-white'
                            }`}
                          >
                            {active ? 'Equipped Character' : 'Select & Transform'}
                          </button>
                        ) : c.isSecret ? (
                          <div className="w-full py-2 rounded-lg bg-slate-950 border border-amber-500/30 text-center text-xs font-semibold text-amber-400">
                            Secret Unlock via Story Mission
                          </div>
                        ) : (
                          <button
                            disabled={!canAfford}
                            onClick={() => {
                              Promise.resolve(onBuyCharacter(c.id)).catch(() => {});
                            }}
                            className={`w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            {profile.level < c.requiredLevel
                              ? `Requires Lv.${c.requiredLevel} (${c.costCoins}c)`
                              : `Unlock (${c.costCoins} Coins)`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* INFINITY GAUNTLET & 6 COSMIC STONES */}
          {activeModal === 'gauntlet' && (
            <div className="space-y-6">
              <div className="p-5 rounded-xl bg-slate-900/90 border border-amber-400/30 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    Bound to Armour: {SUITS[profile.activeSuit]?.name ?? profile.activeSuit}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white mt-0.5">
                    {profile.collectedStones.length} / 6 Infinity Stones Collected
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Each armour keeps its own claimed stones permanently. Switch back to any armour in Suits to reuse its stones.
                  </p>
                </div>

                <button
                  disabled={!inWorld || (profile.collectedStones.length < 6 && mode !== 'creative')}
                  onClick={() => {
                    onGauntletSnap();
                    onClose();
                  }}
                  className={`px-6 py-3 rounded-xl font-display font-bold text-sm flex items-center gap-2 transition-colors ${
                    inWorld && (profile.collectedStones.length >= 6 || mode === 'creative')
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  {profile.collectedStones.length >= 6 || mode === 'creative'
                    ? `Cosmic Convergence [${GAUNTLET_SNAP_KEY}]`
                    : `Need ${6 - profile.collectedStones.length} More Stones [${GAUNTLET_SNAP_KEY}]`}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {INFINITY_STONES.map((stone) => {
                  const collected = profile.collectedStones.includes(stone.id);
                  return (
                    <div
                      key={stone.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                        collected
                          ? 'bg-slate-900/95 border-white/20'
                          : 'bg-slate-950/80 border-white/10 opacity-85'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Gem className="w-5 h-5" style={{ color: stone.color }} />
                            <div>
                              <div className="font-display font-bold text-white">{stone.name}</div>
                              <div className="text-[11px] text-slate-400">{stone.title}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-[11px] font-mono-num font-bold text-white">
                              Key {stone.hotkey}
                            </span>
                            <span
                              className="text-xs font-mono-num font-semibold"
                              style={{ color: collected || mode === 'creative' ? stone.color : '#64748b' }}
                            >
                              {collected ? 'Claimed' : mode === 'creative' ? 'Creative' : 'Unclaimed'}
                            </span>
                          </div>
                        </div>
                        <div className="text-xs font-semibold" style={{ color: stone.color }}>
                          {stone.abilityName}
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{stone.description}</p>
                        <div className="text-[11px] font-mono-num text-slate-400">
                          Shrine Coords: X={stone.shrineCoords.x}, Z={stone.shrineCoords.z}
                        </div>
                      </div>

                      <button
                        disabled={(!collected && mode !== 'creative') || !inWorld}
                        onClick={() => {
                          onActivateStone(stone.id);
                          onClose();
                        }}
                        className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                          (collected || mode === 'creative') && inWorld
                            ? 'bg-white/15 hover:bg-amber-500 hover:text-slate-950 text-white'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!collected && mode !== 'creative'
                          ? `Locate Shrine · Key [${stone.hotkey}]`
                          : inWorld
                          ? `Channel Stone Power [${stone.hotkey}]`
                          : 'Enter a World to Use'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* INVENTORY, CRAFTING & BLUEPRINTS */}
          {activeModal === 'inventory' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
                  <button
                    onClick={() => setInvTab('blocks')}
                    className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                      invTab === 'blocks'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Block Catalog
                  </button>
                  <button
                    onClick={() => setInvTab('craft')}
                    className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                      invTab === 'craft'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Crafting Bench
                  </button>
                  <button
                    onClick={() => setInvTab('blueprints')}
                    className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                      invTab === 'blueprints'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    HQ & Castle Blueprints
                  </button>
                </div>
                <div className="text-xs text-slate-400">
                  {mode === 'creative'
                    ? 'Creative Mode: Unlimited blocks · Breaking blocks increases stock'
                    : 'Break blocks to increase stock · Place blocks to build'}
                </div>
              </div>

              {invTab === 'blocks' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {ALL_PLACEABLE_BLOCKS.map((blk) => {
                    const count = getCount(blk.id);
                    const available = mode === 'creative' || count > 0;
                    return (
                      <button
                        key={blk.id}
                        disabled={!available}
                        onClick={() => {
                          onSelectHotbarBlock(blk.id);
                          onClose();
                        }}
                        className={`flex flex-col items-start p-3 rounded-lg border text-left transition-colors ${
                          available
                            ? 'bg-slate-900/90 border-white/10 hover:border-amber-400/60 cursor-pointer'
                            : 'bg-slate-950/60 border-white/5 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-2">
                          <div
                            className="w-8 h-8 rounded border border-white/20"
                            style={{
                              background: `linear-gradient(135deg, ${blk.color} 55%, ${blk.secondaryColor} 100%)`,
                            }}
                          />
                          <span className="font-mono-num text-xs text-slate-300">
                            {mode === 'creative' && count === 0 ? '∞' : `x${count}`}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-white truncate w-full">
                          {blk.name}
                        </div>
                        <div className="text-[11px] text-slate-400 capitalize">
                          {blk.rarity} · {blk.category}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : invTab === 'craft' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {CRAFTING_RECIPES.map((recipe) => {
                    const outBlock = BLOCKS[recipe.outputBlockId];
                    const canCraft =
                      mode === 'creative' ||
                      recipe.ingredients.every((ing) => getCount(ing.blockId) >= ing.count);
                    return (
                      <div
                        key={recipe.id}
                        className="flex items-center justify-between gap-4 p-4 rounded-lg bg-slate-900/90 border border-white/10"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-7 h-7 rounded shrink-0 border border-white/20"
                              style={{ backgroundColor: outBlock?.color }}
                            />
                            <span className="font-semibold text-white truncate">
                              {recipe.name}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">{recipe.description}</p>
                          <div className="flex flex-wrap gap-2 pt-1 text-xs font-mono-num">
                            {recipe.ingredients.map((ing) => {
                              const have = getCount(ing.blockId);
                              const ok = mode === 'creative' || have >= ing.count;
                              return (
                                <span
                                  key={ing.blockId}
                                  className={ok ? 'text-emerald-400' : 'text-rose-400'}
                                >
                                  {BLOCKS[ing.blockId]?.name}:{' '}
                                  {mode === 'creative' && have === 0 ? '∞' : have}/{ing.count}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                        <button
                          disabled={!canCraft}
                          onClick={() => onCraftRecipe(recipe)}
                          className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                            canCraft
                              ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Hammer className="w-4 h-4" />
                          Craft
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {BLUEPRINTS.map((bp) => (
                    <div
                      key={bp.id}
                      className="p-4 rounded-xl bg-slate-900/90 border border-white/10 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-5 h-5 text-emerald-400" />
                          <h4 className="font-display font-bold text-white">{bp.name}</h4>
                        </div>
                        <p className="text-xs text-slate-300">{bp.description}</p>
                        <div className="text-[11px] font-mono-num text-slate-400">
                          {bp.blocks.length} voxel blocks · Synced to multiplayer
                        </div>
                      </div>
                      <button
                        disabled={!inWorld}
                        onClick={() => {
                          onDeployBlueprint(bp);
                          onClose();
                        }}
                        className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                          inWorld
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {inWorld ? 'Construct at Crosshair' : 'Enter a World to Construct'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SUPERPOWER COLLECTION */}
          {activeModal === 'powers' && (
            <div className="space-y-6">
              <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold text-white">
                    Active Ability Loadout (8 Keys: {POWER_SLOT_KEYS.join(', ')})
                  </div>
                  <div className="text-xs text-slate-400">
                    {selectedPowerForEquip
                      ? `Select a slot for ${POWERS[selectedPowerForEquip].name}`
                      : 'Click any key button below to equip'}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {POWER_SLOT_KEYS.map((keyLabel, idx) => {
                    const equippedId = profile.equippedPowers[idx];
                    const pDef = equippedId ? POWERS[equippedId] : null;
                    return (
                      <button
                        key={keyLabel}
                        onClick={() => {
                          if (selectedPowerForEquip) {
                            onEquipPower(idx, selectedPowerForEquip);
                            setSelectedPowerForEquip(null);
                          }
                        }}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          selectedPowerForEquip
                            ? 'border-amber-400 bg-amber-500/10 cursor-pointer'
                            : 'border-white/10 bg-slate-950/80'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-0.5">
                          <span className="font-mono-num font-bold text-amber-300">[{keyLabel}]</span>
                          {pDef && (
                            <span style={{ color: pDef.color }}>
                              Lv.{profile.powerLevels[pDef.id] || 1}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          {pDef ? pDef.name : 'Empty Slot'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[...POWER_LIST]
                  .sort((a, b) => {
                    const au = profile.unlockedPowers.includes(a.id) ? 0 : 1;
                    const bu = profile.unlockedPowers.includes(b.id) ? 0 : 1;
                    return au - bu;
                  })
                  .map((p) => {
                  const unlocked = profile.unlockedPowers.includes(p.id);
                  const boundIdx = profile.equippedPowers.indexOf(p.id);
                  const lv = profile.powerLevels[p.id] || 1;
                  const upgradeCost = lv * 140;
                  const canAffordUnlock =
                    profile.coins >= p.unlockCostCoins && profile.level >= p.requiredLevel;
                  const canAffordUpgrade = lv < 5 && profile.coins >= upgradeCost;

                  return (
                    <div
                      key={p.id}
                      className={`p-4 rounded-lg border flex flex-col justify-between gap-3 ${
                        unlocked
                          ? 'bg-slate-900/95 border-emerald-400/25'
                          : 'bg-slate-900/80 border-white/10'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2">
                            <Zap className="w-4 h-4 shrink-0" style={{ color: p.color }} />
                            <h3 className="font-display text-base font-bold text-white">
                              {p.name}
                            </h3>
                          </div>
                          <span
                            className={`text-xs font-mono-num ${
                              unlocked ? 'text-emerald-300' : 'text-slate-400'
                            }`}
                          >
                            {unlocked ? `Unlocked · Lv.${lv}/5` : `Req Lv.${p.requiredLevel}`}
                          </span>
                        </div>
                        <div className="text-xs font-medium mb-1.5" style={{ color: p.color }}>
                          {p.tagline} · {p.energyCost} Energy · {p.cooldown}s CD
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{p.description}</p>
                        {!unlocked && (
                          <p className="text-[11px] text-slate-400 mt-1.5">
                            Unlock: {p.unlockHint}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                        {unlocked ? (
                          <>
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-slate-400 mr-0.5">Equip:</span>
                              {POWER_SLOT_KEYS.map((k, sIdx) => (
                                <button
                                  key={k}
                                  onClick={() => {
                                    onEquipPower(sIdx, p.id);
                                    setSelectedPowerForEquip(null);
                                  }}
                                  title={`Equip ${p.name} to Slot ${k}`}
                                  className={`px-1.5 py-1 rounded text-[10px] font-mono-num font-bold transition-colors ${
                                    boundIdx === sIdx
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-white'
                                  }`}
                                >
                                  {k}
                                </button>
                              ))}
                              {inWorld && onUsePower && (
                                <button
                                  onClick={() => {
                                    onUsePower(p.id);
                                    onClose();
                                  }}
                                  className="ml-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                                >
                                  Use
                                </button>
                              )}
                            </div>
                            <button
                              disabled={!canAffordUpgrade}
                              onClick={() => onUpgradePower(p.id)}
                              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                                lv >= 5
                                  ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                                  : canAffordUpgrade
                                  ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {lv >= 5 ? 'Maxed' : `Upgrade (${upgradeCost}c)`}
                            </button>
                          </>
                        ) : (
                          <button
                            disabled={!canAffordUnlock}
                            onClick={() => onUnlockPower(p.id)}
                            className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              canAffordUnlock
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Unlock Now ({p.unlockCostCoins} Coins)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SUIT & ARMOR CUSTOMIZATION */}
          {activeModal === 'customize' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
              <div className="md:col-span-5 h-80 md:h-auto min-h-[320px] rounded-xl bg-slate-950 border border-white/10 overflow-hidden relative">
                <HeroPreview3D
                  suitId={profile.activeSuit}
                  characterId={profile.activeCharacterId}
                />
                <div className="absolute bottom-3 left-3 right-3 text-center">
                  <div className="font-display font-bold text-white">
                    {activeChar?.name || SUITS[profile.activeSuit]?.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {activeChar?.originalTitle || SUITS[profile.activeSuit]?.title}
                  </div>
                </div>
              </div>
              <div className="md:col-span-7 space-y-3">
                {Object.values(SUITS).map((suit) => {
                  const owned = profile.unlockedSuits.includes(suit.id);
                  const active = profile.activeSuit === suit.id;
                  const canBuy = profile.coins >= suit.costCoins;
                  return (
                    <div
                      key={suit.id}
                      className={`flex items-center justify-between gap-4 p-3.5 rounded-lg border transition-colors ${
                        active
                          ? 'bg-cyan-500/10 border-cyan-400/60'
                          : 'bg-slate-900/90 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg border border-white/20 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, #${suit.primaryColor
                              .toString(16)
                              .padStart(6, '0')} 50%, #${suit.accentColor
                              .toString(16)
                              .padStart(6, '0')} 100%)`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate flex items-center gap-2">
                            <span>
                              {suit.name} · <span className="text-xs text-slate-400">{suit.title}</span>
                            </span>
                            {(profile.suitStones?.[suit.id]?.length ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/25 border border-purple-400/40 text-[10px] font-mono-num text-purple-200 shrink-0">
                                <Gem className="w-2.5 h-2.5 text-purple-300" />
                                {profile.suitStones?.[suit.id]?.length}/6
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 truncate">{suit.description}</div>
                        </div>
                      </div>

                      {owned ? (
                        <button
                          onClick={() => onSelectSuit(suit.id)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                            active
                              ? 'bg-cyan-500 text-slate-950'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          {active ? 'Equipped' : 'Equip'}
                        </button>
                      ) : (
                        <button
                          disabled={!canBuy}
                          onClick={() => onBuySuit(suit.id)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                            canBuy
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Unlock ({suit.costCoins})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MISSIONS & ACHIEVEMENTS */}
          {activeModal === 'missions' && (
            <div className="space-y-6">
              <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">Multiverse Progression</div>
                  <div className="font-display text-lg font-bold text-white">
                    Level {profile.level} · {profile.xp} / {xpForNextLevel(profile.level)} XP
                  </div>
                </div>
                <div className="flex flex-wrap gap-5 text-xs font-mono-num text-slate-300">
                  <span>Broken: {profile.stats.blocksBroken}</span>
                  <span>Placed: {profile.stats.blocksPlaced}</span>
                  <span>Powers: {profile.stats.powersUsed}</span>
                  <span>Stones: {profile.collectedStones.length}/6</span>
                  <span>Bosses: {profile.stats.bossesDefeated}</span>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Story Missions & Secret Character Quests
                </h3>
                <div className="space-y-3">
                  {MISSIONS.map((m) => {
                    const done = profile.completedMissions.includes(m.id);
                    const cur =
                      m.targetType === 'break'
                        ? profile.stats.blocksBroken
                        : m.targetType === 'place'
                        ? profile.stats.blocksPlaced + profile.stats.blocksBroken
                        : m.targetType === 'power'
                        ? profile.stats.powersUsed
                        : m.targetType === 'base'
                        ? profile.stats.basesDiscovered
                        : m.targetType === 'boss'
                        ? profile.stats.bossesDefeated
                        : m.targetType === 'stone'
                        ? profile.collectedStones.length
                        : 0;
                    const rewardChar = m.rewardCharacterId ? CHARACTER_MAP[m.rewardCharacterId] : null;
                    return (
                      <div
                        key={m.id}
                        className="p-4 rounded-lg bg-slate-900/90 border border-white/10 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="font-semibold text-white flex items-center gap-2">
                            {done && <Check className="w-4 h-4 text-emerald-400" />}
                            {m.title}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{m.description}</div>
                          <div className="text-xs text-amber-400 mt-1 font-mono-num">
                            Reward: +{m.rewardXp} XP · +{m.rewardCoins} Coins
                            {m.rewardPower ? ` · Unlocks ${POWERS[m.rewardPower].name}` : ''}
                            {rewardChar ? ` · Unlocks Secret Character: ${rewardChar.name}` : ''}
                          </div>
                        </div>
                        <span className="text-xs font-mono-num text-slate-300 shrink-0">
                          {done ? 'Completed' : `${Math.min(cur, m.targetCount)}/${m.targetCount}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-cyan-400" />
                  Achievements
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ACHIEVEMENTS.map((ach) => {
                    const done = profile.achievements.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`p-3.5 rounded-lg border ${
                          done
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-slate-900/70 border-white/10 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-white">{ach.title}</span>
                          <span className="text-xs font-mono-num text-amber-400 flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5" />+{ach.rewardCoins}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{ach.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* FRIENDS & INVITATIONS */}
          {activeModal === 'friends' && (
            <div className="space-y-5">
              {invites.length > 0 && (
                <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-400/35 space-y-2.5">
                  <div className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    Incoming Room Invitations ({invites.length})
                  </div>
                  {invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-950/80 border border-white/10"
                    >
                      <div className="text-xs text-slate-200">
                        <span className="font-bold text-white">{inv.fromUsername}</span> invited you to{' '}
                        <span className="font-semibold text-cyan-300">{inv.worldName}</span> · Code{' '}
                        <span className="font-mono-num text-amber-300">{inv.roomCode}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            handleDismissInvite(inv.id);
                            onJoinFriendWorld(inv.worldId, inv.roomCode);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                        >
                          Accept & Join
                        </button>
                        <button
                          onClick={() => handleDismissInvite(inv.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-300"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={friendInput}
                  onChange={(e) => setFriendInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddFriend();
                  }}
                  placeholder="Enter player's username..."
                  className="flex-1 px-4 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  onClick={handleAddFriend}
                  className="px-4 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Friend
                </button>
              </div>
              {friendErr && <div className="text-xs text-rose-400">{friendErr}</div>}
              {friendMsg && <div className="text-xs text-emerald-400">{friendMsg}</div>}

              {friends.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  <Users className="w-8 h-8 mx-auto mb-2 text-slate-600" />
                  No friends added yet. Add registered players or online builders by username!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {friends.map((f) => (
                    <div
                      key={f.username}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-900/90 border border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          username={f.username}
                          avatarId={f.avatarId}
                          avatarColor={f.avatarColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-white flex items-center gap-2">
                            <span className="truncate">{f.username}</span>
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                f.online ? 'bg-emerald-400' : 'bg-slate-600'
                              }`}
                            />
                          </div>
                          <div className="text-xs text-slate-400 truncate">
                            {f.online
                              ? `Online in ${f.worldName} · Code ${f.roomCode}`
                              : 'Offline'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {inWorld && activeWorldId && (
                          <button
                            onClick={() => handleInviteFriend(f.username)}
                            className="px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 border border-cyan-400/35 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Invite
                          </button>
                        )}
                        {f.online && f.worldId && (
                          <button
                            onClick={() => {
                              onJoinFriendWorld(f.worldId!, f.roomCode);
                              onClose();
                            }}
                            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold"
                          >
                            Join World
                          </button>
                        )}
                        <button
                          onClick={() => handleRemoveFriend(f.username)}
                          title={`Remove ${f.username}`}
                          className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SETTINGS, 9 MODES & BOSS SPAWNER */}
          {activeModal === 'settings' && (
            <div className="space-y-5">
              <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 space-y-2.5">
                <div className="text-sm font-semibold text-white">Game Mode (9 Multiverse Modes)</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => onChangeMode(m.id)}
                      className={`px-3 py-2 rounded-md text-xs font-semibold transition-colors ${
                        mode === m.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {inWorld && (
                <div className="p-4 rounded-lg bg-slate-900/90 border border-rose-500/25 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Skull className="w-4 h-4 text-rose-400" />
                    Spawn World Boss Raid
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {BOSS_TEMPLATES.map((b, idx) => (
                      <button
                        key={b.id}
                        onClick={() => {
                          onSpawnBoss(idx);
                          onClose();
                        }}
                        className="px-3 py-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 hover:text-white border border-rose-400/30 text-xs font-semibold text-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        {b.name} ({b.maxHp} HP)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 space-y-2">
                  <div className="text-sm font-semibold text-white">Weather Effects</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['clear', 'rain', 'snow', 'cosmic'] as WeatherType[]).map((w) => (
                      <button
                        key={w}
                        onClick={() => onUpdateSettings({ weather: w })}
                        className={`px-3 py-2 rounded-md text-xs font-semibold capitalize transition-colors ${
                          settings.weather === w
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-white mb-1">
                      <span>Render Distance</span>
                      <span className="font-mono-num text-cyan-400">{settings.renderDistance} chunks</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={5}
                      step={1}
                      value={settings.renderDistance}
                      onChange={(e) => onUpdateSettings({ renderDistance: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-white mb-1">
                      <span>Time of Day</span>
                      <span className="font-mono-num text-amber-400">
                        {Math.round(settings.timeOfDay * 24)}:00
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.99}
                      step={0.02}
                      value={settings.timeOfDay}
                      onChange={(e) => onUpdateSettings({ timeOfDay: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-white mb-1.5">
                      <span>Graphics Quality (Lighting &amp; Shadows)</span>
                      <span className="font-mono-num uppercase text-sky-400">
                        {settings.graphicsQuality || 'high'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onUpdateSettings({ graphicsQuality: q })}
                          className={`py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                            (settings.graphicsQuality || 'high') === q
                              ? 'bg-sky-500 text-slate-950 font-bold'
                              : 'bg-slate-800 text-slate-300 hover:text-white'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {onToggleEnemies && (
                  <button
                    onClick={() => onToggleEnemies(!enemiesEnabled)}
                    className={`p-3.5 rounded-lg border flex items-center justify-between text-sm font-medium transition-colors ${
                      enemiesEnabled
                        ? 'bg-rose-500/15 border-rose-500/40 text-white'
                        : 'bg-emerald-500/10 border-emerald-500/35 text-white'
                    }`}
                  >
                    <span>Enemies</span>
                    <span className={enemiesEnabled ? 'text-rose-300 font-bold' : 'text-emerald-300 font-bold'}>
                      {enemiesEnabled ? 'On' : 'Off (Peaceful)'}
                    </span>
                  </button>
                )}
                <button
                  onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                  className="p-3.5 rounded-lg bg-slate-900/90 border border-white/10 flex items-center justify-between text-sm font-medium"
                >
                  <span>Sound FX</span>
                  <span className={settings.soundEnabled ? 'text-emerald-400' : 'text-slate-500'}>
                    {settings.soundEnabled ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  onClick={() => onUpdateSettings({ touchControls: !settings.touchControls })}
                  className="p-3.5 rounded-lg bg-slate-900/90 border border-white/10 flex items-center justify-between text-sm font-medium"
                >
                  <span>Touch Controls</span>
                  <span className={settings.touchControls ? 'text-emerald-400' : 'text-slate-500'}>
                    {settings.touchControls ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  onClick={() => onUpdateSettings({ thirdPerson: !settings.thirdPerson })}
                  className="p-3.5 rounded-lg bg-slate-900/90 border border-white/10 flex items-center justify-between text-sm font-medium"
                >
                  <span>Camera View (V)</span>
                  <span className="text-cyan-400">
                    {settings.thirdPerson ? '3rd Person' : '1st Person'}
                  </span>
                </button>
              </div>

              {/* PLAYER PROFILE & AVATAR */}
              <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <PlayerAvatar
                      username={profile.username}
                      avatarId={profile.avatarId}
                      avatarColor={profile.avatarColor}
                      avatarUrl={profile.avatarUrl}
                      size="lg"
                    />
                    <div>
                      <div className="font-display text-lg font-bold text-white">
                        {profile.username}{' '}
                        <span className="text-xs font-sans font-normal text-slate-400">
                          ({profile.isGuest ? 'Guest' : 'Registered Account'})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(profile.id).catch(() => {});
                          setCopiedId(true);
                          window.setTimeout(() => setCopiedId(false), 1800);
                        }}
                        className="text-[11px] font-mono-num text-slate-400 hover:text-cyan-300 flex items-center gap-1"
                      >
                        ID: {profile.id}
                        {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  {!profile.isGuest && (
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileSaveMsg(null);
                        try {
                          const res = await regenerateRecoveryCode();
                          setNewRecoveryKey(res.recoveryCode);
                          onRecoveryKeyGenerated?.(res.recoveryCode);
                        } catch (err) {
                          setProfileSaveMsg(err instanceof Error ? err.message : 'Failed');
                        }
                      }}
                      className="px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 border border-amber-400/35 text-amber-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {profile.hasRecoveryCode ? 'Rotate Recovery Key' : 'Generate Recovery Key'}
                    </button>
                  )}
                </div>

                {newRecoveryKey && (
                  <div className="p-3 rounded-lg bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      New Recovery Key (save this now):{' '}
                      <strong className="font-mono-num text-white">{newRecoveryKey}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(newRecoveryKey).catch(() => {})}
                      className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-semibold"
                    >
                      Copy
                    </button>
                  </div>
                )}

                {onUpdateProfileMeta && (
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1.5">Avatar Icon</div>
                      <div className="flex flex-wrap gap-1.5">
                        {AVATAR_PRESETS.map((av) => (
                          <button
                            key={av.id}
                            type="button"
                            onClick={() => onUpdateProfileMeta({ avatarId: av.id })}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                              (profile.avatarId || 'portal') === av.id
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                : 'bg-slate-950 border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {av.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1.5">Avatar Color</div>
                      <div className="flex flex-wrap gap-2">
                        {AVATAR_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Select avatar color ${hex}`}
                            onClick={() => onUpdateProfileMeta({ avatarColor: hex })}
                            className={`w-7 h-7 rounded-full border-2 transition-transform ${
                              (profile.avatarColor || '#38bdf8') === hex
                                ? 'border-white scale-110'
                                : 'border-white/20'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="url"
                        value={avatarUrlInput}
                        onChange={(e) => setAvatarUrlInput(e.target.value)}
                        placeholder="Custom photo URL (https://... optional)"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="Email (optional)"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={async () => {
                          setProfileSaveMsg(null);
                          try {
                            await onUpdateProfileMeta({
                              avatarUrl: avatarUrlInput.trim(),
                              email: emailInput.trim(),
                            });
                            setProfileSaveMsg('Profile saved!');
                          } catch (err) {
                            setProfileSaveMsg(err instanceof Error ? err.message : 'Save failed');
                          }
                        }}
                        className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                      >
                        Save Profile Info
                      </button>
                      {profileSaveMsg && (
                        <span className="text-xs text-slate-300">{profileSaveMsg}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ONLINE SERVER URL */}
              <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Server className="w-4 h-4 text-sky-400" />
                  Multiplayer Server Connection
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={serverUrlInput}
                    onChange={(e) => setServerUrlInput(e.target.value)}
                    placeholder="https://your-blockverse-server.onrender.com (blank = default host)"
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={serverTesting}
                    onClick={async () => {
                      setServerTesting(true);
                      setServerMsg(null);
                      try {
                        const saved = setCustomServerUrl(serverUrlInput);
                        setServerUrlInput(saved);
                        const info = await checkServerHealth(saved || undefined);
                        setServerMsg(
                          `Connected! API & ${info.wsOk ? 'WebSocket multiplayer' : 'REST (WS blocked)'} ready · ${info.activePlayers} online · ${info.registeredUsers} accounts.`
                        );
                      } catch (err) {
                        setServerMsg(err instanceof Error ? err.message : 'Connection failed');
                      } finally {
                        setServerTesting(false);
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    {serverTesting ? 'Testing...' : 'Test & Connect'}
                  </button>
                </div>
                {serverMsg && <div className="text-xs text-slate-300">{serverMsg}</div>}
              </div>
            </div>
          )}

          {activeModal === 'weapons' && onSelectOrBuyWeapon && (
            <WeaponGalleryPanel
              coins={profile.coins}
              activeWeapon={activeWeapon}
              unlockedWeapons={unlockedWeapons}
              onSelectOrBuyWeapon={onSelectOrBuyWeapon}
            />
          )}

          {activeModal === 'avatar' && (
            <AvatarPanel
              appearance={avatarAppearance}
              transformForm={transformForm}
              activeHeroName={
                activeChar && profile.unlockedCharacters.includes(activeChar.id)
                  ? activeChar.name
                  : 'Locked'
              }
              activeHeroTransformLabel={
                activeChar && profile.unlockedCharacters.includes(activeChar.id)
                  ? getSuitTransformSpec(activeChar.id).label
                  : undefined
              }
              hasUnlockedHero={profile.unlockedCharacters.length > 0}
              hulkUnlocked={profile.unlockedCharacters.includes('hulk')}
              unlockedCount={profile.unlockedCharacters.length}
              shieldEquipped={shieldEquipped}
              shieldState={shieldState}
              inWorld={inWorld}
              onChangeAppearance={(next) => onChangeAvatarAppearance?.(next)}
              onChangeTransformForm={(form) => onChangeTransformForm?.(form)}
              onToggleShieldEquip={() => onToggleShieldEquip?.()}
              onThrowShield={() => {
                onThrowShield?.();
                onClose();
              }}
              onToggleShieldBlock={() => onToggleShieldBlock?.()}
              onOpenCharacters={() => onSwitchModal?.('characters')}
            />
          )}

          {activeModal === 'pets' && (
            <PetsPanel
              coins={profile.coins}
              inWorld={inWorld}
              ownedPets={ownedPets}
              activePetId={activePetId}
              petSummoned={petSummoned}
              onEquipPet={(id) => onEquipPet?.(id)}
              onToggleSummon={() => onTogglePetSummon?.()}
              onDismissPet={() => onDismissPet?.()}
              onRenamePet={(id, name) => onRenamePet?.(id, name)}
              onChangeCollar={(id, color) => onChangePetCollar?.(id, color)}
              onReleasePet={(id) => onReleasePet?.(id)}
              onAdoptPet={(species, cost) => onAdoptPet?.(species, cost)}
            />
          )}

          {activeModal === 'vehicles' && (
            <GaragePanel
              coins={profile.coins}
              inWorld={inWorld}
              unlockedVehicles={unlockedVehicles}
              selectedVehicleId={selectedVehicleId}
              activeVehicleId={activeVehicleId}
              onUnlockVehicle={(v) => onUnlockVehicle?.(v)}
              onSpawnAndRide={(id) => {
                onSpawnAndRideVehicle?.(id);
                onClose();
              }}
              onParkNearby={(id) => onParkVehicleNearby?.(id)}
              onStoreVehicle={() => onStoreVehicle?.()}
            />
          )}

          {activeModal === 'level' && (
            <LevelProgressPanel
              profile={profile}
              onClaimChallenge={async (id) => {
                if (onClaimChallenge) await onClaimChallenge(id);
              }}
              onOpenWorkshop={() => onSwitchModal?.('workshop')}
              onOpenVillainShop={() => onSwitchModal?.('villains')}
            />
          )}

          {activeModal === 'workshop' && (
            <SuitWorkshopPanel
              profile={profile}
              avatarAppearance={avatarAppearance}
              onUpgradeSuit={async (cid) => {
                if (!onUpgradeSuit) return 1;
                return onUpgradeSuit(cid);
              }}
              onEquipCharacter={(cid) => onSelectCharacter(cid)}
              onOpenRoster={() => onSwitchModal?.('characters')}
            />
          )}

          {activeModal === 'villains' && (
            <VillainShopPanel
              profile={profile}
              inWorld={inWorld}
              onRecruitVillain={async (vid) => {
                if (onRecruitVillain) await onRecruitVillain(vid);
              }}
              onToggleCompanion={async (vid, action) => {
                if (onToggleCompanion) await onToggleCompanion(vid, action);
              }}
            />
          )}

          {activeModal === 'villain_hq' && (
            <VillainHqModal
              profile={profile}
              avatarAppearance={avatarAppearance}
              transformForm={transformForm}
              onBuyCharacter={onBuyCharacter}
              onBecomeVillain={(vid) => {
                if (onBecomeVillain) onBecomeVillain(vid);
                else onSelectCharacter(vid);
              }}
              onSwitchToHeroOrNormal={() => {
                if (onSwitchToHeroOrNormal) onSwitchToHeroOrNormal();
                else onSelectNormalAvatar?.();
              }}
              onUpgradeVillain={async (vid) => {
                if (onUpgradeVillain) await onUpgradeVillain(vid);
              }}
              onClaimVillainMission={async (mid) => {
                if (onClaimVillainMission) await onClaimVillainMission(mid);
              }}
              onClose={onClose}
            />
          )}
        </div>
      </div>
    </div>
  );
}
