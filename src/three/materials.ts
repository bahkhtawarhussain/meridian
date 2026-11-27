import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export type FinishId = 'slate' | 'titanium' | 'brass' | 'stone';

export interface FinishPreset {
  id: FinishId;
  label: string;
  swatchHex: string;
  primaryHex: number;
  metalHex: number;
  accentHex: number;
}

export const FINISH_PRESETS: FinishPreset[] = [
  {
    id: 'slate',
    label: 'Matte Slate',
    swatchHex: '#2A2C30',
    primaryHex: 0x26282c,
    metalHex: 0x8d939c,
    accentHex: 0xc29864,
  },
  {
    id: 'titanium',
    label: 'Brushed Titanium',
    swatchHex: '#9BA2AA',
    primaryHex: 0x7e858e,
    metalHex: 0xcbd1d8,
    accentHex: 0x2b2d31,
  },
  {
    id: 'brass',
    label: 'Champagne Brass',
    swatchHex: '#C5A267',
    primaryHex: 0x312c26,
    metalHex: 0xc9a565,
    accentHex: 0xe6d6b8,
  },
  {
    id: 'stone',
    label: 'Warm Travertine',
    swatchHex: '#DCD5C7',
    primaryHex: 0xd9d1c2,
    metalHex: 0x524e47,
    accentHex: 0x8f6642,
  },
];

export interface MaterialPalette {
  primaryBody: THREE.MeshStandardMaterial;
  brushedMetal: THREE.MeshPhysicalMaterial;
  polishedBrass: THREE.MeshStandardMaterial;
  softCushion: THREE.MeshPhysicalMaterial;
  walnutWood: THREE.MeshStandardMaterial;
  saddleLeather: THREE.MeshStandardMaterial;
  merinoFabric: THREE.MeshPhysicalMaterial;
  travertine: THREE.MeshStandardMaterial;
  ledEmissive: THREE.MeshStandardMaterial;
  oledPanel: THREE.MeshStandardMaterial;
  darkChassis: THREE.MeshStandardMaterial;
  applyFinish: (finish: FinishId) => void;
  dispose: () => void;
}

export function createMaterialPalette(textures: ProceduralTextureSet): MaterialPalette {
  const primaryBody = new THREE.MeshStandardMaterial({
    color: 0x26282c,
    roughness: 0.62,
    metalness: 0.14,
  });

  const brushedMetal = new THREE.MeshPhysicalMaterial({
    color: 0x9aa0a8,
    roughness: 0.22,
    metalness: 0.92,
    roughnessMap: textures.brushedRoughness,
    anisotropy: 0.78,
    anisotropyRotation: Math.PI / 4,
    clearcoat: 0.2,
  });

  const polishedBrass = new THREE.MeshStandardMaterial({
    color: 0xc8a363,
    roughness: 0.2,
    metalness: 0.94,
  });

  const softCushion = new THREE.MeshPhysicalMaterial({
    color: 0x1b1c1f,
    roughness: 0.85,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x52565e),
  });

  const walnutWood = new THREE.MeshStandardMaterial({
    color: 0x5d3d27,
    roughness: 0.56,
    metalness: 0.04,
    bumpMap: textures.travertineBump,
    bumpScale: 0.012,
  });

  const saddleLeather = new THREE.MeshStandardMaterial({
    color: 0x764729,
    roughness: 0.66,
    metalness: 0.03,
    bumpMap: textures.leatherBump,
    bumpScale: 0.018,
  });

  const merinoFabric = new THREE.MeshPhysicalMaterial({
    color: 0x33363b,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.9,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0x6d727c),
    bumpMap: textures.fabricBump,
    bumpScale: 0.014,
  });

  const travertine = new THREE.MeshStandardMaterial({
    map: textures.travertineColor,
    bumpMap: textures.travertineBump,
    bumpScale: 0.015,
    roughness: 0.78,
    metalness: 0.02,
  });

  const ledEmissive = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: new THREE.Color(0xffdfa3),
    emissiveIntensity: 1.5,
    roughness: 0.3,
    metalness: 0.0,
  });

  const oledPanel = new THREE.MeshStandardMaterial({
    map: textures.kettleDisplay,
    emissiveMap: textures.kettleDisplay,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.55,
    roughness: 0.15,
    metalness: 0.1,
  });

  const darkChassis = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.45,
    metalness: 0.35,
  });

  const allMaterials: THREE.Material[] = [
    primaryBody,
    brushedMetal,
    polishedBrass,
    softCushion,
    walnutWood,
    saddleLeather,
    merinoFabric,
    travertine,
    ledEmissive,
    oledPanel,
    darkChassis,
  ];

  const applyFinish = (finishId: FinishId) => {
    const preset = FINISH_PRESETS.find((f) => f.id === finishId) || FINISH_PRESETS[0];
    primaryBody.color.setHex(preset.primaryHex);
    brushedMetal.color.setHex(preset.metalHex);
    polishedBrass.color.setHex(preset.accentHex);
    merinoFabric.color.setHex(preset.primaryHex);
    saddleLeather.color.setHex(finishId === 'slate' ? 0x6f4327 : finishId === 'titanium' ? 0x4b4844 : preset.accentHex);
  };

  return {
    primaryBody,
    brushedMetal,
    polishedBrass,
    softCushion,
    walnutWood,
    saddleLeather,
    merinoFabric,
    travertine,
    ledEmissive,
    oledPanel,
    darkChassis,
    applyFinish,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
