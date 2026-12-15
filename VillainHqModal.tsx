import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Check,
  Coins,
  Crown,
  Flame,
  Lock,
  Search,
  Shield,
  Skull,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  AvatarAppearance,
  PlayerProfile,
  PowerId,
  TransformForm,
} from '../shared/types.ts';
import {
  EVIL_RANKS,
  getEvilRank,
  getNextEvilRank,
  getVillainMastery,
  getVillainMissionProgress,
  getVillainPowerRankSpecs,
  VILLAIN_ACHIEVEMENTS,
  VILLAIN_MISSIONS,
  xpRequiredForVillainLevel,
} from '../shared/evilSystem.ts';
import { ALL_VILLAINS, CHARACTER_MAP, POWERFUL_VILLAINS } from '../game/characters.ts';
import { POWERS } from '../game/powers.ts';
import { createHeroAvatar, DEFAULT_AVATAR_APPEARANCE, type HeroAvatarRig } from '../game/playerModel.ts';
import { soundEngine } from '../game/audio.ts';

interface VillainHqModalProps {
  profile: PlayerProfile;
  avatarAppearance?: AvatarAppearance;
  transformForm: TransformForm;
  onBuyCharacter: (characterId: string) => Promise<void> | void;
  onBecomeVillain: (characterId: string) => void;
  onSwitchToHeroOrNormal: () => void;
  onUpgradeVillain: (villainId: string) => Promise<void>;
  onClaimVillainMission: (missionId: string) => Promise<void>;
  onClose: () => void;
}

const VILLAIN_SIGNATURE_POWERS: PowerId[] = [
  'void_rift',
  'doom_beam',
  'shadow_cloak',
  'plague_nova',
  'meteor_slam',
  'dread_shield',
];

interface ArenaPulse {
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  color: number;
  age: number;
  duration: number;
  kind: 'beam' | 'nova' | 'cloak' | 'meteor';
}

export function VillainHqModal({
  profile,
  avatarAppearance = DEFAULT_AVATAR_APPEARANCE,
  transformForm,
  onBuyCharacter,
  onBecomeVillain,
  onSwitchToHeroOrNormal,
  onUpgradeVillain,
  onClaimVillainMission,
  onClose,
}: VillainHqModalProps) {
  const [tab, setTab] = useState<'villains' | 'upgrades' | 'arena' | 'ranks'>('villains');
  const [filterMode, setFilterMode] = useState<'all' | 'apex' | 'purchased' | 'locked'>('apex');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const defaultPreviewId = useMemo(() => {
    const cur = CHARACTER_MAP[profile.activeCharacterId];
    if (cur && cur.faction === 'villain') return cur.id;
    const ownedVillain = ALL_VILLAINS.find((v) => profile.unlockedCharacters.includes(v.id));
    return ownedVillain?.id || POWERFUL_VILLAINS[0].id;
  }, [profile.activeCharacterId, profile.unlockedCharacters]);

  const [previewId, setPreviewId] = useState<string>(defaultPreviewId);
  const [dummyHp, setDummyHp] = useState<number>(200);
  const [lastHitInfo, setLastHitInfo] = useState<{
    powerName: string;
    damage: number;
    color: string;
  } | null>(null);

  const arenaMountRef = useRef<HTMLDivElement | null>(null);
  const arenaApiRef = useRef<{
    triggerTest: (powerId: PowerId, damage: number) => void;
    playTransform: (charId: string) => void;
    playUpgrade: (rank: 1 | 2 | 3 | 4 | 5) => void;
  } | null>(null);
  const rigRef = useRef<HeroAvatarRig | null>(null);

  const previewChar = CHARACTER_MAP[previewId] || POWERFUL_VILLAINS[0];
  const previewMastery = getVillainMastery(profile, previewChar.id);
  const evilRank = getEvilRank(profile.evilReputation || 0);
  const nextEvilRank = getNextEvilRank(profile.evilReputation || 0);
  const ownedVillains = useMemo(
    () => ALL_VILLAINS.filter((v) => profile.unlockedCharacters.includes(v.id)),
    [profile.unlockedCharacters]
  );

  // Mount Three.js 3D Ability Testing Arena
  useEffect(() => {
    const container = arenaMountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 300;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(0.15, 2.05, 4.4);
    camera.lookAt(0.1, 1.0, 0);

    const key = new THREE.DirectionalLight(0xfda4af, 1.85);
    key.position.set(-2.5, 5, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xa855f7, 1.4);
    rim.position.set(3, 3, -3);
    scene.add(rim);
    const hemi = new THREE.HemisphereLight(0x9333ea, 0x09050e, 0.9);
    scene.add(hemi);

    // Obsidian arena floor disc + glowing rune ring
    const floorGeo = new THREE.CylinderGeometry(2.55, 2.7, 0.16, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f0b18,
      metalness: 0.72,
      roughness: 0.28,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.08;
    scene.add(floor);

    const ringGeo = new THREE.TorusGeometry(2.35, 0.035, 8, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.7,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    // Holographic Target Dummy on the right side
    const dummyGroup = new THREE.Group();
    dummyGroup.position.set(1.2, 0, -0.2);

    const dPedGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.12, 16);
    const dPedMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.75,
      roughness: 0.25,
    });
    const dPed = new THREE.Mesh(dPedGeo, dPedMat);
    dPed.position.y = 0.06;
    dummyGroup.add(dPed);

    const dBodyGeo = new THREE.BoxGeometry(0.56, 0.85, 0.34);
    const dBodyMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x0f172a,
      metalness: 0.5,
      roughness: 0.35,
    });
    const dBody = new THREE.Mesh(dBodyGeo, dBodyMat);
    dBody.position.y = 0.85;
    dummyGroup.add(dBody);

    const dCoreGeo = new THREE.OctahedronGeometry(0.18, 0);
    const dCoreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const dCore = new THREE.Mesh(dCoreGeo, dCoreMat);
    dCore.position.set(0, 0.9, 0.2);
    dummyGroup.add(dCore);

    const dHeadGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const dHeadMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: 0x1e293b,
      metalness: 0.5,
      roughness: 0.35,
    });
    const dHead = new THREE.Mesh(dHeadGeo, dHeadMat);
    dHead.position.y = 1.54;
    dummyGroup.add(dHead);

    scene.add(dummyGroup);

    // Playable Villain Avatar on the left side facing the target dummy
    const rig = createHeroAvatar(
      'rookie',
      undefined,
      previewId,
      avatarAppearance,
      'hero'
    );
    rigRef.current = rig;
    rig.root.position.set(-1.1, 0, 0.2);
    rig.root.rotation.y = Math.atan2(1.2 - -1.1, -0.2 - 0.2);
    scene.add(rig.root);

    const activePulses: ArenaPulse[] = [];
    let dummyHitFlash = 0;
    let swingTimer = 0;

    arenaApiRef.current = {
      triggerTest: (powerId: PowerId, _damage: number) => {
        const pDef = POWERS[powerId];
        const col = pDef?.accentHex ?? 0xe11d48;
        swingTimer = 0.36;
        const origin = new THREE.Vector3(-0.75, 1.1, 0.12);
        const target = new THREE.Vector3(1.2, 1.0, -0.2);

        if (powerId === 'shadow_cloak' || powerId === 'dread_shield') {
          const geo = new THREE.SphereGeometry(0.95, 16, 12);
          const mat = new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.55,
            wireframe: powerId === 'dread_shield',
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.copy(rig.root.position).add(new THREE.Vector3(0, 1.0, 0));
          scene.add(mesh);
          activePulses.push({
            mesh,
            startPos: mesh.position.clone(),
            endPos: target.clone(),
            color: col,
            age: 0,
            duration: 0.55,
            kind: 'cloak',
          });
        }

        if (powerId === 'plague_nova' || powerId === 'void_rift') {
          const geo = new THREE.TorusGeometry(0.4, 0.08, 8, 28);
          const mat = new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.85,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.rotation.x = Math.PI / 2;
          mesh.position.set(1.2, 0.35, -0.2);
          scene.add(mesh);
          activePulses.push({
            mesh,
            startPos: origin,
            endPos: target,
            color: col,
            age: 0,
            duration: 0.5,
            kind: 'nova',
          });
        }

        const orbGeo =
          powerId === 'meteor_slam'
            ? new THREE.DodecahedronGeometry(0.32, 0)
            : new THREE.SphereGeometry(0.22, 12, 10);
        const orbMat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.95,
        });
        const orb = new THREE.Mesh(orbGeo, orbMat);
        const start =
          powerId === 'meteor_slam' ? new THREE.Vector3(1.2, 3.1, -0.2) : origin.clone();
        orb.position.copy(start);
        scene.add(orb);
        activePulses.push({
          mesh: orb,
          startPos: start,
          endPos: target.clone(),
          color: col,
          age: 0,
          duration: 0.28,
          kind: powerId === 'meteor_slam' ? 'meteor' : 'beam',
        });
      },
      playTransform: (charId: string) => {
        rig.playSuitUp(charId, 'hero');
      },
      playUpgrade: (rank: 1 | 2 | 3 | 4 | 5) => {
        rig.playUpgradeBurst(rank);
      },
    };

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      if (swingTimer > 0) swingTimer = Math.max(0, swingTimer - dt);

      rig.updateAnimation(dt, elapsed, false, false, false, false, swingTimer);
      ring.rotation.z += dt * 0.4;
      dCore.rotation.y += dt * 2.2;

      for (let i = activePulses.length - 1; i >= 0; i--) {
        const p = activePulses[i];
        p.age += dt;
        const t = Math.min(1, p.age / p.duration);
        if (p.kind === 'beam' || p.kind === 'meteor') {
          p.mesh.position.lerpVectors(p.startPos, p.endPos, t);
          p.mesh.rotation.y += dt * 8;
          if (t >= 1) {
            dummyHitFlash = 0.28;
          }
        } else if (p.kind === 'nova') {
          const s = 1 + t * 3.8;
          p.mesh.scale.set(s, s, 1);
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - t));
          if (p.age - dt <= 0.02) dummyHitFlash = 0.25;
        } else {
          const s = 1 + t * 0.6;
          p.mesh.scale.set(s, s, s);
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 * (1 - t));
        }
        if (t >= 1) {
          scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          activePulses.splice(i, 1);
        }
      }

      if (dummyHitFlash > 0) {
        dummyHitFlash = Math.max(0, dummyHitFlash - dt);
        const k = dummyHitFlash / 0.28;
        dummyGroup.rotation.z = -0.22 * k;
        dBodyMat.emissive.setHex(0xe11d48);
        dBodyMat.emissiveIntensity = 1.6 * k;
        dCoreMat.color.setHex(0xfb7185);
      } else {
        dummyGroup.rotation.z = THREE.MathUtils.lerp(dummyGroup.rotation.z, 0, Math.min(1, dt * 10));
        dBodyMat.emissive.setHex(0x0f172a);
        dBodyMat.emissiveIntensity = 1;
        dCoreMat.color.setHex(0x38bdf8);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      for (const p of activePulses) {
        scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
      rig.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      dPedGeo.dispose();
      dPedMat.dispose();
      dBodyGeo.dispose();
      dBodyMat.dispose();
      dCoreGeo.dispose();
      dCoreMat.dispose();
      dHeadGeo.dispose();
      dHeadMat.dispose();
      envTex.dispose();
      renderer.dispose();
      arenaApiRef.current = null;
      rigRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync previewed villain & rank onto 3D avatar rig
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.applyAppearance(avatarAppearance);
    rig.applyCharacter(previewChar.id);
    rig.applyTransformForm('hero');
    rig.applySuitTier(previewMastery.powerRank);
  }, [avatarAppearance, previewChar.id, previewMastery.powerRank]);

  const computeAbilityDamage = (powerId: PowerId) => {
    const base =
      powerId === 'void_rift'
        ? 95
        : powerId === 'doom_beam'
          ? 85
          : powerId === 'meteor_slam'
            ? 105
            : powerId === 'plague_nova'
              ? 78
              : powerId === 'dread_shield'
                ? 55
                : powerId === 'shadow_cloak'
                  ? 48
                  : 68;
    const rankSpecs = getVillainPowerRankSpecs(previewMastery.powerRank, previewChar.rarity);
    const mult = 1 + (rankSpecs.powerDamagePct + evilRank.powerBonusPct) / 100;
    return Math.round(base * mult);
  };

  const handleTestPower = (powerId: PowerId) => {
    const pDef = POWERS[powerId];
    if (!pDef) return;
    const dmg = computeAbilityDamage(powerId);
    soundEngine.playPower(powerId);
    arenaApiRef.current?.triggerTest(powerId, dmg);
    setDummyHp((prev) => {
      const next = prev - dmg;
      return next <= 0 ? 200 : next;
    });
    setLastHitInfo({ powerName: pDef.name, damage: dmg, color: pDef.color });
  };

  const handlePurchase = async (characterId: string) => {
    setBusyId(characterId);
    setActionMsg(null);
    try {
      await onBuyCharacter(characterId);
      setPreviewId(characterId);
      arenaApiRef.current?.playTransform(characterId);
      setActionMsg({
        text: `Unlocked ${CHARACTER_MAP[characterId]?.name || characterId}! Transformed into Evil Mode.`,
        ok: true,
      });
    } catch (err) {
      setActionMsg({
        text: err instanceof Error ? err.message : 'Unable to unlock villain.',
        ok: false,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpgrade = async (villainId: string) => {
    setBusyId(villainId);
    setActionMsg(null);
    try {
      await onUpgradeVillain(villainId);
      const updatedMastery = getVillainMastery(profile, villainId);
      const nextRank = Math.min(5, updatedMastery.powerRank + 1) as 1 | 2 | 3 | 4 | 5;
      arenaApiRef.current?.playUpgrade(nextRank);
      setActionMsg({
        text: `${CHARACTER_MAP[villainId]?.name || villainId} power rank upgraded!`,
        ok: true,
      });
    } catch (err) {
      setActionMsg({
        text: err instanceof Error ? err.message : 'Unable to upgrade villain power.',
        ok: false,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimMission = async (missionId: string) => {
    setBusyId(missionId);
    setActionMsg(null);
    try {
      await onClaimVillainMission(missionId);
      setActionMsg({ text: 'Villain mission rewards claimed!', ok: true });
    } catch (err) {
      setActionMsg({
        text: err instanceof Error ? err.message : 'Cannot claim mission yet.',
        ok: false,
      });
    } finally {
      setBusyId(null);
    }
  };

  const filteredVillains = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_VILLAINS.filter((v) => {
      const unlocked = profile.unlockedCharacters.includes(v.id);
      if (filterMode === 'apex' && !v.isPowerfulVillain) return false;
      if (filterMode === 'purchased' && !unlocked) return false;
      if (filterMode === 'locked' && unlocked) return false;
      if (
        q &&
        !v.name.toLowerCase().includes(q) &&
        !v.originalTitle.toLowerCase().includes(q) &&
        !v.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      const aApex = a.isPowerfulVillain ? 0 : 1;
      const bApex = b.isPowerfulVillain ? 0 : 1;
      if (aApex !== bApex) return aApex - bApex;
      const aOwned = profile.unlockedCharacters.includes(a.id) ? 0 : 1;
      const bOwned = profile.unlockedCharacters.includes(b.id) ? 0 : 1;
      return aOwned - bOwned;
    });
  }, [filterMode, profile.unlockedCharacters, search]);

  const activeIsEvil =
    transformForm !== 'civilian' &&
    CHARACTER_MAP[profile.activeCharacterId]?.faction === 'villain';
  const previewUnlocked = profile.unlockedCharacters.includes(previewChar.id);
  const testAbilities = useMemo(
    () =>
      Array.from(new Set<PowerId>([...previewChar.abilities, ...VILLAIN_SIGNATURE_POWERS])).slice(
        0,
        6
      ),
    [previewChar.abilities]
  );

  return (
    <div className="space-y-4">
      {/* Top Status & Quick Switch Banner */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-[#1a0715] via-[#12091c] to-[#0d1020] border border-rose-500/40 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
            <Crown className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              Evil Rank {evilRank.rank}: {evilRank.title}
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-mono-num text-purple-300">
              {profile.evilReputation || 0} Reputation
            </span>
          </div>
          <div className="text-xs text-slate-300 truncate">
            {activeIsEvil
              ? `EVIL MODE ACTIVE: ${CHARACTER_MAP[profile.activeCharacterId]?.name} · ${evilRank.npcReaction}`
              : 'All villains start locked — earn Coins via gameplay & missions, purchase a Villain, and Become Evil!'}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-black/50 border border-amber-400/30 font-mono-num text-xs font-bold text-amber-300 flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5" />
            {profile.coins}c
          </div>
          <button
            type="button"
            onClick={() => {
              onSwitchToHeroOrNormal();
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold text-slate-100 transition-colors"
          >
            Switch Hero / Normal
          </button>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-semibold ${
            actionMsg.ok
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* Main Split: Live 3D Arena + Management Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: 3D Ability Testing Arena & Villain Showcase */}
        <div className="lg:col-span-5 rounded-xl bg-[#090611] border border-rose-500/35 overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-black/40">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400 truncate">
                {previewChar.isPowerfulVillain ? 'Apex Overlord Preview' : 'Villain Arena Preview'}
              </div>
              <div className="font-display text-base font-bold text-white truncate">
                {previewChar.name}
              </div>
            </div>
            <div className="text-right font-mono-num text-[11px] shrink-0">
              <div className="text-purple-300 font-bold">
                Power Rank {previewMastery.powerRank}/5
              </div>
              <div className="text-slate-400">Target HP: {dummyHp}/200</div>
            </div>
          </div>

          <div className="relative h-64 sm:h-72 bg-gradient-to-b from-[#17081c] via-[#0c0713] to-[#07050c]">
            <div ref={arenaMountRef} className="w-full h-full" />
            {lastHitInfo && (
              <div
                className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded bg-black/80 border border-white/20 text-xs font-mono-num font-bold"
                style={{ color: lastHitInfo.color }}
              >
                {lastHitInfo.powerName} · -{lastHitInfo.damage} DMG
              </div>
            )}
            <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
              <span>{previewChar.originalTitle}</span>
              <span>
                HP {previewChar.traits.maxHealth} · ARM {previewChar.traits.armor}
              </span>
            </div>
          </div>

          {/* Arena Quick Ability Test Bar */}
          <div className="p-3 border-t border-white/10 bg-[#0d0917] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                3D Ability Test Arena
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playVillainTransform();
                  arenaApiRef.current?.playTransform(previewChar.id);
                }}
                className="px-2.5 py-1 rounded bg-purple-500/20 hover:bg-purple-500 hover:text-white border border-purple-400/40 text-[11px] font-semibold text-purple-200 transition-colors"
              >
                Play Transform
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {testAbilities.slice(0, 4).map((pid) => {
                const pDef = POWERS[pid];
                if (!pDef) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => handleTestPower(pid)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900/95 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/50 text-left transition-colors"
                  >
                    <div className="text-[11px] font-semibold text-white truncate flex items-center gap-1">
                      <Zap className="w-3 h-3 shrink-0" style={{ color: pDef.color }} />
                      <span className="truncate">{pDef.name}</span>
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-400">
                      Test · ~{computeAbilityDamage(pid)} DMG
                    </div>
                  </button>
                );
              })}
            </div>

            {previewUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  onBecomeVillain(previewChar.id);
                  onClose();
                }}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white font-display font-bold text-xs tracking-wide shadow-lg transition-colors"
              >
                Become {previewChar.name} (Enter Evil Mode)
              </button>
            ) : previewChar.isSecret ? (
              <div className="w-full py-2 rounded-lg bg-slate-900 border border-amber-500/30 text-center text-xs font-semibold text-amber-300">
                Secret Villain · Unlock via Story Missions
              </div>
            ) : (
              <button
                type="button"
                disabled={
                  busyId === previewChar.id ||
                  profile.coins < previewChar.costCoins ||
                  profile.level < previewChar.requiredLevel
                }
                onClick={() => handlePurchase(previewChar.id)}
                className={`w-full py-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                  profile.coins >= previewChar.costCoins &&
                  profile.level >= previewChar.requiredLevel
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                {busyId === previewChar.id
                  ? 'Unlocking...'
                  : profile.level < previewChar.requiredLevel
                    ? `Requires Lv.${previewChar.requiredLevel} (${previewChar.costCoins}c)`
                    : `Unlock Villain (${previewChar.costCoins} Coins)`}
              </button>
            )}
          </div>
        </div>

        {/* Right: 4 Working Villain Tabs */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-slate-900 border border-white/10">
            {(
              [
                { id: 'villains', label: `Villains (${ALL_VILLAINS.length})` },
                { id: 'upgrades', label: `Upgrades (${ownedVillains.length})` },
                { id: 'arena', label: 'Ability Lab' },
                { id: 'ranks', label: 'Ranks & Missions' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex-1 min-w-[100px] px-3 py-2 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-gradient-to-r from-rose-600 to-purple-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: VILLAIN COLLECTION & PURCHASE */}
          {tab === 'villains' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search villains or Apex Overlords..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(
                    [
                      { id: 'apex', label: `Apex (${POWERFUL_VILLAINS.length})` },
                      { id: 'all', label: `All (${ALL_VILLAINS.length})` },
                      { id: 'purchased', label: `Purchased (${ownedVillains.length})` },
                      { id: 'locked', label: 'Locked' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterMode(f.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        filterMode === f.id
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[430px] overflow-y-auto custom-scroll pr-1">
                {filteredVillains.map((v) => {
                  const unlocked = profile.unlockedCharacters.includes(v.id);
                  const active =
                    profile.activeCharacterId === v.id && transformForm !== 'civilian';
                  const canBuy =
                    !v.isSecret &&
                    profile.coins >= v.costCoins &&
                    profile.level >= v.requiredLevel;
                  const mastery = getVillainMastery(profile, v.id);
                  const primaryHex = `#${v.colors.primary.toString(16).padStart(6, '0')}`;
                  const accentHex = `#${v.colors.accent.toString(16).padStart(6, '0')}`;
                  const isPreview = previewChar.id === v.id;

                  return (
                    <div
                      key={v.id}
                      onClick={() => setPreviewId(v.id)}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-rose-500/15 border-rose-400/80'
                          : isPreview
                            ? 'bg-purple-500/10 border-purple-400/60'
                            : unlocked
                              ? 'bg-slate-900/95 border-emerald-500/25 hover:border-rose-400/40'
                              : 'bg-slate-950/90 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-9 h-9 rounded-lg border border-white/20 shrink-0 flex items-center justify-center"
                              style={{
                                background: `linear-gradient(135deg, ${primaryHex} 50%, ${accentHex} 100%)`,
                                opacity: unlocked ? 1 : 0.65,
                              }}
                            >
                              {unlocked ? (
                                <Skull className="w-4 h-4 text-white drop-shadow" />
                              ) : (
                                <Lock className="w-4 h-4 text-white drop-shadow" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-display text-sm font-bold text-white truncate">
                                {v.name}
                              </div>
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-300 truncate">
                                {v.isPowerfulVillain ? 'Powerful Apex Villain' : 'Multiverse Villain'}
                                {' · '}
                                {v.rarity}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold uppercase shrink-0 ${
                              active
                                ? 'text-rose-300'
                                : unlocked
                                  ? 'text-emerald-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {active ? 'Evil Active' : unlocked ? 'Purchased' : 'Locked'}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                          {v.description}
                        </p>

                        <div className="text-[10px] font-mono-num text-slate-400">
                          HP {v.traits.maxHealth} · ARM {v.traits.armor} · SPD{' '}
                          {v.traits.speedMult.toFixed(2)}x · JMP {v.traits.jumpMult.toFixed(2)}x
                        </div>

                        <div className="text-[10px] text-purple-300 truncate">
                          Powers: {v.abilities.map((ab) => POWERS[ab]?.name).join(' · ')}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                        {unlocked ? (
                          <>
                            <span className="text-[10px] font-mono-num text-slate-300">
                              Lv.{mastery.level} · Rank {mastery.powerRank}/5
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onBecomeVillain(v.id);
                                onClose();
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                active
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-rose-500/25 hover:bg-rose-500 text-rose-100 hover:text-white border border-rose-400/40'
                              }`}
                            >
                              {active ? 'Active Evil Form' : 'Become Villain'}
                            </button>
                          </>
                        ) : v.isSecret ? (
                          <div className="w-full py-1.5 rounded-lg bg-slate-900 border border-amber-400/30 text-center text-[11px] font-semibold text-amber-300">
                            Unlock via Secret Story Mission
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canBuy || busyId === v.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePurchase(v.id);
                            }}
                            className={`w-full py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                              canBuy
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            {busyId === v.id
                              ? 'Purchasing...'
                              : profile.level < v.requiredLevel
                                ? `Req Lv.${v.requiredLevel} · ${v.costCoins}c`
                                : profile.coins < v.costCoins
                                  ? `Need ${v.costCoins} Coins`
                                  : `Unlock (${v.costCoins}c)`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: POWER UPGRADE STATION */}
          {tab === 'upgrades' && (
            <div className="space-y-3 max-h-[470px] overflow-y-auto custom-scroll pr-1">
              {ownedVillains.length === 0 ? (
                <div className="p-8 rounded-xl bg-slate-900/90 border border-white/10 text-center space-y-3">
                  <Skull className="w-9 h-9 text-rose-400 mx-auto" />
                  <div className="font-display text-base font-bold text-white">
                    No Playable Villains Purchased Yet
                  </div>
                  <p className="text-xs text-slate-300 max-w-md mx-auto">
                    Purchase any Villain in the Villains tab with earned Coins to transform into
                    Evil Mode and upgrade their Power Rank up to Rank 5 (Omega Overlord).
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('villains')}
                    className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold"
                  >
                    Browse Villain Collection
                  </button>
                </div>
              ) : (
                ownedVillains.map((v) => {
                  const m = getVillainMastery(profile, v.id);
                  const xpReq = xpRequiredForVillainLevel(m.level);
                  const curSpec = getVillainPowerRankSpecs(m.powerRank, v.rarity);
                  const nextRankNum = Math.min(5, m.powerRank + 1) as 1 | 2 | 3 | 4 | 5;
                  const nextSpec = getVillainPowerRankSpecs(nextRankNum, v.rarity);
                  const maxed = m.powerRank >= 5;
                  const enoughCoins = profile.coins >= nextSpec.coins;
                  const enoughRep = (profile.evilReputation || 0) >= nextSpec.requiredReputation;
                  const canUpgrade = !maxed && enoughCoins && enoughRep;

                  return (
                    <div
                      key={v.id}
                      onClick={() => setPreviewId(v.id)}
                      className="p-4 rounded-xl bg-slate-900/95 border border-white/10 hover:border-rose-400/40 space-y-3 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-display text-base font-bold text-white">
                            {v.name}
                          </div>
                          <div className="text-xs text-rose-300 font-semibold">
                            Rank {m.powerRank}/5 · {curSpec.title}
                          </div>
                        </div>
                        <div className="text-right font-mono-num text-xs">
                          <div className="text-purple-300 font-bold">Mastery Lv.{m.level}</div>
                          <div className="text-slate-400">
                            {m.xp}/{xpReq} XP
                          </div>
                        </div>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-rose-500 to-purple-500"
                          style={{ width: `${Math.min(100, Math.round((m.xp / xpReq) * 100))}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
                        <div className="p-2 rounded bg-slate-950/90 border border-white/5">
                          <div className="text-slate-400">Power DMG</div>
                          <div className="text-rose-300 font-bold">+{curSpec.powerDamagePct}%</div>
                        </div>
                        <div className="p-2 rounded bg-slate-950/90 border border-white/5">
                          <div className="text-slate-400">Super Jump</div>
                          <div className="text-amber-300 font-bold">+{curSpec.jumpBoostPct}%</div>
                        </div>
                        <div className="p-2 rounded bg-slate-950/90 border border-white/5">
                          <div className="text-slate-400">Defense</div>
                          <div className="text-sky-300 font-bold">+{curSpec.defenseBonus}</div>
                        </div>
                        <div className="p-2 rounded bg-slate-950/90 border border-white/5">
                          <div className="text-slate-400">Max Energy</div>
                          <div className="text-purple-300 font-bold">+{curSpec.energyBonus}</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                        {maxed ? (
                          <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                            <Crown className="w-4 h-4" />
                            Omega Overlord Max Rank Reached
                          </span>
                        ) : (
                          <div className="text-[11px] font-mono-num text-slate-300">
                            Next ({nextSpec.title}):{' '}
                            <span className={enoughCoins ? 'text-amber-300' : 'text-rose-400'}>
                              {nextSpec.coins} Coins
                            </span>
                            {nextSpec.requiredReputation > 0 && (
                              <>
                                {' · '}
                                <span className={enoughRep ? 'text-purple-300' : 'text-rose-400'}>
                                  {nextSpec.requiredReputation} Evil Rep
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onBecomeVillain(v.id);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
                          >
                            Equip Evil
                          </button>
                          {!maxed && (
                            <button
                              type="button"
                              disabled={!canUpgrade || busyId === v.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpgrade(v.id);
                              }}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                canUpgrade
                                  ? 'bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 text-slate-950'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {busyId === v.id
                                ? 'Upgrading...'
                                : `Upgrade Rank ${nextRankNum}`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: ABILITY TESTING ARENA LAB */}
          {tab === 'arena' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-purple-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-white">Signature Villain Powers &amp; Loadout Lab</span>
                  <div className="text-slate-400 mt-0.5">
                    Fire abilities against the 3D Arena Target Dummy with live rank multipliers (+
                    {evilRank.powerBonusPct +
                      getVillainPowerRankSpecs(previewMastery.powerRank, previewChar.rarity)
                        .powerDamagePct}
                    % DMG).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDummyHp(200)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
                >
                  Reset Dummy HP
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto custom-scroll pr-1">
                {testAbilities.map((pid) => {
                  const pDef = POWERS[pid];
                  if (!pDef) return null;
                  const unlocked = profile.unlockedPowers.includes(pid);
                  const dmg = computeAbilityDamage(pid);
                  return (
                    <div
                      key={pid}
                      className="p-3.5 rounded-xl bg-slate-900/95 border border-white/10 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                            <Zap className="w-4 h-4 shrink-0" style={{ color: pDef.color }} />
                            <span>{pDef.name}</span>
                          </div>
                          <span
                            className={`text-[10px] font-bold uppercase ${
                              unlocked ? 'text-emerald-300' : 'text-slate-400'
                            }`}
                          >
                            {unlocked ? 'Owned' : 'Preview'}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold" style={{ color: pDef.color }}>
                          {pDef.tagline} · ~{dmg} DMG
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug">{pDef.description}</p>
                        <div className="text-[10px] font-mono-num text-slate-400">
                          Energy: {pDef.energyCost} · Cooldown: {pDef.cooldown}s
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTestPower(pid)}
                        className="w-full py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/40 text-xs font-bold text-rose-100 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        Test Ability in Arena
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: EVIL RANKS, MISSIONS & ACHIEVEMENTS */}
          {tab === 'ranks' && (
            <div className="space-y-4 max-h-[470px] overflow-y-auto custom-scroll pr-1">
              <div className="p-4 rounded-xl bg-slate-900/95 border border-rose-500/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs uppercase font-bold text-rose-400 tracking-wider">
                      Evil Reputation Progression
                    </div>
                    <div className="font-display text-lg font-bold text-white">
                      Rank {evilRank.rank}: {evilRank.title}
                    </div>
                  </div>
                  <div className="text-right font-mono-num text-xs">
                    <div className="text-purple-300 font-bold">
                      {profile.evilReputation || 0} Reputation
                    </div>
                    <div className="text-slate-400">
                      {nextEvilRank
                        ? `Next: ${nextEvilRank.minReputation} (${nextEvilRank.title})`
                        : 'Maximum Evil Rank Reached'}
                    </div>
                  </div>
                </div>
                {nextEvilRank && (
                  <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 via-purple-500 to-amber-400"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            4,
                            Math.round(
                              (((profile.evilReputation || 0) - evilRank.minReputation) /
                                Math.max(1, nextEvilRank.minReputation - evilRank.minReputation)) *
                                100
                            )
                          )
                        )}%`,
                      }}
                    />
                  </div>
                )}
                <div className="text-xs text-slate-300">{evilRank.npcReaction}</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px] font-mono-num">
                  {EVIL_RANKS.map((r) => {
                    const reached = evilRank.rank >= r.rank;
                    return (
                      <div
                        key={r.rank}
                        className={`p-2 rounded-lg border ${
                          reached
                            ? 'bg-rose-500/10 border-rose-400/40 text-white'
                            : 'bg-slate-950/70 border-white/5 text-slate-500'
                        }`}
                      >
                        <div className="font-bold" style={{ color: reached ? r.color : undefined }}>
                          R{r.rank} · {r.title}
                        </div>
                        <div>
                          {r.minReputation} Rep · +{r.powerBonusPct}% DMG
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Villain Missions */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-4 h-4" />
                  Villain Missions
                </div>
                {VILLAIN_MISSIONS.map((m) => {
                  const claimed = (profile.completedVillainMissions || []).includes(m.id);
                  const cur = getVillainMissionProgress(profile, m);
                  const ready = !claimed && cur >= m.target;
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-slate-900/95 border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-sm font-bold text-white flex items-center gap-1.5">
                          {claimed && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                          <span>{m.title}</span>
                        </div>
                        <div className="text-xs text-slate-300">{m.description}</div>
                        <div className="text-[11px] font-mono-num text-amber-300">
                          Reward: +{m.rewardCoins} Coins · +{m.rewardReputation} Evil Rep · +
                          {m.rewardVillainXp} Villain XP
                        </div>
                      </div>
                      {claimed ? (
                        <span className="text-xs font-bold text-emerald-400 shrink-0">Claimed</span>
                      ) : ready ? (
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => handleClaimMission(m.id)}
                          className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0"
                        >
                          {busyId === m.id ? 'Claiming...' : 'Claim Reward'}
                        </button>
                      ) : (
                        <span className="text-xs font-mono-num text-slate-400 shrink-0">
                          {Math.min(cur, m.target)}/{m.target}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Villain Achievements */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
                  <Trophy className="w-4 h-4" />
                  Villain Achievements
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {VILLAIN_ACHIEVEMENTS.map((ach) => {
                    const done = (profile.unlockedVillainAchievements || []).includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`p-3 rounded-xl border ${
                          done
                            ? 'bg-purple-500/15 border-purple-400/45'
                            : 'bg-slate-950/75 border-white/10 opacity-80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            {done ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <Shield className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            )}
                            {ach.title}
                          </span>
                          <span className="text-[11px] font-mono-num text-amber-300">
                            +{ach.rewardCoins}c
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">{ach.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Tips */}
      <div className="px-4 py-2.5 rounded-lg bg-slate-950/80 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <Swords className="w-3.5 h-3.5 text-rose-400" />
          Evil Form boosts Super-Jump, Speed, Defense &amp; Max Energy; animals flee and villain squads bow at Rank 3+ or Apex form!
        </span>
        <span className="flex items-center gap-1 font-mono-num text-slate-300">
          <TrendingUp className="w-3.5 h-3.5 text-purple-400" />
          Use Evil Powers in worlds to level up Villain Mastery automatically.
        </span>
      </div>
    </div>
  );
}
