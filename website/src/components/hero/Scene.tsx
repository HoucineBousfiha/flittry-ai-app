import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, useTexture } from '@react-three/drei';
import { easing } from 'maath';
import { Suspense, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import * as THREE from 'three';

import { MOODS } from '../../lib/moods';
import { IMG } from '../../lib/site';
import { keySound } from './sound';

export type SceneApi = {
  /** Press a key for a moment, as the opening demo does ("KeyF", "Enter"…). */
  tap: (code: string, ms?: number) => void;
};

export type KeyText = { shift: string; delete: string; font: string; legends: Record<string, string> };

type Props = {
  mood: number;
  holding: boolean;
  dark: boolean;
  still: boolean;
  running: boolean;
  sound: boolean;
  /** The mood names, in order, and the words on the keys, in the page's language. */
  names: string[];
  keys: KeyText;
  api: Ref<SceneApi>;
  onHover: (i: number) => void;
  onSpace: (down: boolean) => void;
  onReturn: () => void;
  onReady: () => void;
};

/** The keyboard's colors in each theme. */
const LOOK = {
  light: { caseTop: '#b79cf7', plate: '#7e5fe0', cap: '#fbf9ff', capAlt: '#dccdfc', legend: '#2a1b5e', tile: '#e9defe', tileA: 0.5, glow: 0.55 },
  dark: { caseTop: '#3a2a86', plate: '#150b33', cap: '#4d3aa6', capAlt: '#35267e', legend: '#f3efff', tile: '#b9a2ff', tileA: 0.22, glow: 1 },
};

const U = 0.66; // key pitch, left to right
const ROW = 0.72; // key pitch, row to row
const CAP_H = 0.34; // keycap height
const TRAVEL = 0.17; // how far a key goes down

type KeyDef = { code: string; label: string; x: number; y: number; w: number; kind: 'letter' | 'mod' | 'space' | 'return' };

/** An iPhone-style layout with real keycaps. `code` matches the visitor's own keyboard. */
function layout(): KeyDef[] {
  const keys: KeyDef[] = [];
  const row = (letters: string, y: number, shift: number) =>
    [...letters].forEach((ch, i) => keys.push({ code: `Key${ch}`, label: ch, x: (i - shift) * U, y, w: 0.58, kind: 'letter' }));
  row('QWERTYUIOP', ROW * 1.5, 4.5);
  row('ASDFGHJKL', ROW * 0.5, 4);
  row('ZXCVBNM', -ROW * 0.5, 3);
  keys.push({ code: 'ShiftLeft', label: 'shift', x: -2.86, y: -ROW * 0.5, w: 0.84, kind: 'mod' });
  keys.push({ code: 'Backspace', label: 'delete', x: 2.86, y: -ROW * 0.5, w: 0.84, kind: 'mod' });
  keys.push({ code: 'Digit1', label: '123', x: -2.62, y: -ROW * 1.5, w: 1.32, kind: 'mod' });
  keys.push({ code: 'Space', label: '', x: 0, y: -ROW * 1.5, w: 3.76, kind: 'space' });
  keys.push({ code: 'Enter', label: 'return', x: 2.62, y: -ROW * 1.5, w: 1.32, kind: 'return' });
  return keys;
}
const KEYS = layout();
const SPACE = KEYS.findIndex((k) => k.kind === 'space');
const INDEX = new Map(KEYS.map((k, i) => [k.code, i]));
INDEX.set('ShiftRight', INDEX.get('ShiftLeft')!);

/** A rounded slab, centered, `depth` thick with soft edges. */
function slabGeometry(w: number, h: number, r: number, depth: number, bevel = Math.min(0.035, depth / 3)) {
  const x = -w / 2 + bevel;
  const y = -h / 2 + bevel;
  const iw = w - bevel * 2;
  const ih = h - bevel * 2;
  const rr = Math.min(r, iw / 2, ih / 2);
  const shape = new THREE.Shape();
  shape.moveTo(x + rr, y);
  shape.lineTo(x + iw - rr, y);
  shape.quadraticCurveTo(x + iw, y, x + iw, y + rr);
  shape.lineTo(x + iw, y + ih - rr);
  shape.quadraticCurveTo(x + iw, y + ih, x + iw - rr, y + ih);
  shape.lineTo(x + rr, y + ih);
  shape.quadraticCurveTo(x, y + ih, x, y + ih - rr);
  shape.lineTo(x, y + rr);
  shape.quadraticCurveTo(x, y, x + rr, y);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 12 });
  geometry.center();
  return geometry;
}

/** A sculpted keycap: wide at the foot, narrower at the top, like a real one. Its foot sits at z = 0. */
function capGeometry(w: number) {
  const h = 0.62;
  const g = slabGeometry(w, h, 0.15, CAP_H, 0.06);
  const pos = g.attributes.position;
  const inset = 0.075;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getZ(i) / CAP_H + 0.5; // 0 at the foot, 1 at the top
    pos.setX(i, pos.getX(i) * (1 - (2 * inset * t) / w));
    pos.setY(i, pos.getY(i) * (1 - (2 * inset * t) / h) + inset * 0.35 * t); // the top leans back a little
    pos.setZ(i, pos.getZ(i) + CAP_H / 2);
  }
  g.computeVertexNormals();
  return g;
}

function legendTexture(label: string, wide: boolean, font: string, sparkle = false) {
  const c = document.createElement('canvas');
  c.width = wide ? 256 : 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (sparkle) {
    // The four-point sparkle: Flittry's mark for "written by AI".
    g.translate(128, 64);
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.moveTo(0, -46);
      g.quadraticCurveTo(6, -6, 46, 0);
      g.quadraticCurveTo(6, 6, 0, 46);
      g.quadraticCurveTo(-6, 6, -46, 0);
      g.quadraticCurveTo(-6, -6, 0, -46);
    }
    g.fill();
  } else {
    g.font = `600 ${wide ? 66 : 80}px ${font}`;
    // Long words ("Confident", "delete") shrink to fit the cap.
    const over = g.measureText(label).width / (c.width - 16);
    if (over > 1) g.font = g.font.replace(/\d+px/, `${Math.floor((wide ? 66 : 80) / over)}px`);
    g.fillText(label, c.width / 2, 70);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

type KeyboardProps = Pick<Props, 'mood' | 'holding' | 'dark' | 'still' | 'sound' | 'api' | 'names' | 'keys' | 'onSpace' | 'onReturn'> & { glow: THREE.Texture };

function Keyboard({ mood, holding, dark, still, sound, api, names, keys, glow, onSpace, onReturn }: KeyboardProps) {
  const look = dark ? LOOK.dark : LOOK.light;
  const moodColor = useMemo(() => new THREE.Color(MOODS[mood].color), [mood]);
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const done = () => alive && setFontReady(true);
    // Ask for the letters we draw, so the right part of the font is downloaded (Arabic has its own).
    document.fonts.load(`600 64px ${keys.font}`, `Aa${Object.values(keys.legends).join('')}${names.join('')}`).then(done, done);
    return () => {
      alive = false;
    };
  }, [keys, names]);

  const geo = useMemo(
    () => ({
      body: slabGeometry(7.5, 3.75, 0.5, 0.5, 0.09),
      plate: slabGeometry(6.98, 3.2, 0.3, 0.06, 0.02),
      caps: new Map([...new Set(KEYS.map((k) => k.w))].map((w) => [w, capGeometry(w)])),
    }),
    [],
  );
  const legends = useMemo(() => {
    if (!fontReady) return null;
    return KEYS.map((k) => {
      if (k.kind === 'space') return null;
      if (k.kind === 'return') return legendTexture('', true, keys.font, true);
      const word = k.code === 'ShiftLeft' ? keys.shift : k.code === 'Backspace' ? keys.delete : (keys.legends[k.code] ?? k.label);
      return legendTexture(word, k.kind !== 'letter', keys.font);
    });
  }, [fontReady, keys]);
  const moodNames = useMemo(() => (fontReady ? names.map((n) => legendTexture(n, true, keys.font)) : null), [fontReady, names, keys]);

  // Each key is a small spring: where it is (0 up, 1 down), how fast it moves, and whether it is held.
  const sim = useRef({ p: new Float32Array(KEYS.length), v: new Float32Array(KEYS.length), held: new Uint8Array(KEYS.length), hover: -1, pointer: -1, energy: 0 });
  const waves = useRef<{ at: number; key: number; kick: number }[]>([]);
  const clock = useRef(0);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const caps = useRef<(THREE.Mesh | null)[]>([]);
  const under = useRef<THREE.MeshBasicMaterial>(null);
  const soundOn = useRef(sound);
  soundOn.current = sound;
  const live = useRef({ onSpace, onReturn });
  live.current = { onSpace, onReturn };

  const press = useRef({
    down(i: number, real = true) {
      const s = sim.current;
      if (i < 0 || s.held[i]) return;
      s.held[i] = 1;
      s.energy = Math.min(1.4, s.energy + 0.5);
      const k = KEYS[i];
      if (soundOn.current && real) keySound('down', k.kind === 'space' ? 1 : k.kind === 'letter' ? 0 : 0.5);
      // A press sends a small wave through the keys around it; return sends a big one.
      const big = k.kind === 'return';
      KEYS.forEach((other, j) => {
        if (j === i) return;
        const d = Math.hypot(other.x - k.x, (other.y - k.y) * 1.1);
        const reach = big ? 9 : 1.9;
        if (d > reach) return;
        waves.current.push({ at: clock.current + d * (big ? 0.075 : 0.05), key: j, kick: (big ? 7.5 : 3.2) * Math.exp(-d * (big ? 0.22 : 0.9)) });
      });
      if (k.kind === 'space') live.current.onSpace(true);
      if (big) live.current.onReturn();
    },
    up(i: number, real = true) {
      const s = sim.current;
      if (i < 0 || !s.held[i]) return;
      s.held[i] = 0;
      if (soundOn.current && real) keySound('up', KEYS[i].kind === 'space' ? 1 : 0);
      if (KEYS[i].kind === 'space') live.current.onSpace(false);
    },
  }).current;

  useImperativeHandle(api, () => ({
    tap(code, ms = 110) {
      const i = INDEX.get(code);
      if (i === undefined) return;
      press.down(i, false);
      window.setTimeout(() => press.up(i, false), ms);
    },
  }));

  // The visitor's own keyboard plays the keys too.
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return e.metaKey || e.ctrlKey || e.altKey || !!t?.closest?.('input, textarea, select, button, a, summary, [contenteditable]');
    };
    const down = (e: KeyboardEvent) => {
      if (e.repeat || typing(e) || e.code === 'Space') return;
      const i = INDEX.get(e.code);
      if (i !== undefined) press.down(i);
    };
    const up = (e: KeyboardEvent) => {
      const i = INDEX.get(e.code);
      if (i !== undefined) press.up(i);
    };
    const release = () => {
      const s = sim.current;
      if (s.pointer >= 0) press.up(s.pointer);
      s.pointer = -1;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [press]);

  useFrame((_, delta) => {
    const s = sim.current;
    const dt = Math.min(delta, 1 / 30);
    clock.current += dt;
    // Deliver the waves whose time has come.
    if (waves.current.length) {
      waves.current = waves.current.filter((w) => {
        if (w.at > clock.current) return true;
        if (!still) s.v[w.key] += w.kick;
        return false;
      });
    }
    for (let i = 0; i < KEYS.length; i++) {
      const held = s.held[i] || (i === SPACE && holding);
      const target = held ? 1 : s.hover === i ? 0.14 : 0;
      // Down is firm and quick; the way back up is a looser spring, so the key bounces once.
      const k = held ? 900 : 420;
      const c = held ? 46 : still ? 44 : 17;
      s.v[i] += (k * (target - s.p[i]) - c * s.v[i]) * dt;
      s.p[i] = Math.max(-0.35, Math.min(1.08, s.p[i] + s.v[i] * dt));
      const group = groups.current[i];
      const cap = caps.current[i];
      if (!group || !cap) continue;
      const p = s.p[i];
      group.position.z = -p * TRAVEL;
      // A little squash as it bottoms out: flatter and wider, like soft plastic.
      const squash = Math.max(0, p);
      cap.scale.set(1 + squash * 0.035, 1 + squash * 0.035, 1 - squash * 0.1);
      const mat = cap.material as THREE.MeshPhysicalMaterial;
      mat.emissive.copy(moodColor);
      mat.emissiveIntensity = Math.max(0, p) * (dark ? 0.85 : 0.5) + (i === SPACE ? 0.22 : 0);
    }
    s.energy = Math.max(0, s.energy - dt * 1.6);
    if (under.current) {
      under.current.color.lerp(moodColor, 1 - Math.exp(-dt * 8));
      under.current.opacity = look.glow * (0.5 + Math.min(1, s.energy) * 0.5);
    }
  });

  const handlers = (i: number) => ({
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      sim.current.pointer = i;
      press.down(i);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      const s = sim.current;
      // Dragging across the keys plays them one after another, except while the space bar is held.
      if (s.pointer >= 0 && s.pointer !== i && s.pointer !== SPACE && e.buttons > 0) {
        press.up(s.pointer);
        s.pointer = i;
        press.down(i);
      } else if (e.pointerType === 'mouse') {
        s.hover = i;
        document.body.style.cursor = 'pointer';
      }
    },
    onPointerOut: () => {
      if (sim.current.hover === i) sim.current.hover = -1;
      document.body.style.cursor = '';
    },
  });

  return (
    <group position={[0, -1.3, 0.4]} rotation={[-0.98, 0, 0]}>
      <mesh geometry={geo.body} position={[0, 0, -0.33]}>
        <meshPhysicalMaterial color={look.caseTop} roughness={0.28} clearcoat={1} clearcoatRoughness={0.18} />
      </mesh>
      <mesh geometry={geo.plate} position={[0, 0, -0.07]}>
        <meshStandardMaterial color={look.plate} roughness={0.6} />
      </mesh>
      {/* The light under the keys, in the color of the mood. */}
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[8.4, 4.6]} />
        <meshBasicMaterial ref={under} map={glow} color={MOODS[mood].color} transparent opacity={look.glow * 0.5} depthWrite={false} toneMapped={false} />
      </mesh>
      {KEYS.map((k, i) => {
        const special = k.kind === 'return';
        const legend = k.kind === 'space' ? moodNames?.[mood] : legends?.[i];
        const wide = k.kind !== 'letter';
        return (
          <group key={k.code} ref={(el) => void (groups.current[i] = el)} position={[k.x, k.y, 0]} {...handlers(i)}>
            <mesh ref={(el) => void (caps.current[i] = el)} geometry={geo.caps.get(k.w)}>
              <meshPhysicalMaterial
                color={special ? '#6a48ea' : k.kind === 'mod' ? look.capAlt : look.cap}
                roughness={0.3}
                clearcoat={1}
                clearcoatRoughness={0.14}
                emissive={MOODS[mood].color}
                emissiveIntensity={0}
              />
            </mesh>
            {legend && (
              <mesh position={[0, 0.026, CAP_H + 0.004]}>
                <planeGeometry args={wide ? [0.68, 0.34] : [0.32, 0.32]} />
                <meshBasicMaterial map={legend} color={special ? '#ffffff' : look.legend} transparent opacity={k.kind === 'space' ? 0.55 : 0.92} depthWrite={false} toneMapped={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function MoodTile({ i, mood, dark, still, texture, glow, tile, onHover }: { i: number; tile: THREE.BufferGeometry; mood: number; dark: boolean; still: boolean; texture: THREE.Texture; glow: THREE.Texture; onHover: (i: number) => void }) {
  const group = useRef<THREE.Group>(null);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const face = useRef<THREE.MeshBasicMaterial>(null);
  const look = dark ? LOOK.dark : LOOK.light;
  const off = i - 2;

  useFrame((state, dt) => {
    if (!group.current || !halo.current || !face.current) return;
    const sel = i === mood;
    const float = still ? 0 : Math.sin(state.clock.elapsedTime * 1.3 + i * 1.7) * 0.035;
    // The selected mood lifts, comes forward and straightens, like the keycap in the logo.
    easing.damp3(group.current.position, [off * 1.3, 1.62 - Math.abs(off) ** 1.5 * 0.17 + (sel ? 0.34 : 0) + float, sel ? 0.5 : -0.1], 0.16, dt);
    easing.damp3(group.current.scale, sel ? 1.18 : 0.92, 0.16, dt);
    easing.damp(group.current.rotation, 'z', -off * (sel ? 0.03 : 0.11), 0.16, dt);
    easing.damp(halo.current, 'opacity', sel ? (dark ? 0.75 : 0.42) : 0, 0.2, dt);
    easing.damp(face.current, 'opacity', sel ? 1 : 0.82, 0.2, dt);
  });

  return (
    <group ref={group} position={[off * 1.3, 1.62, 0]} onPointerOver={(e) => (e.pointerType === 'mouse' ? onHover(i) : undefined)} onPointerDown={() => onHover(i)}>
      <mesh position={[0, 0, -0.12]} renderOrder={0}>
        <planeGeometry args={[2.15, 2.15]} />
        <meshBasicMaterial ref={halo} map={glow} color={MOODS[i].color} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={tile} renderOrder={1}>
        <meshPhysicalMaterial color={look.tile} transparent opacity={look.tileA} roughness={0.12} clearcoat={1} clearcoatRoughness={0.08} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 0.09]} renderOrder={2}>
        <planeGeometry args={[0.94, 0.91]} />
        <meshBasicMaterial ref={face} map={texture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Rig({ onHover, onReady, ...kb }: Omit<Props, 'running'>) {
  const rig = useRef<THREE.Group>(null);
  const textures = useTexture(MOODS.map((m) => IMG.mascot(m.id, 480)), (loaded) => {
    for (const t of Array.isArray(loaded) ? loaded : [loaded]) t.colorSpace = THREE.SRGBColorSpace;
    onReady();
  });
  const glow = useMemo(glowTexture, []);
  const tile = useMemo(() => slabGeometry(1.16, 1.34, 0.3, 0.14), []);
  const { width, height } = useThree((s) => s.viewport);
  // Fit the keyboard to the stage, whatever its shape.
  const fit = Math.min(width / 8.3, height / 7.1, 1.05);

  useFrame((state, dt) => {
    if (!rig.current) return;
    // The whole keyboard leans a little toward the pointer, with a soft spring.
    easing.damp(rig.current.rotation, 'y', kb.still ? 0 : state.pointer.x * 0.1, 0.3, dt);
    easing.damp(rig.current.rotation, 'x', kb.still ? 0 : -state.pointer.y * 0.05, 0.3, dt);
  });

  return (
    <group ref={rig} scale={fit} position={[0, 0.2 * fit, 0]}>
      <Keyboard {...kb} glow={glow} />
      {MOODS.map((m, i) => (
        <MoodTile key={m.id} i={i} mood={kb.mood} dark={kb.dark} still={kb.still} texture={textures[i]} glow={glow} tile={tile} onHover={onHover} />
      ))}
    </group>
  );
}

export default function Scene({ running, ...props }: Props) {
  return (
    <Canvas
      dpr={[1, 2]}
      flat
      frameloop={running ? 'always' : 'never'}
      camera={{ position: [0, 0.9, 10], fov: 30 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ camera }) => camera.lookAt(0, 0.1, 0)}
      aria-hidden="true"
    >
      <ambientLight intensity={props.dark ? 0.75 : 1.15} />
      <directionalLight position={[3, 6, 6]} intensity={props.dark ? 1.5 : 1.7} />
      <directionalLight position={[-4, 2, 4]} intensity={0.5} color="#dcbafc" />
      <Suspense fallback={null}>
        <Rig {...props} />
      </Suspense>
      {/* Studio light drawn in code: no file to download. */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#dcbafc" position={[-6, 1, 2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#efc3fd" position={[6, 1, 2]} rotation-y={-Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer form="circle" intensity={2} position={[0, 1, 8]} scale={3} />
      </Environment>
    </Canvas>
  );
}
