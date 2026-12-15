import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarAppearance, SuitId, SuitTier, TransformForm } from '../shared/types.ts';
import {
  DEFAULT_AVATAR_APPEARANCE,
  createHeroAvatar,
  type HeroAvatarRig,
} from '../game/playerModel.ts';

interface HeroPreview3DProps {
  suitId: SuitId;
  characterId?: string;
  appearance?: AvatarAppearance;
  transformForm?: TransformForm;
  suitTier?: SuitTier;
  upgradePulse?: number;
  className?: string;
}

export function HeroPreview3D({
  suitId,
  characterId = '',
  appearance,
  transformForm = 'civilian',
  suitTier = 1,
  upgradePulse = 0,
  className = '',
}: HeroPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HeroAvatarRig | null>(null);

  useEffect(() => {
    const container = mountRef.current;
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

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 260, container.clientHeight || 320);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 260) / (container.clientHeight || 320),
      0.1,
      50
    );
    camera.position.set(0, 1.35, -3.1);
    camera.lookAt(0, 1.0, 0);

    const key = new THREE.DirectionalLight(0xfff4d6, 1.7);
    key.position.set(-2, 4, -3);
    scene.add(key);
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    scene.add(hemi);

    const pedGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.12, 24);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.7,
      roughness: 0.3,
    });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.06;
    scene.add(ped);

    const rig = createHeroAvatar(
      suitId,
      undefined,
      characterId,
      appearance || DEFAULT_AVATAR_APPEARANCE,
      characterId ? transformForm : 'civilian'
    );
    rigRef.current = rig;
    scene.add(rig.root);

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
      rig.root.rotation.y += dt * 0.65;
      rig.updateAnimation(dt, clock.elapsedTime, false, false, false, false, 0);
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 260;
      const h = container.clientHeight || 320;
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
      rig.dispose();
      pedGeo.dispose();
      pedMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    if (appearance) rig.applyAppearance(appearance);
    if (characterId) {
      rig.applyCharacter(characterId);
      rig.applyTransformForm(transformForm);
      rig.applySuitTier(suitTier);
    } else {
      rig.applySuit(suitId);
      rig.applyTransformForm('civilian');
      rig.applySuitTier(1);
    }
  }, [suitId, characterId, appearance, transformForm, suitTier]);

  useEffect(() => {
    if (upgradePulse > 0 && rigRef.current && characterId) {
      rigRef.current.playUpgradeBurst(suitTier);
    }
  }, [upgradePulse]);

  return <div ref={mountRef} className={`w-full h-full ${className}`} />;
}
