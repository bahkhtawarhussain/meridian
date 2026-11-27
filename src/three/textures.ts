import * as THREE from 'three';

export interface ProceduralTextureSet {
  travertineColor: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  brushedRoughness: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  kettleDisplay: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Travertine Stone Albedo (SRGBColorSpace)
  const [travC, travCtx] = makeCanvas(512, 512);
  travCtx.fillStyle = '#E5DFD3';
  travCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * 512;
    const w = 18 + (i % 64);
    const h = 2 + (i % 5);
    travCtx.fillStyle = i % 2 === 0 ? 'rgba(182, 171, 154, 0.28)' : 'rgba(255, 252, 245, 0.35)';
    travCtx.fillRect(x, y, w, h);
  }
  const travertineColor = new THREE.CanvasTexture(travC);
  travertineColor.colorSpace = THREE.SRGBColorSpace;
  travertineColor.wrapS = THREE.RepeatWrapping;
  travertineColor.wrapT = THREE.RepeatWrapping;
  travertineColor.repeat.set(2, 2);
  travertineColor.anisotropy = maxAnisotropy;

  // 2. Travertine Bump (Linear)
  const [travBC, travBCtx] = makeCanvas(256, 256);
  travBCtx.fillStyle = '#808080';
  travBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 300; i++) {
    const x = (Math.sin(i * 29.13) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 47.91) * 0.5 + 0.5) * 256;
    travBCtx.fillStyle = i % 3 === 0 ? '#585858' : '#9E9E9E';
    travBCtx.fillRect(x, y, 10 + (i % 24), 2);
  }
  const travertineBump = new THREE.CanvasTexture(travBC);
  travertineBump.wrapS = THREE.RepeatWrapping;
  travertineBump.wrapT = THREE.RepeatWrapping;
  travertineBump.repeat.set(2, 2);

  // 3. Brushed Metal Roughness (Linear)
  const [brC, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#707070';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 95 + Math.floor((Math.sin(y * 1.9) * 0.5 + 0.5) * 65);
    brCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    brCtx.fillRect(0, y, 256, 1);
  }
  const brushedRoughness = new THREE.CanvasTexture(brC);
  brushedRoughness.wrapS = THREE.RepeatWrapping;
  brushedRoughness.wrapT = THREE.RepeatWrapping;
  brushedRoughness.anisotropy = maxAnisotropy;

  // 4. Pebble Leather Bump (Linear)
  const [leC, leCtx] = makeCanvas(256, 256);
  leCtx.fillStyle = '#7A7A7A';
  leCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = ((i * 73) % 256);
    const y = ((i * 139 + Math.floor(i / 10) * 19) % 256);
    const r = 2 + (i % 3);
    leCtx.fillStyle = i % 2 === 0 ? '#A8A8A8' : '#555555';
    leCtx.beginPath();
    leCtx.arc(x, y, r, 0, Math.PI * 2);
    leCtx.fill();
  }
  const leatherBump = new THREE.CanvasTexture(leC);
  leatherBump.wrapS = THREE.RepeatWrapping;
  leatherBump.wrapT = THREE.RepeatWrapping;
  leatherBump.repeat.set(3, 3);

  // 5. Merino Twill Fabric Bump (Linear)
  const [faC, faCtx] = makeCanvas(256, 256);
  faCtx.fillStyle = '#808080';
  faCtx.fillRect(0, 0, 256, 256);
  faCtx.strokeStyle = '#B8B8B8';
  faCtx.lineWidth = 1.5;
  for (let i = -256; i < 512; i += 6) {
    faCtx.beginPath();
    faCtx.moveTo(i, 0);
    faCtx.lineTo(i + 256, 256);
    faCtx.stroke();
  }
  const fabricBump = new THREE.CanvasTexture(faC);
  fabricBump.wrapS = THREE.RepeatWrapping;
  fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.repeat.set(4, 4);

  // 6. Kettle OLED Temperature Readout (SRGBColorSpace)
  const [kdC, kdCtx] = makeCanvas(256, 96);
  kdCtx.fillStyle = '#111214';
  kdCtx.fillRect(0, 0, 256, 96);
  kdCtx.strokeStyle = '#33363C';
  kdCtx.lineWidth = 4;
  kdCtx.strokeRect(4, 4, 248, 88);
  kdCtx.fillStyle = '#F5E6C8';
  kdCtx.font = 'bold 42px monospace';
  kdCtx.textAlign = 'center';
  kdCtx.textBaseline = 'middle';
  kdCtx.fillText('205°F', 128, 46);
  const kettleDisplay = new THREE.CanvasTexture(kdC);
  kettleDisplay.colorSpace = THREE.SRGBColorSpace;
  kettleDisplay.anisotropy = maxAnisotropy;

  // 7. Radial Soft Contact Shadow
  const [csC, csCtx] = makeCanvas(256, 256);
  const grad = csCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 14, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(15, 14, 12, 0.28)');
  grad.addColorStop(1, 'rgba(15, 14, 12, 0.0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    travertineColor,
    travertineBump,
    brushedRoughness,
    leatherBump,
    fabricBump,
    kettleDisplay,
    contactShadow,
    dispose: () => {
      travertineColor.dispose();
      travertineBump.dispose();
      brushedRoughness.dispose();
      leatherBump.dispose();
      fabricBump.dispose();
      kettleDisplay.dispose();
      contactShadow.dispose();
    },
  };
}
