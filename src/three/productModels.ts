import * as THREE from 'three';
import { MaterialPalette } from './materials';

export interface ExplodablePart {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
}

export interface BuiltProductModel {
  group: THREE.Group;
  parts: ExplodablePart[];
  dispose: () => void;
}

function registerPart(
  parts: ExplodablePart[],
  geometries: THREE.BufferGeometry[],
  mesh: THREE.Object3D,
  label: string,
  explodeX: number,
  explodeY: number,
  explodeZ: number
) {
  mesh.userData.partLabel = label;
  mesh.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      m.layers.enable(1);
      m.userData.partLabel = label;
      if (m.geometry && !geometries.includes(m.geometry)) {
        geometries.push(m.geometry);
      }
    }
  });
  parts.push({
    mesh,
    basePos: mesh.position.clone(),
    explodeDelta: new THREE.Vector3(explodeX, explodeY, explodeZ),
  });
}

// 1. Aether S1 Wireless Studio Headphones (9 distinct parts, bottom-center grounded on stand)
function buildHeadphones(mat: MaterialPalette, parts: ExplodablePart[], geos: THREE.BufferGeometry[]): THREE.Group {
  const root = new THREE.Group();

  // Weighted machined desk display stand base (grounded at y = 0)
  const standBaseGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.07, 48);
  const standBase = new THREE.Mesh(standBaseGeo, mat.travertine);
  standBase.position.set(0, 0.035, 0);
  root.add(standBase);
  registerPart(parts, geos, standBase, 'Travertine Acoustic Stand Base', 0, -0.25, 0);

  const standStemGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.38, 24);
  const standStem = new THREE.Mesh(standStemGeo, mat.brushedMetal);
  standStem.position.set(0, 0.74, -0.18);
  root.add(standStem);
  registerPart(parts, geos, standStem, 'Anodized Display Column', 0, -0.1, -0.3);

  // Spring-steel headband arch
  const bandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.72, 1.1, 0),
    new THREE.Vector3(-0.62, 1.65, 0),
    new THREE.Vector3(0, 1.92, 0),
    new THREE.Vector3(0.62, 1.65, 0),
    new THREE.Vector3(0.72, 1.1, 0),
  ]);
  const bandGeo = new THREE.TubeGeometry(bandCurve, 48, 0.052, 16, false);
  const headband = new THREE.Mesh(bandGeo, mat.brushedMetal);
  root.add(headband);
  registerPart(parts, geos, headband, 'Spring-Steel Headband Frame', 0, 0.55, 0);

  // Crown leatherette cushion
  const crownCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 1.73, 0),
    new THREE.Vector3(0, 1.88, 0),
    new THREE.Vector3(0.46, 1.73, 0),
  ]);
  const crownGeo = new THREE.TubeGeometry(crownCurve, 28, 0.075, 16, false);
  const crownPad = new THREE.Mesh(crownGeo, mat.softCushion);
  root.add(crownPad);
  registerPart(parts, geos, crownPad, 'Memory Foam Crown Pad', 0, 0.75, 0);

  // Left & Right CNC Earcup Assemblies
  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.37, 0.06),
    new THREE.Vector2(0.36, 0.16),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.0, 0.22),
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, 40);
  const cushionGeo = new THREE.TorusGeometry(0.29, 0.09, 20, 40);
  const bezelRingGeo = new THREE.TorusGeometry(0.27, 0.015, 12, 40);

  [-1, 1].forEach((side) => {
    const labelSide = side < 0 ? 'Left' : 'Right';

    const yokeGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.34, 16);
    const yoke = new THREE.Mesh(yokeGeo, mat.polishedBrass);
    yoke.position.set(side * 0.72, 0.95, 0);
    yoke.rotation.z = side * 0.12;
    root.add(yoke);
    registerPart(parts, geos, yoke, `${labelSide} Brass Gimbal Yoke`, side * 0.35, 0.15, 0);

    const cup = new THREE.Mesh(cupGeo, mat.primaryBody);
    cup.position.set(side * 0.68, 0.78, 0);
    cup.rotation.z = side * -Math.PI / 2;
    root.add(cup);
    registerPart(parts, geos, cup, `${labelSide} CNC Acoustic Housing`, side * 0.65, 0, 0);

    const ring = new THREE.Mesh(bezelRingGeo, mat.polishedBrass);
    ring.position.set(side * 0.89, 0.78, 0);
    ring.rotation.y = Math.PI / 2;
    root.add(ring);
    registerPart(parts, geos, ring, `${labelSide} Machined Trim Ring`, side * 0.92, 0, 0);

    const earPad = new THREE.Mesh(cushionGeo, mat.softCushion);
    earPad.position.set(side * 0.56, 0.78, 0);
    earPad.rotation.y = Math.PI / 2;
    root.add(earPad);
    registerPart(parts, geos, earPad, `${labelSide} Lambskin Ear Cushion`, side * 0.3, 0, 0);
  });

  // Tactile volume dial on right cup
  const dialGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 24);
  const dial = new THREE.Mesh(dialGeo, mat.polishedBrass);
  dial.position.set(0.84, 0.6, 0.16);
  dial.rotation.z = Math.PI / 2;
  root.add(dial);
  registerPart(parts, geos, dial, 'Rotary Gain & ANC Dial', 0.95, -0.1, 0.25);

  return root;
}

// 2. Kettler Precision Pour-Over Kettle (8 parts)
function buildKettle(mat: MaterialPalette, parts: ExplodablePart[], geos: THREE.BufferGeometry[]): THREE.Group {
  const root = new THREE.Group();

  // PID Heated Base Dock (grounded at y = 0)
  const dockGeo = new THREE.CylinderGeometry(0.72, 0.76, 0.14, 48);
  const dock = new THREE.Mesh(dockGeo, mat.darkChassis);
  dock.position.set(0, 0.07, 0);
  root.add(dock);
  registerPart(parts, geos, dock, 'PID Temperature Control Dock', 0, -0.25, 0);

  // OLED Display Bezel on Front of Dock
  const oledGeo = new THREE.PlaneGeometry(0.38, 0.11);
  const oled = new THREE.Mesh(oledGeo, mat.oledPanel);
  oled.position.set(0, 0.145, 0.51);
  oled.rotation.x = -Math.PI / 2.2;
  root.add(oled);
  registerPart(parts, geos, oled, 'OLED 205°F Readout Display', 0, -0.15, 0.35);

  // Spun Steel Conical Vessel (LatheGeometry)
  const bodyPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.55, 0.0),
    new THREE.Vector2(0.57, 0.08),
    new THREE.Vector2(0.45, 0.85),
    new THREE.Vector2(0.42, 1.05),
    new THREE.Vector2(0.39, 1.05),
    new THREE.Vector2(0.41, 0.85),
    new THREE.Vector2(0.0, 0.08),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPoints, 48);
  const body = new THREE.Mesh(bodyGeo, mat.primaryBody);
  body.position.set(0, 0.15, 0);
  root.add(body);
  registerPart(parts, geos, body, '304 Stainless Spun Vessel', 0, 0.25, 0);

  // Gooseneck Pour Spout (TubeGeometry)
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 0.34, 0),
    new THREE.Vector3(-0.78, 0.45, 0),
    new THREE.Vector3(-0.92, 0.92, 0),
    new THREE.Vector3(-1.05, 1.24, 0),
    new THREE.Vector3(-1.14, 1.26, 0),
  ]);
  const spoutGeo = new THREE.TubeGeometry(spoutCurve, 40, 0.048, 16, false);
  const spout = new THREE.Mesh(spoutGeo, mat.primaryBody);
  root.add(spout);
  registerPart(parts, geos, spout, 'Precision Flow-Restricted Spout', -0.55, 0.25, 0);

  // Brass Handle Collar + Turned Solid Walnut Handle
  const collarGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 24);
  const collar = new THREE.Mesh(collarGeo, mat.polishedBrass);
  collar.rotation.z = Math.PI / 2;
  collar.position.set(0.51, 0.98, 0);
  root.add(collar);
  registerPart(parts, geos, collar, 'Machined Brass Handle Ferrule', 0.4, 0.25, 0);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.55, 0.98, 0),
    new THREE.Vector3(0.88, 0.96, 0),
    new THREE.Vector3(0.84, 0.62, 0),
    new THREE.Vector3(0.76, 0.35, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 28, 0.058, 16, false);
  const handle = new THREE.Mesh(handleGeo, mat.walnutWood);
  root.add(handle);
  registerPart(parts, geos, handle, 'Counterbalanced Walnut Handle', 0.72, 0.25, 0);

  // Lid + Walnut Knob
  const lidGeo = new THREE.CylinderGeometry(0.41, 0.42, 0.05, 40);
  const lid = new THREE.Mesh(lidGeo, mat.brushedMetal);
  lid.position.set(0, 1.22, 0);
  root.add(lid);
  registerPart(parts, geos, lid, 'Vented Stainless Lid', 0, 0.7, 0);

  const knobGeo = new THREE.CylinderGeometry(0.11, 0.07, 0.11, 32);
  const knob = new THREE.Mesh(knobGeo, mat.walnutWood);
  knob.position.set(0, 1.3, 0);
  root.add(knob);
  registerPart(parts, geos, knob, 'Turned Walnut Lid Finial', 0, 0.98, 0);

  return root;
}

// 3. Helios Anodized Architectural Desk Lamp (7 parts)
function buildDeskLamp(mat: MaterialPalette, parts: ExplodablePart[], geos: THREE.BufferGeometry[]): THREE.Group {
  const root = new THREE.Group();

  // Weighted Base (grounded y = 0)
  const baseGeo = new THREE.CylinderGeometry(0.52, 0.56, 0.09, 48);
  const base = new THREE.Mesh(baseGeo, mat.brushedMetal);
  base.position.set(-0.25, 0.045, 0);
  root.add(base);
  registerPart(parts, geos, base, 'Weighted Steel Plinth Base', 0, -0.25, 0);

  // Touch Dimmer Puck
  const dimmerGeo = new THREE.CylinderGeometry(0.08, 0.085, 0.03, 24);
  const dimmer = new THREE.Mesh(dimmerGeo, mat.polishedBrass);
  dimmer.position.set(0.05, 0.1, 0.18);
  root.add(dimmer);
  registerPart(parts, geos, dimmer, 'Capacitive Brass Dimmer', 0.2, -0.1, 0.35);

  // Vertical Column
  const colGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.48, 28);
  const col = new THREE.Mesh(colGeo, mat.brushedMetal);
  col.position.set(-0.42, 0.82, 0);
  root.add(col);
  registerPart(parts, geos, col, 'Anodized Vertical Mast', -0.25, 0.15, 0);

  // Friction Hinge Knuckle
  const knuckleGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.16, 28);
  const knuckle = new THREE.Mesh(knuckleGeo, mat.polishedBrass);
  knuckle.rotation.x = Math.PI / 2;
  knuckle.position.set(-0.42, 1.56, 0);
  root.add(knuckle);
  registerPart(parts, geos, knuckle, 'Precision Friction Hinge', -0.35, 0.45, 0);

  // Extruded Cantilever Arm
  const armShape = new THREE.Shape();
  armShape.moveTo(-0.55, -0.035);
  armShape.lineTo(1.15, -0.028);
  armShape.lineTo(1.15, 0.028);
  armShape.lineTo(-0.55, 0.035);
  armShape.closePath();
  const armGeo = new THREE.ExtrudeGeometry(armShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  armGeo.center();
  const arm = new THREE.Mesh(armGeo, mat.brushedMetal);
  arm.position.set(0.28, 1.56, 0);
  root.add(arm);
  registerPart(parts, geos, arm, 'Cantilevered Aluminum Light Bar', 0.25, 0.65, 0);

  // Recessed CRI 97+ LED Diffuser Lens
  const ledGeo = new THREE.BoxGeometry(1.42, 0.025, 0.075);
  const led = new THREE.Mesh(ledGeo, mat.ledEmissive);
  led.position.set(0.38, 1.515, 0);
  root.add(led);
  registerPart(parts, geos, led, 'CRI 97+ Warm LED Diffuser', 0.25, 0.38, 0);

  // End Cap Accent
  const capGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 24);
  const cap = new THREE.Mesh(capGeo, mat.polishedBrass);
  cap.rotation.z = Math.PI / 2;
  cap.position.set(-0.62, 1.56, 0);
  root.add(cap);
  registerPart(parts, geos, cap, 'Counterweight End Cap', -0.75, 0.65, 0);

  return root;
}

// 4. Full-Grain Saddle Leather Weekender (8 parts)
function buildWeekender(mat: MaterialPalette, parts: ExplodablePart[], geos: THREE.BufferGeometry[]): THREE.Group {
  const root = new THREE.Group();

  // Beveled Duffel Hull (ExtrudeGeometry)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.48, 0);
  hullShape.lineTo(0.48, 0);
  hullShape.quadraticCurveTo(0.56, 0.45, 0.34, 0.88);
  hullShape.lineTo(-0.34, 0.88);
  hullShape.quadraticCurveTo(-0.56, 0.45, -0.48, 0);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.52,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 4,
  });
  hullGeo.translate(0, 0, -0.76);
  hullGeo.rotateY(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, mat.saddleLeather);
  hull.position.set(0, 0.08, 0);
  root.add(hull);
  registerPart(parts, geos, hull, 'Full-Grain Vegetable-Tanned Body', 0, 0, 0);

  // Brass Zipper Track
  const zipGeo = new THREE.BoxGeometry(1.42, 0.04, 0.07);
  const zip = new THREE.Mesh(zipGeo, mat.polishedBrass);
  zip.position.set(0, 1.03, 0);
  root.add(zip);
  registerPart(parts, geos, zip, 'Solid Brass YKK Excella Zipper', 0, 0.45, 0);

  // Twin Harness Straps + Brass Buckles + Rolled Handles
  [-0.44, 0.44].forEach((xPos, idx) => {
    const strapGeo = new THREE.BoxGeometry(0.11, 0.94, 1.04);
    const strap = new THREE.Mesh(strapGeo, mat.walnutWood);
    strap.position.set(xPos, 0.51, 0);
    root.add(strap);
    registerPart(parts, geos, strap, `Saddle-Stitched Harness Strap ${idx + 1}`, xPos * 0.8, 0, 0.25);
  });

  [-0.22, 0.22].forEach((zPos, idx) => {
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.44, 0.96, zPos),
      new THREE.Vector3(-0.24, 1.38, zPos * 0.7),
      new THREE.Vector3(0.24, 1.38, zPos * 0.7),
      new THREE.Vector3(0.44, 0.96, zPos),
    ]);
    const hGeo = new THREE.TubeGeometry(handleCurve, 28, 0.04, 14, false);
    const handle = new THREE.Mesh(hGeo, mat.saddleLeather);
    root.add(handle);
    registerPart(parts, geos, handle, `Rolled Leather Handle ${idx + 1}`, 0, 0.65, zPos * 1.4);
  });

  // Brass Side D-Rings
  [-0.86, 0.86].forEach((xPos, idx) => {
    const ringGeo = new THREE.TorusGeometry(0.07, 0.018, 12, 24);
    const ring = new THREE.Mesh(ringGeo, mat.polishedBrass);
    ring.position.set(xPos, 0.62, 0);
    ring.rotation.y = Math.PI / 2;
    root.add(ring);
    registerPart(parts, geos, ring, `Sand-Cast Brass D-Ring ${idx + 1}`, xPos * 0.6, 0.1, 0);
  });

  return root;
}

// 5. Heavyweight Merino Tailored Overshirt on Studio Tailor Form (7 parts)
function buildMerinoOvershirt(mat: MaterialPalette, parts: ExplodablePart[], geos: THREE.BufferGeometry[]): THREE.Group {
  const root = new THREE.Group();

  // Tailor Stand Base & Brass Pole (grounded y = 0)
  const standGeo = new THREE.CylinderGeometry(0.42, 0.45, 0.06, 40);
  const stand = new THREE.Mesh(standGeo, mat.travertine);
  stand.position.set(0, 0.03, 0);
  root.add(stand);
  registerPart(parts, geos, stand, 'Travertine Atelier Base', 0, -0.25, 0);

  const poleGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.72, 20);
  const pole = new THREE.Mesh(poleGeo, mat.polishedBrass);
  pole.position.set(0, 0.42, 0);
  root.add(pole);
  registerPart(parts, geos, pole, 'Brushed Brass Support Post', 0, -0.1, 0);

  // Merino Torso Silhouette (ExtrudeGeometry)
  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(-0.46, 0);
  torsoShape.lineTo(0.46, 0);
  torsoShape.lineTo(0.56, 0.92);
  torsoShape.lineTo(0.2, 1.08);
  torsoShape.lineTo(-0.2, 1.08);
  torsoShape.lineTo(-0.56, 0.92);
  torsoShape.closePath();
  const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
  });
  torsoGeo.translate(0, 0, -0.14);
  const torso = new THREE.Mesh(torsoGeo, mat.merinoFabric);
  torso.position.set(0, 0.74, 0);
  root.add(torso);
  registerPart(parts, geos, torso, '380gsm Australian Merino Body', 0, 0.1, 0);

  // Spread Collar
  const collarGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.14, 28, 1, true);
  const collar = new THREE.Mesh(collarGeo, mat.merinoFabric);
  collar.position.set(0, 1.88, 0);
  root.add(collar);
  registerPart(parts, geos, collar, 'Structured Two-Piece Collar', 0, 0.65, 0);

  // Center Placket + 5 Horn Buttons
  const placketGeo = new THREE.BoxGeometry(0.1, 0.96, 0.03);
  const placket = new THREE.Mesh(placketGeo, mat.merinoFabric);
  placket.position.set(0, 1.28, 0.2);
  root.add(placket);
  registerPart(parts, geos, placket, 'Reinforced Center Placket', 0, 0.1, 0.4);

  const btnGroup = new THREE.Group();
  const btnGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.015, 20);
  for (let i = 0; i < 5; i++) {
    const btn = new THREE.Mesh(btnGeo, mat.walnutWood);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 0.94 + i * 0.19, 0.22);
    btnGroup.add(btn);
  }
  root.add(btnGroup);
  registerPart(parts, geos, btnGroup, 'Natural Horn Button Set (×5)', 0, 0.1, 0.72);

  // Twin Chest Pockets
  [-0.26, 0.26].forEach((xPos, idx) => {
    const pktGeo = new THREE.BoxGeometry(0.2, 0.24, 0.03);
    const pkt = new THREE.Mesh(pktGeo, mat.merinoFabric);
    pkt.position.set(xPos, 1.44, 0.2);
    root.add(pkt);
    registerPart(parts, geos, pkt, `Utility Chest Pocket ${idx + 1}`, xPos * 0.9, 0.15, 0.52);
  });

  return root;
}

// 6. Focus Desk Bundle (Travertine Desk Pad + Scaled Lamp + Headphones)
function buildDeskBundle(mat: MaterialPalette, parts: ExplodablePart[], geos: THREE.BufferGeometry[]): THREE.Group {
  const root = new THREE.Group();

  const padGeo = new THREE.BoxGeometry(2.1, 0.06, 1.15);
  const pad = new THREE.Mesh(padGeo, mat.travertine);
  pad.position.set(0, 0.03, 0);
  root.add(pad);
  registerPart(parts, geos, pad, 'Travertine Studio Desk Plinth', 0, -0.25, 0);

  const lampGroup = buildDeskLamp(mat, [], geos);
  lampGroup.scale.setScalar(0.76);
  lampGroup.position.set(-0.48, 0.06, -0.14);
  root.add(lampGroup);
  registerPart(parts, geos, lampGroup, 'Helios Desk Lamp Module', -0.45, 0.3, -0.25);

  const hpGroup = buildHeadphones(mat, [], geos);
  hpGroup.scale.setScalar(0.68);
  hpGroup.position.set(0.55, 0.06, 0.12);
  hpGroup.rotation.y = -0.35;
  root.add(hpGroup);
  registerPart(parts, geos, hpGroup, 'Aether S1 Headphones Module', 0.45, 0.3, 0.25);

  return root;
}

export function buildProductModel(productId: string, mat: MaterialPalette): BuiltProductModel {
  const parts: ExplodablePart[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  let group: THREE.Group;
  switch (productId) {
    case 'prod_kettle_k2':
      group = buildKettle(mat, parts, geometries);
      break;
    case 'prod_lamp_l7':
      group = buildDeskLamp(mat, parts, geometries);
      break;
    case 'prod_weekender_w9':
      group = buildWeekender(mat, parts, geometries);
      break;
    case 'prod_overshirt_m4':
      group = buildMerinoOvershirt(mat, parts, geometries);
      break;
    case 'prod_bundle_desk':
      group = buildDeskBundle(mat, parts, geometries);
      break;
    case 'prod_headphones_s1':
    default:
      group = buildHeadphones(mat, parts, geometries);
      break;
  }

  return {
    group,
    parts,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
