import * as THREE from 'three';
import type { VehicleKind } from './types';

export interface VehicleHandling {
  name: string;
  mass: number;
  maxSpeed: number; // m/s
  reverseSpeed: number;
  accel: number;
  brakeForce: number;
  steerRate: number;
  gripLateral: number; // higher = tighter grip
  handbrakeGrip: number; // lower = crisp drift powerslide!
  maxHp: number;
  halfW: number;
  halfL: number;
  height: number;
  seatY: number;
  isBike?: boolean;
  isBmx?: boolean;
  isHeli?: boolean;
  isPlane?: boolean;
  offRoadBonus?: number; // extra grip retention on dirt/grass/sand
}

export const VEHICLE_HANDLING: Record<VehicleKind, VehicleHandling> = {
  taxi: {
    name: 'Accra Taxi',
    mass: 1320,
    maxSpeed: 28,
    reverseSpeed: 10,
    accel: 16.5,
    brakeForce: 26,
    steerRate: 2.35,
    gripLateral: 7.4,
    handbrakeGrip: 1.8,
    maxHp: 120,
    halfW: 1.0,
    halfL: 2.25,
    height: 1.5,
    seatY: 1.05,
  },
  trotro: {
    name: 'Trotro Minibus',
    mass: 2450,
    maxSpeed: 22,
    reverseSpeed: 8,
    accel: 11.5,
    brakeForce: 20,
    steerRate: 1.75,
    gripLateral: 6.2,
    handbrakeGrip: 2.1,
    maxHp: 210,
    halfW: 1.12,
    halfL: 2.75,
    height: 2.15,
    seatY: 1.35,
  },
  suv: {
    name: 'Black Crown SUV',
    mass: 2250,
    maxSpeed: 26,
    reverseSpeed: 10,
    accel: 15.5,
    brakeForce: 24,
    steerRate: 2.0,
    gripLateral: 7.8,
    handbrakeGrip: 2.2,
    maxHp: 240,
    halfW: 1.12,
    halfL: 2.48,
    height: 1.95,
    seatY: 1.25,
    offRoadBonus: 0.45,
  },
  coupe: {
    name: 'Street Coupe',
    mass: 1180,
    maxSpeed: 36,
    reverseSpeed: 12,
    accel: 22,
    brakeForce: 30,
    steerRate: 2.65,
    gripLateral: 8.6,
    handbrakeGrip: 1.45,
    maxHp: 110,
    halfW: 1.0,
    halfL: 2.22,
    height: 1.32,
    seatY: 0.9,
  },
  bike: {
    name: 'Okada Motorbike',
    mass: 210,
    maxSpeed: 33,
    reverseSpeed: 6,
    accel: 24,
    brakeForce: 28,
    steerRate: 3.1,
    gripLateral: 9.2,
    handbrakeGrip: 2.0,
    maxHp: 75,
    halfW: 0.5,
    halfL: 1.15,
    height: 1.15,
    seatY: 0.92,
    isBike: true,
  },
  bmx: {
    name: 'BMX Street Bike',
    mass: 85,
    maxSpeed: 18.5,
    reverseSpeed: 3.5,
    accel: 12.5,
    brakeForce: 24,
    steerRate: 3.6,
    gripLateral: 10.5,
    handbrakeGrip: 2.6,
    maxHp: 60,
    halfW: 0.42,
    halfL: 0.92,
    height: 1.0,
    seatY: 0.85,
    isBike: true,
    isBmx: true,
  },
  police: {
    name: 'Black Crown Interceptor',
    mass: 1620,
    maxSpeed: 34,
    reverseSpeed: 12,
    accel: 21,
    brakeForce: 30,
    steerRate: 2.55,
    gripLateral: 8.8,
    handbrakeGrip: 1.75,
    maxHp: 175,
    halfW: 1.04,
    halfL: 2.38,
    height: 1.55,
    seatY: 1.05,
  },
  delivery: {
    name: 'Accra Cargo Truck',
    mass: 2650,
    maxSpeed: 21,
    reverseSpeed: 8,
    accel: 10.5,
    brakeForce: 19,
    steerRate: 1.65,
    gripLateral: 6.0,
    handbrakeGrip: 2.2,
    maxHp: 240,
    halfW: 1.15,
    halfL: 2.85,
    height: 2.35,
    seatY: 1.35,
  },
  heli: {
    name: 'Patrol Chopper',
    mass: 1950,
    maxSpeed: 38,
    reverseSpeed: 14,
    accel: 18,
    brakeForce: 14,
    steerRate: 1.9,
    gripLateral: 2.8,
    handbrakeGrip: 2.0,
    maxHp: 220,
    halfW: 2.1,
    halfL: 4.1,
    height: 2.8,
    seatY: 1.45,
    isHeli: true,
  },
  plane: {
    name: 'Coastal Light Plane',
    mass: 1120,
    maxSpeed: 54,
    reverseSpeed: 6,
    accel: 22,
    brakeForce: 18,
    steerRate: 1.65,
    gripLateral: 4.2,
    handbrakeGrip: 2.0,
    maxHp: 165,
    halfW: 4.2,
    halfL: 3.4,
    height: 2.2,
    seatY: 1.15,
    isPlane: true,
  },
};

export interface VehicleEntity {
  id: number;
  kind: VehicleKind;
  handling: VehicleHandling;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  doorPivots: THREE.Group[];
  doorOpen: boolean;
  brakeLightMat: THREE.MeshBasicMaterial;
  headLightMat: THREE.MeshBasicMaterial;
  headLightBeam: THREE.SpotLight | null;
  sirenRedMat?: THREE.MeshBasicMaterial;
  sirenBlueMat?: THREE.MeshBasicMaterial;
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  propeller?: THREE.Object3D;
  gearGroup?: THREE.Object3D;
  gearDown: boolean;
  isGlbHeli?: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  steerAngle: number;
  suspPitch: number;
  suspRoll: number;
  wheeliePitch: number;
  bunnyHopVy: number;
  nitro: number; // 0..100
  sinking: boolean;
  hp: number;
  tuningLevel: number;
  destroyed: boolean;
  poppedTires: number; // 0..4 localized ballistic tire punctures
  engineFire: boolean; // triggered by front engine block critical damage
  sirenOn: boolean;
  isTraffic: boolean;
  isPoliceChaser: boolean;
  trafficLoopIdx: number;
  trafficWpIdx: number;
  smokeTimer: number;
  bodyMat: THREE.MeshStandardMaterial;
}

function makeWheel(radius: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(
    tireGeo,
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9, metalness: 0.05 })
  );
  tire.castShadow = true;
  g.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(
    rimGeo,
    new THREE.MeshStandardMaterial({ color: 0xbac0c8, roughness: 0.35, metalness: 0.78 })
  );
  g.add(rim);
  return g;
}

import type { WorldAssets, WorldAssetKey } from './worldAssets';

export function createVehicleEntity(
  id: number,
  kind: VehicleKind,
  x: number,
  y: number,
  z: number,
  yaw: number,
  contactShadowTex: THREE.Texture,
  worldAssets?: WorldAssets
): VehicleEntity {
  const handling = VEHICLE_HANDLING[kind];
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = yaw;

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Soft ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(handling.halfW * 2.55, handling.halfL * 2.45),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: kind === 'heli' ? 0.5 : 0.6,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x16222c,
    roughness: 0.14,
    metalness: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.68, metalness: 0.25 });
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8 });
  const brakeLightMat = new THREE.MeshBasicMaterial({ color: 0x551212 });

  const bodyColor =
    kind === 'taxi'
      ? 0xf5b301 // iconic Accra yellow taxi
      : kind === 'trotro'
        ? 0xeae7df
        : kind === 'suv'
          ? 0x191d22
          : kind === 'coupe'
            ? 0xb92222
            : kind === 'bike'
              ? 0xf59e0b
              : kind === 'police'
                ? 0x15181d
                : kind === 'delivery'
                  ? 0xe5e7eb
                  : 0x222933;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: kind === 'coupe' ? 0.28 : 0.42,
    metalness: kind === 'suv' || kind === 'police' ? 0.55 : 0.32,
  });

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  let sirenRedMat: THREE.MeshBasicMaterial | undefined;
  let sirenBlueMat: THREE.MeshBasicMaterial | undefined;
  let mainRotor: THREE.Object3D | undefined;
  let tailRotor: THREE.Object3D | undefined;
  let propeller: THREE.Object3D | undefined;
  let gearGroup: THREE.Object3D | undefined;
  let isGlbHeli = false;
  let headLightBeam: THREE.SpotLight | null = null;

  // Prefer real bundled CC0 Kenney Car Kit / MIT Sketchbook helicopter GLB models!
  const glbKey = kind === 'bike' || kind === 'bmx' || kind === 'plane' ? null : (kind as WorldAssetKey);
  const glbModel =
    glbKey && worldAssets
      ? worldAssets.cloneFitted(glbKey, {
          depth: kind === 'heli' ? 8.2 : handling.halfL * 2.02,
          cloneMaterials: true,
        })
      : null;

  // GLB clone geometries are owned by WorldAssets and shared across vehicle
  // instances. Mark the clone meshes so per-vehicle cleanup leaves those
  // source geometries alive while still releasing procedural vehicle geometry.
  glbModel?.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) mesh.userData.sharedWorldGeometry = true;
  });

  if (glbModel) {
    bodyPivot.add(glbModel);
    if (kind === 'heli') {
      isGlbHeli = true;
      glbModel.traverse((obj) => {
        if (obj.name === 'Empty.001') mainRotor = obj;
        if (obj.name === 'Empty') tailRotor = obj;
      });
    } else {
      glbModel.traverse((obj) => {
        if (/wheel-(front|back)-(left|right)/i.test(obj.name)) {
          wheels.push(obj);
        }
      });
      // Add glowing headlights, brake lights & police flashing roof bar aligned to real GLB bounds
      const b = new THREE.Box3().setFromObject(glbModel);
      const sz = b.getSize(new THREE.Vector3());
      const c = b.getCenter(new THREE.Vector3());
      for (const sx of [-sz.x * 0.34, sz.x * 0.34]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headLightMat);
        hl.position.set(c.x + sx, Math.max(0.5, sz.y * 0.4), b.max.z + 0.01);
        bodyPivot.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), brakeLightMat);
        tl.position.set(c.x + sx, Math.max(0.5, sz.y * 0.42), b.min.z - 0.01);
        bodyPivot.add(tl);
      }
      if (kind === 'police') {
        sirenRedMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
        sirenBlueMat = new THREE.MeshBasicMaterial({ color: 0x2277ff });
        const rLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), sirenRedMat);
        rLight.position.set(c.x - 0.28, b.max.y + 0.05, c.z);
        bodyPivot.add(rLight);
        const bLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), sirenBlueMat);
        bLight.position.set(c.x + 0.28, b.max.y + 0.05, c.z);
        bodyPivot.add(bLight);
      }
    }
  } else if (kind === 'heli') {
    // Sleek patrol helicopter fuselage fallback
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 3.6), bodyMat);
    hull.position.set(0, 1.35, 0.2);
    hull.castShadow = true;
    bodyPivot.add(hull);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.92, 1.45), glassMat);
    canopy.position.set(0, 1.42, 1.9);
    canopy.rotation.x = 0.26;
    bodyPivot.add(canopy);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 3.8), bodyMat);
    boom.position.set(0, 1.45, -3.1);
    boom.castShadow = true;
    bodyPivot.add(boom);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.8), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));
    fin.position.set(0, 1.9, -4.8);
    bodyPivot.add(fin);

    // Landing skids
    for (const sx of [-0.95, 0.95]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), darkMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.12, 0.3);
      bodyPivot.add(skid);
      for (const sz of [-0.8, 1.2]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 6), darkMat);
        strut.position.set(sx * 0.82, 0.48, sz);
        strut.rotation.z = sx > 0 ? 0.35 : -0.35;
        bodyPivot.add(strut);
      }
    }

    // Main rotor
    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.38, 0.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.42, 6), darkMat);
    mast.position.y = -0.2;
    mainRotor.add(mast);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 4.4), darkMat);
      blade.rotation.y = (i * Math.PI) / 2;
      blade.position.set(Math.sin((i * Math.PI) / 2) * 2.1, 0, Math.cos((i * Math.PI) / 2) * 2.1);
      mainRotor.add(blade);
    }
    bodyPivot.add(mainRotor);

    // Tail rotor
    tailRotor = new THREE.Group();
    tailRotor.position.set(0.18, 1.9, -4.9);
    const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.25, 0.14), darkMat);
    tailRotor.add(tBlade);
    bodyPivot.add(tailRotor);

    // Crimson Black Crown stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.2, 3.64), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    stripe.position.set(0, 1.05, 0.2);
    bodyPivot.add(stripe);
  } else if (kind === 'plane') {
    // Sleek fixed-wing coastal light airplane with spinning propeller & retractable gear!
    const fuselageMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36, metalness: 0.25 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 5.2), fuselageMat);
    hull.position.set(0, 1.38, 0);
    hull.castShadow = true;
    bodyPivot.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.2, 5.25), stripeMat);
    stripe.position.set(0, 1.32, 0);
    bodyPivot.add(stripe);
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.72, 1.85), glassMat);
    cockpit.position.set(0, 2.02, 0.35);
    bodyPivot.add(cockpit);
    // High wings
    const wing = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.16, 1.55), fuselageMat);
    wing.position.set(0, 2.25, 0.35);
    wing.castShadow = true;
    bodyPivot.add(wing);
    const tailH = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.9), fuselageMat);
    tailH.position.set(0, 1.65, -2.5);
    bodyPivot.add(tailH);
    const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 1.1), stripeMat);
    tailV.position.set(0, 2.15, -2.45);
    bodyPivot.add(tailV);
    // Nose propeller
    propeller = new THREE.Group();
    propeller.position.set(0, 1.38, 2.72);
    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 8), stripeMat);
    hub.rotation.x = Math.PI / 2;
    propeller.add(hub);
    const pBlade = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 0.05), darkMat);
    propeller.add(pBlade);
    bodyPivot.add(propeller);
    // Retractable landing gear
    gearGroup = new THREE.Group();
    for (const [gx, gz] of [[-1.1, 0.1], [1.1, 0.1], [0, 2.1]] as Array<[number, number]>) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), darkMat);
      strut.position.set(gx, 0.65, gz);
      gearGroup.add(strut);
      const gw = makeWheel(0.26, 0.16);
      gw.position.set(gx, 0.26, gz);
      gearGroup.add(gw);
      wheels.push(gw);
    }
    bodyPivot.add(gearGroup);
  } else if (kind === 'bike' || kind === 'bmx') {
    const isBmx = kind === 'bmx';
    const frameMat = isBmx ? new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35, metalness: 0.55 }) : bodyMat;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(isBmx ? 0.14 : 0.36, isBmx ? 0.38 : 0.56, isBmx ? 1.2 : 1.45),
      frameMat
    );
    frame.position.set(0, isBmx ? 0.58 : 0.68, 0);
    frame.castShadow = true;
    bodyPivot.add(frame);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(isBmx ? 0.2 : 0.34, 0.14, isBmx ? 0.34 : 0.78), darkMat);
    seat.position.set(0, isBmx ? 0.86 : 0.96, isBmx ? -0.18 : -0.2);
    bodyPivot.add(seat);

    const steerPivot = new THREE.Group();
    steerPivot.position.set(0, isBmx ? 0.68 : 0.76, isBmx ? 0.52 : 0.68);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(isBmx ? 0.66 : 0.76, 0.06, 0.06), darkMat);
    bar.position.set(0, isBmx ? 0.38 : 0.34, -0.05);
    steerPivot.add(bar);
    const fw = makeWheel(isBmx ? 0.3 : 0.34, isBmx ? 0.08 : 0.14);
    fw.position.set(0, isBmx ? -0.38 : -0.42, 0.14);
    steerPivot.add(fw);
    wheels.push(fw);
    frontSteerPivots.push(steerPivot);
    bodyPivot.add(steerPivot);

    const rw = makeWheel(isBmx ? 0.3 : 0.34, isBmx ? 0.09 : 0.16);
    rw.position.set(0, isBmx ? 0.3 : 0.34, isBmx ? -0.62 : -0.82);
    bodyPivot.add(rw);
    wheels.push(rw);

    if (!isBmx) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), headLightMat);
      hl.position.set(0, 0.96, 0.76);
      bodyPivot.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.06), brakeLightMat);
      tl.position.set(0, 0.88, -0.78);
      bodyPivot.add(tl);
    }
  } else {
    // 4-wheel car / trotro / SUV / police cruiser
    const bw = handling.halfW * 2;
    const bl = handling.halfL * 2;
    const lowerH = kind === 'trotro' ? 0.92 : kind === 'suv' ? 0.74 : 0.6;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(bw, lowerH, bl), bodyMat);
    chassis.position.y = 0.38 + lowerH * 0.5;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyPivot.add(chassis);

    // Iconic Accra yellow/orange taxi hood & doors stripe!
    if (kind === 'taxi') {
      const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe66a12, roughness: 0.4 });
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.03, 0.34, bl * 0.62), orangeMat);
      stripe.position.set(0, 0.64, 0);
      bodyPivot.add(stripe);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.22), headLightMat);
      sign.position.set(0, 1.54, 0.05);
      bodyPivot.add(sign);
    }

    // Trotro blue/red commercial stripe + rooftop luggage rack
    if (kind === 'trotro') {
      const blueBand = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.03, 0.22, bl + 0.02),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8 })
      );
      blueBand.position.y = 0.76;
      bodyPivot.add(blueBand);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.86, 0.12, bl * 0.7), darkMat);
      rack.position.y = 2.22;
      bodyPivot.add(rack);
    }

    // Police white doors + flashing red/blue roof lightbar
    if (kind === 'police') {
      const whiteDoor = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.03, lowerH * 0.92, bl * 0.46),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4 })
      );
      whiteDoor.position.set(0, 0.38 + lowerH * 0.5, 0);
      bodyPivot.add(whiteDoor);
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.28), darkMat);
      barBase.position.set(0, 1.62, -0.05);
      bodyPivot.add(barBase);
      sirenRedMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      sirenBlueMat = new THREE.MeshBasicMaterial({ color: 0x2277ff });
      const rLight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.24), sirenRedMat);
      rLight.position.set(-0.3, 1.68, -0.05);
      bodyPivot.add(rLight);
      const bLight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.24), sirenBlueMat);
      bLight.position.set(0.3, 1.68, -0.05);
      bodyPivot.add(bLight);
    }

    // Cabin / Greenhouse
    const cabH = kind === 'trotro' ? 0.88 : kind === 'suv' ? 0.68 : 0.54;
    const cabL = kind === 'trotro' ? bl * 0.92 : kind === 'suv' ? bl * 0.66 : bl * 0.5;
    const cabZ = kind === 'trotro' ? -0.04 : kind === 'suv' ? -0.22 : -0.18;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.88, cabH, cabL), bodyMat);
    cabin.position.set(0, 0.38 + lowerH + cabH * 0.46, cabZ);
    cabin.castShadow = true;
    bodyPivot.add(cabin);

    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.91, cabH * 0.72, cabL * 0.94), glassMat);
    glassBand.position.set(0, 0.38 + lowerH + cabH * 0.48, cabZ);
    bodyPivot.add(glassBand);

    // Bumpers
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.06, 0.2, 0.18), darkMat);
    bumperF.position.set(0, 0.4, handling.halfL);
    bodyPivot.add(bumperF);
    const bumperR = bumperF.clone();
    bumperR.position.z = -handling.halfL;
    bodyPivot.add(bumperR);

    // Headlights & Brake lights
    for (const sx of [-bw * 0.34, bw * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), headLightMat);
      hl.position.set(sx, 0.74, handling.halfL + 0.02);
      bodyPivot.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.08), brakeLightMat);
      tl.position.set(sx, 0.74, -handling.halfL - 0.02);
      bodyPivot.add(tl);
    }

    // 4 spinning wheels (front 2 inside steer pivots!)
    const wheelR = kind === 'suv' ? 0.42 : kind === 'trotro' ? 0.38 : 0.36;
    const wheelX = handling.halfW - 0.04;
    const wheelZ = handling.halfL * 0.64;

    for (const sx of [-wheelX, wheelX]) {
      const fPivot = new THREE.Group();
      fPivot.position.set(sx, wheelR, wheelZ);
      const fw = makeWheel(wheelR, 0.24);
      fPivot.add(fw);
      bodyPivot.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = makeWheel(wheelR, 0.26);
      rw.position.set(sx, wheelR, -wheelZ);
      bodyPivot.add(rw);
      wheels.push(rw);
    }
  }

  // Hinged, visible side doors for ground vehicles. Bikes have no doors: their boarding
  // choreography is handled as a mount rather than a teleport onto the seat.
  const doorPivots: THREE.Group[] = [];
  if (kind !== 'bike' && kind !== 'bmx' && kind !== 'heli' && kind !== 'plane') {
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(side * handling.halfW * 0.91, 0.98, -0.12);
      const lowerDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.58, Math.max(0.92, handling.halfL * 0.62)),
        bodyMat
      );
      lowerDoor.position.set(side * 0.035, -0.16, 0.56);
      lowerDoor.castShadow = true;
      lowerDoor.receiveShadow = true;
      hinge.add(lowerDoor);
      const windowPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.30, Math.max(0.78, handling.halfL * 0.54)),
        glassMat
      );
      windowPanel.position.set(side * 0.035, 0.27, 0.56);
      hinge.add(windowPanel);
      bodyPivot.add(hinge);
      doorPivots.push(hinge);
    }
  }

  return {
    id,
    kind,
    handling,
    root,
    bodyPivot,
    wheels,
    frontSteerPivots,
    doorPivots,
    doorOpen: false,
    brakeLightMat,
    headLightMat,
    headLightBeam,
    sirenRedMat,
    sirenBlueMat,
    mainRotor,
    tailRotor,
    propeller,
    gearGroup,
    gearDown: true,
    isGlbHeli,
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(),
    yaw,
    steerAngle: 0,
    suspPitch: 0,
    suspRoll: 0,
    wheeliePitch: 0,
    bunnyHopVy: 0,
    nitro: 100,
    sinking: false,
    hp: handling.maxHp,
    tuningLevel: 0,
    destroyed: false,
    poppedTires: 0,
    engineFire: false,
    sirenOn: false,
    isTraffic: false,
    isPoliceChaser: false,
    trafficLoopIdx: 0,
    trafficWpIdx: 0,
    smokeTimer: 0,
    bodyMat,
  };
}

export { RADIO_STATION_NAMES as RADIO_STATIONS } from './saRadioTracks';


/**
 * Once the player takes control of a vehicle, ambient traffic and police AI
 * must not reclaim it when the player exits. It becomes a parked personal car.
 */
export function claimVehicleForPlayer(
  vehicle: Pick<VehicleEntity, 'isTraffic' | 'isPoliceChaser' | 'sirenOn'>,
): void {
  vehicle.isTraffic = false;
  vehicle.isPoliceChaser = false;
  vehicle.sirenOn = false;
}

/**
 * Dispose per-vehicle materials and procedural geometry when a vehicle leaves
 * the world. GLB clone geometry and shared textures remain owned by WorldAssets.
 */
export function disposeVehicleMaterials(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  root.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) return;
    const mesh = object as THREE.Mesh;
    if (!mesh.userData.sharedWorldGeometry) geometries.add(mesh.geometry);
    if (Array.isArray(mesh.material)) {
      for (const material of mesh.material) materials.add(material);
    } else if (mesh.material) {
      materials.add(mesh.material);
    }
  });
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}
