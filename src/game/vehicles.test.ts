import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { claimVehicleForPlayer, disposeVehicleMaterials } from './vehicles';

test('a stolen traffic vehicle becomes a parked personal vehicle after entry', () => {
  const vehicle = { isTraffic: true, isPoliceChaser: false, sirenOn: false };
  claimVehicleForPlayer(vehicle);
  assert.deepEqual(vehicle, { isTraffic: false, isPoliceChaser: false, sirenOn: false });
});

test('commandeered police chasers stop running police AI and sirens', () => {
  const vehicle = { isTraffic: false, isPoliceChaser: true, sirenOn: true };
  claimVehicleForPlayer(vehicle);
  assert.deepEqual(vehicle, { isTraffic: false, isPoliceChaser: false, sirenOn: false });
});

test('claiming an already parked vehicle leaves it parked', () => {
  const vehicle = { isTraffic: false, isPoliceChaser: false, sirenOn: false };
  claimVehicleForPlayer(vehicle);
  assert.deepEqual(vehicle, { isTraffic: false, isPoliceChaser: false, sirenOn: false });
});


test('vehicle cleanup disposes per-instance geometry and materials but preserves shared GLB geometry', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshBasicMaterial();
  const secondary = new THREE.MeshStandardMaterial();
  let sharedDisposed = 0;
  let secondaryDisposed = 0;
  let sharedGeometryDisposals = 0;
  let localGeometryDisposals = 0;
  shared.addEventListener('dispose', () => { sharedDisposed += 1; });
  secondary.addEventListener('dispose', () => { secondaryDisposed += 1; });
  const sharedGeometry = new THREE.BoxGeometry();
  const localGeometry = new THREE.SphereGeometry();
  sharedGeometry.addEventListener('dispose', () => { sharedGeometryDisposals += 1; });
  localGeometry.addEventListener('dispose', () => { localGeometryDisposals += 1; });
  const sharedMesh = new THREE.Mesh(sharedGeometry, shared);
  sharedMesh.userData.sharedWorldGeometry = true;
  root.add(sharedMesh);
  const secondSharedMesh = new THREE.Mesh(sharedGeometry, shared);
  secondSharedMesh.userData.sharedWorldGeometry = true;
  root.add(secondSharedMesh);
  root.add(new THREE.Mesh(localGeometry, [shared, secondary]));
  root.add(new THREE.Mesh(localGeometry, secondary));

  disposeVehicleMaterials(root);

  assert.equal(sharedDisposed, 1);
  assert.equal(secondaryDisposed, 1);
  assert.equal(sharedGeometryDisposals, 0);
  assert.equal(localGeometryDisposals, 1);
});


import { disposeObject3DResources } from './worldAssets';

test('cached GLB resource disposal releases shared geometry, material and texture once', () => {
  const geometry = new THREE.BoxGeometry();
  const texture = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map: texture });
  const first = new THREE.Mesh(geometry, material);
  const second = new THREE.Mesh(geometry, material);
  const firstRoot = new THREE.Group();
  const secondRoot = new THREE.Group();
  firstRoot.add(first);
  secondRoot.add(second);
  let geometryDisposals = 0;
  let materialDisposals = 0;
  let textureDisposals = 0;
  geometry.addEventListener('dispose', () => { geometryDisposals += 1; });
  material.addEventListener('dispose', () => { materialDisposals += 1; });
  texture.addEventListener('dispose', () => { textureDisposals += 1; });

  disposeObject3DResources([firstRoot, secondRoot]);

  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
  assert.equal(textureDisposals, 1);
});


import { GlbAssetRegistry, type LoadedGlbEntry } from './glbRegistry';

test('GLB registry releases a model that finishes parsing after shutdown', async () => {
  const registry = new GlbAssetRegistry();
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshBasicMaterial();
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(geometry, material));
  const parseGate: { finish?: (entry: LoadedGlbEntry) => void } = {};
  Object.defineProperty(registry, 'parseAndStore', {
    configurable: true,
    value: () => new Promise<LoadedGlbEntry>((resolve) => { parseGate.finish = resolve; }),
  });
  const file = {
    name: 'supply-crate.glb',
    arrayBuffer: async () => new ArrayBuffer(0),
  } as File;
  let geometryDisposals = 0;
  let materialDisposals = 0;
  geometry.addEventListener('dispose', () => { geometryDisposals += 1; });
  material.addEventListener('dispose', () => { materialDisposals += 1; });

  const pendingLoad = registry.loadFromFiles('crate', [file]);
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(parseGate.finish);
  registry.dispose();
  parseGate.finish({
    scene,
    animations: [],
    size: new THREE.Vector3(1, 1, 1),
    bottomOffset: 0,
    fileName: file.name,
  });
  await pendingLoad;

  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
  assert.equal(registry.getEntry('crate'), null);
});
