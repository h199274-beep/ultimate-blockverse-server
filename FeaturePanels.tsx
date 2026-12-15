import { useState } from 'react';
import {
  Bike,
  Car,
  Check,
  Coins,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Lock,
  PawPrint,
  Plane,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  User,
  Zap,
} from 'lucide-react';
import type {
  AvatarAppearance,
  FaceStyle,
  HairStyle,
  OwnedPet,
  PetSpecies,
  ShieldState,
  TransformForm,
} from '../shared/types.ts';
import {
  DEFAULT_AVATAR_APPEARANCE,
  FACE_STYLE_LIST,
  HAIR_COLOR_PRESETS,
  HAIR_STYLE_LIST,
  OUTFIT_COLOR_PRESETS,
  SKIN_TONE_PRESETS,
} from '../game/playerModel.ts';
import { VEHICLE_LIST, type VehicleDef } from '../game/vehicles.ts';

const COLLAR_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#22c55e',
  '#f59e0b',
  '#a855f7',
  '#ec4899',
  '#06b6d4',
  '#f8fafc',
];

const EYE_COLORS = [
  '#2563eb',
  '#16a34a',
  '#78350f',
  '#0f172a',
  '#64748b',
  '#9333ea',
  '#0891b2',
  '#b45309',
];

const ADOPTABLE_PETS: {
  species: PetSpecies;
  label: string;
  cost: number;
  trait: string;
  accent: string;
}[] = [
  {
    species: 'wolf',
    label: 'Loyal Wolf',
    cost: 0,
    trait: 'Fast scout companion',
    accent: '#94a3b8',
  },
  {
    species: 'sheep',
    label: 'Woolly Sheep',
    cost: 60,
    trait: 'Calm meadow buddy',
    accent: '#e2e8f0',
  },
  {
    species: 'pig',
    label: 'Happy Pig',
    cost: 60,
    trait: 'Cheerful explorer',
    accent: '#f472b6',
  },
  {
    species: 'chicken',
    label: 'Sky Chicken',
    cost: 40,
    trait: 'Tiny nimble follower',
    accent: '#fbbf24',
  },
];

const SPECIES_LABEL: Record<PetSpecies, string> = {
  wolf: 'Wolf',
  sheep: 'Sheep',
  pig: 'Pig',
  chicken: 'Chicken',
};

/* ============================================================================
 * 1. REMOVABLE PET MANAGER PANEL
 * ========================================================================== */
export interface PetsPanelProps {
  coins: number;
  inWorld: boolean;
  ownedPets: OwnedPet[];
  activePetId: string | null;
  petSummoned: boolean;
  onEquipPet: (petId: string | null) => void;
  onToggleSummon: () => void;
  onDismissPet: () => void;
  onRenamePet: (petId: string, name: string) => void;
  onChangeCollar: (petId: string, color: string) => void;
  onReleasePet: (petId: string) => void;
  onAdoptPet: (species: PetSpecies, cost: number) => void;
}

export function PetsPanel({
  coins,
  inWorld,
  ownedPets,
  activePetId,
  petSummoned,
  onEquipPet,
  onToggleSummon,
  onDismissPet,
  onRenamePet,
  onChangeCollar,
  onReleasePet,
  onAdoptPet,
}: PetsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const activePet = ownedPets.find((p) => p.id === activePetId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-950/30 p-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/20 text-emerald-300">
            <PawPrint className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              Active Pet Slot
            </div>
            {activePet ? (
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">{activePet.name}</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                  {SPECIES_LABEL[activePet.species]}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    petSummoned
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-slate-700/80 text-slate-300'
                  }`}
                >
                  {petSummoned ? 'Following' : 'Stored / Dismissed'}
                </span>
              </div>
            ) : (
              <div className="text-sm text-slate-300">
                No pet equipped — empty slot (pets never stay stuck on you).
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activePet && (
            <>
              <button
                type="button"
                onClick={onToggleSummon}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  petSummoned
                    ? 'border border-amber-400/40 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                    : 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                }`}
              >
                {petSummoned ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {petSummoned ? 'Dismiss (G)' : 'Summon (G)'}
              </button>
              <button
                type="button"
                onClick={onDismissPet}
                className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20"
              >
                Unequip Slot
              </button>
            </>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-400">
        Tame any wild Wolf, Sheep, Pig, or Chicken in the world with{' '}
        <span className="font-semibold text-white">T</span> or adopt below. Press{' '}
        <span className="font-semibold text-white">G</span> anytime to summon or dismiss your active
        pet. Equipped state is saved automatically.
        {!inWorld ? ' Enter a world to see your summoned pet follow you in 3D.' : ''}
      </p>

      {/* Pet Inventory */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Your Pet Inventory ({ownedPets.length})
          </h4>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
            <Coins className="h-3.5 w-3.5" /> {coins.toLocaleString()} coins
          </span>
        </div>

        {ownedPets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-slate-900/50 p-5 text-center text-xs text-slate-400">
            Your pet inventory is empty. Adopt a free starter Wolf below or press{' '}
            <span className="font-bold text-white">T</span> near any animal in a world!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {ownedPets.map((pet) => {
              const isEquipped = pet.id === activePetId;
              const isEditing = editingId === pet.id;
              return (
                <div
                  key={pet.id}
                  className={`rounded-xl border p-3 transition ${
                    isEquipped
                      ? 'border-emerald-400/60 bg-emerald-950/35'
                      : 'border-white/10 bg-slate-900/65 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <form
                          className="flex items-center gap-1.5"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const trimmed = draftName.trim();
                            if (trimmed) onRenamePet(pet.id, trimmed.slice(0, 20));
                            setEditingId(null);
                          }}
                        >
                          <input
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            maxLength={20}
                            autoFocus
                            className="w-full rounded-md border border-white/20 bg-slate-950 px-2 py-1 text-xs text-white outline-none focus:border-emerald-400"
                          />
                          <button
                            type="submit"
                            className="rounded-md bg-emerald-500 px-2 py-1 text-[11px] font-bold text-slate-950"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/20"
                            style={{ backgroundColor: pet.collarColor }}
                          />
                          <span className="truncate text-sm font-bold text-white">{pet.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(pet.id);
                              setDraftName(pet.name);
                            }}
                            className="text-[10px] font-semibold text-sky-300 hover:underline"
                          >
                            Rename
                          </button>
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {SPECIES_LABEL[pet.species]} •{' '}
                        {isEquipped
                          ? petSummoned
                            ? 'Active & Following'
                            : 'Equipped (Dismissed)'
                          : 'Stored in Inventory'}
                      </div>
                    </div>

                    <button
                      type="button"
                      title="Remove pet permanently"
                      onClick={() => onReleasePet(pet.id)}
                      className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Collar color picker */}
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {COLLAR_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          title={`Collar ${c}`}
                          onClick={() => onChangeCollar(pet.id, c)}
                          className={`h-4 w-4 rounded-full border transition ${
                            pet.collarColor === c
                              ? 'scale-110 border-white ring-2 ring-emerald-400/60'
                              : 'border-white/25 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>

                    {isEquipped ? (
                      <button
                        type="button"
                        onClick={() => onEquipPet(null)}
                        className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-white/20"
                      >
                        Unequip
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEquipPet(pet.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <Check className="h-3 w-3" /> Equip & Summon
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Adopt Shelter */}
      <div className="border-t border-white/10 pt-3">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          Adopt a Companion
        </h4>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ADOPTABLE_PETS.map((entry) => {
            const canAfford = coins >= entry.cost;
            return (
              <button
                key={entry.species}
                type="button"
                disabled={!canAfford}
                onClick={() => onAdoptPet(entry.species, entry.cost)}
                className="flex flex-col items-start rounded-xl border border-white/10 bg-slate-900/70 p-2.5 text-left transition hover:border-emerald-400/45 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <div className="flex w-full items-center justify-between">
                  <Heart className="h-3.5 w-3.5" style={{ color: entry.accent }} />
                  <span className="text-[10px] font-bold text-amber-300">
                    {entry.cost === 0 ? 'FREE' : `${entry.cost}c`}
                  </span>
                </div>
                <div className="mt-1.5 text-xs font-bold text-white">{entry.label}</div>
                <div className="text-[10px] text-slate-400">{entry.trait}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. REALISTIC AVATAR, TRANSFORMATION & STAR-SHIELD PANEL
 * ========================================================================== */
export interface AvatarPanelProps {
  appearance: AvatarAppearance;
  transformForm: TransformForm;
  activeHeroName: string;
  activeHeroTransformLabel?: string;
  hasUnlockedHero?: boolean;
  hulkUnlocked?: boolean;
  unlockedCount?: number;
  shieldEquipped: boolean;
  shieldState: ShieldState;
  inWorld: boolean;
  onChangeAppearance: (next: AvatarAppearance) => void;
  onChangeTransformForm: (form: TransformForm) => void;
  onToggleShieldEquip: () => void;
  onThrowShield: () => void;
  onToggleShieldBlock: () => void;
  onOpenCharacters: () => void;
}

function SwatchRow({
  label,
  value,
  options,
  onSelect,
}: {
  label: string;
  value: string;
  options: string[];
  onSelect: (hex: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300">
        <span>{label}</span>
        <span className="font-mono text-[10px] text-slate-400">{value}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onSelect(hex)}
            className={`h-7 w-7 rounded-lg border transition ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'scale-105 border-white ring-2 ring-sky-400'
                : 'border-white/20 hover:scale-105'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  );
}

export function AvatarPanel({
  appearance,
  transformForm,
  activeHeroName,
  activeHeroTransformLabel,
  hasUnlockedHero = false,
  hulkUnlocked = false,
  unlockedCount = 0,
  shieldEquipped,
  shieldState,
  inWorld,
  onChangeAppearance,
  onChangeTransformForm,
  onToggleShieldEquip,
  onThrowShield,
  onToggleShieldBlock,
  onOpenCharacters,
}: AvatarPanelProps) {
  const update = (patch: Partial<AvatarAppearance>) =>
    onChangeAppearance({ ...appearance, ...patch });

  return (
    <div className="space-y-4">
      {/* Transformation Form Selector */}
      <div className="rounded-xl border border-indigo-400/25 bg-indigo-950/30 p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              Suit Transformation (Hotkey: F) · {unlockedCount}/60 Unlocked
            </div>
            <p className="text-xs text-slate-300">
              {hasUnlockedHero ? (
                <>
                  Switch between your Steve-style human avatar and your unlocked{' '}
                  <span className="font-semibold text-white">{activeHeroName}</span> suit
                  {activeHeroTransformLabel ? ` (${activeHeroTransformLabel})` : ''}.
                </>
              ) : (
                <>
                  Everyone starts as a normal blocky human avatar. Unlock a superhero or villain
                  first to activate unique 3D suit-up transformations!
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCharacters}
            className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
          >
            {hasUnlockedHero ? 'Switch / Unlock Hero' : 'Unlock First Hero'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onChangeTransformForm('civilian')}
            className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
              transformForm === 'civilian'
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
            }`}
          >
            <User className="h-5 w-5 shrink-0 text-sky-300" />
            <div>
              <div className="text-xs font-bold">Normal Human (Steve)</div>
              <div className="text-[10px] text-slate-300/80">Default blocky avatar</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              hasUnlockedHero ? onChangeTransformForm('hero') : onOpenCharacters()
            }
            className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
              !hasUnlockedHero
                ? 'border-white/10 bg-slate-950/75 text-slate-400 hover:border-amber-400/50'
                : transformForm === 'hero'
                  ? 'border-violet-400 bg-violet-500/25 text-white'
                  : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
            }`}
          >
            {hasUnlockedHero ? (
              <Sparkles className="h-5 w-5 shrink-0 text-violet-300" />
            ) : (
              <Lock className="h-5 w-5 shrink-0 text-amber-400" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <span>Hero Suit</span>
                {!hasUnlockedHero && (
                  <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] text-amber-300">
                    LOCKED
                  </span>
                )}
              </div>
              <div className="truncate text-[10px] text-slate-300/80">
                {hasUnlockedHero ? activeHeroName : 'Unlock any character first'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => (hulkUnlocked ? onChangeTransformForm('hulk') : onOpenCharacters())}
            className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
              !hulkUnlocked
                ? 'border-white/10 bg-slate-950/75 text-slate-400 hover:border-amber-400/50'
                : transformForm === 'hulk'
                  ? 'border-emerald-400 bg-emerald-500/25 text-white'
                  : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
            }`}
          >
            {hulkUnlocked ? (
              <Flame className="h-5 w-5 shrink-0 text-emerald-300" />
            ) : (
              <Lock className="h-5 w-5 shrink-0 text-amber-400" />
            )}
            <div>
              <div className="text-xs font-bold flex items-center gap-1.5">
                <span>Hulk Form</span>
                {!hulkUnlocked && (
                  <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] text-amber-300">
                    LOCKED
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300/80">
                {hulkUnlocked ? '1.78× size • super jump' : 'Unlock Hulk (220c)'}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Captain America Star-Shield */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-400/30 bg-gradient-to-r from-blue-950/60 via-slate-900/70 to-red-950/40 p-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-red-500 bg-blue-700 text-white shadow-inner">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">Sentinel Star-Shield</div>
            <div className="text-[11px] text-slate-300">
              Block <span className="font-semibold text-white">(&apos;)</span> for -80% damage •
              Throw <span className="font-semibold text-white">(/)</span> to ricochet up to 3 foes
              &amp; return
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleShieldEquip}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              shieldEquipped
                ? 'border border-blue-300/50 bg-blue-500/30 text-white hover:bg-blue-500/40'
                : 'bg-blue-600 text-white hover:bg-blue-500'
            }`}
          >
            {shieldEquipped ? 'Equipped (Unequip)' : 'Equip Shield'}
          </button>
          {shieldEquipped && inWorld && (
            <>
              <button
                type="button"
                onClick={onToggleShieldBlock}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                  shieldState === 'blocking'
                    ? 'border-cyan-300 bg-cyan-500/30 text-white'
                    : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {shieldState === 'blocking' ? 'Blocking' : 'Block'}
              </button>
              <button
                type="button"
                onClick={onThrowShield}
                className="rounded-lg border border-red-400/40 bg-red-500/25 px-2.5 py-1.5 text-xs font-bold text-red-100 hover:bg-red-500/35"
              >
                Throw
              </button>
            </>
          )}
        </div>
      </div>

      {/* Human Avatar Customizer */}
      <div className="space-y-3.5 rounded-xl border border-white/10 bg-slate-900/60 p-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Blocky Steve-Style Human Avatar Customizer
          </h4>
          <button
            type="button"
            onClick={() => onChangeAppearance({ ...DEFAULT_AVATAR_APPEARANCE })}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/15"
          >
            <RotateCcw className="h-3 w-3" /> Reset Steve
          </button>
        </div>

        {/* Face Expression Styles */}
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Face Style
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FACE_STYLE_LIST.map((face) => {
              const active = (appearance.faceStyle || 'classic') === face.id;
              return (
                <button
                  key={face.id}
                  type="button"
                  onClick={() => update({ faceStyle: face.id as FaceStyle })}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/25 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {face.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hairstyles */}
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Hairstyle
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HAIR_STYLE_LIST.map((style) => {
              const active = appearance.hairStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => update({ hairStyle: style.id as HairStyle })}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-sky-400 bg-sky-500/25 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {style.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <SwatchRow
            label="Skin Tone"
            value={appearance.skinTone}
            options={SKIN_TONE_PRESETS}
            onSelect={(skinTone) => update({ skinTone })}
          />
          <SwatchRow
            label="Hair Color"
            value={appearance.hairColor}
            options={HAIR_COLOR_PRESETS}
            onSelect={(hairColor) => update({ hairColor })}
          />
          <SwatchRow
            label="Eye Color"
            value={appearance.eyeColor}
            options={EYE_COLORS}
            onSelect={(eyeColor) => update({ eyeColor })}
          />
          <SwatchRow
            label="Shirt Color (Normal Mode)"
            value={appearance.shirtColor}
            options={OUTFIT_COLOR_PRESETS}
            onSelect={(shirtColor) => update({ shirtColor })}
          />
          <SwatchRow
            label="Pants Color"
            value={appearance.pantsColor}
            options={OUTFIT_COLOR_PRESETS}
            onSelect={(pantsColor) => update({ pantsColor })}
          />
          <SwatchRow
            label="Shoe Color"
            value={appearance.shoeColor}
            options={OUTFIT_COLOR_PRESETS}
            onSelect={(shoeColor) => update({ shoeColor })}
          />
        </div>
        <p className="text-[11px] text-slate-400">
          Your customized avatar, transformation form, and Star-Shield sync live to other players in
          multiplayer! Press <span className="font-semibold text-white">V</span> in-game to toggle
          3rd-person view.
        </p>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. VEHICLE GARAGE PANEL (8 DRIVEABLE & FLYING VEHICLES)
 * ========================================================================== */
export interface GaragePanelProps {
  coins: number;
  inWorld: boolean;
  unlockedVehicles: string[];
  selectedVehicleId: string;
  activeVehicleId: string | null;
  onUnlockVehicle: (vehicle: VehicleDef) => void;
  onSpawnAndRide: (vehicleId: string) => void;
  onParkNearby: (vehicleId: string) => void;
  onStoreVehicle: () => void;
}

function StatBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="flex items-center gap-2 text-[10px]">
      <span className="w-14 shrink-0 text-slate-400">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="w-6 text-right font-mono text-slate-300">{Math.round(value)}</span>
    </div>
  );
}

export function GaragePanel({
  coins,
  inWorld,
  unlockedVehicles,
  selectedVehicleId,
  activeVehicleId,
  onUnlockVehicle,
  onSpawnAndRide,
  onParkNearby,
  onStoreVehicle,
}: GaragePanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-400/25 bg-blue-950/30 p-3">
        <div className="text-xs text-slate-200">
          Drive with <span className="font-bold text-white">WASD</span>, Jump / Ascend with{' '}
          <span className="font-bold text-white">Space</span> (Descend{' '}
          <span className="font-bold text-white">Z</span> when flying), Enter/Exit with{' '}
          <span className="font-bold text-white">E</span>.
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
            <Coins className="h-3.5 w-3.5" /> {coins.toLocaleString()}
          </span>
          {inWorld && (
            <button
              type="button"
              onClick={onStoreVehicle}
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/20"
            >
              Store Active
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {VEHICLE_LIST.map((v) => {
          const unlocked = Boolean(v.starter) || unlockedVehicles.includes(v.id);
          const isRiding = activeVehicleId === v.id;
          const isSelected = selectedVehicleId === v.id;
          const canAfford = coins >= v.costCoins;

          const Icon = v.canFly ? Plane : v.category === 'motorcycle' ? Bike : Car;

          return (
            <div
              key={v.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                isRiding
                  ? 'border-emerald-400/70 bg-emerald-950/30'
                  : isSelected && unlocked
                    ? 'border-sky-400/50 bg-slate-900/80'
                    : 'border-white/10 bg-slate-900/60 hover:border-white/20'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 text-white"
                      style={{ backgroundColor: `${v.badgeColor}33` }}
                    >
                      <Icon className="h-5 w-5" style={{ color: v.badgeColor }} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-white">{v.name}</span>
                        {v.starter && (
                          <span className="rounded bg-blue-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-blue-200">
                            Free Starter
                          </span>
                        )}
                        {v.canFly && (
                          <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-200">
                            Flying
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {v.category}
                      </div>
                    </div>
                  </div>
                  {!unlocked && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                      <Lock className="h-3 w-3" /> {v.costCoins}c
                    </span>
                  )}
                </div>

                <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{v.description}</p>

                <div className="mt-2.5 space-y-1">
                  <StatBar label="Speed" value={v.maxSpeed * 3.6} max={135} color={v.badgeColor} />
                  <StatBar label="Accel" value={v.accel} max={45} color="#38bdf8" />
                  <StatBar label="Handling" value={v.turnSpeed * 10} max={35} color="#a78bfa" />
                  <StatBar label="Jump" value={v.jumpForce} max={16} color="#34d399" />
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                {unlocked ? (
                  inWorld ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSpawnAndRide(v.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        {isRiding ? 'Driving Now' : 'Spawn & Ride'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onParkNearby(v.id)}
                        className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20"
                      >
                        Park
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onParkNearby(v.id)}
                      className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                        isSelected
                          ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                          : 'border border-white/15 bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {isSelected ? 'Selected for World' : 'Select Default'}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onUnlockVehicle(v)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Coins className="h-3.5 w-3.5" /> Unlock for {v.costCoins} coins
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
