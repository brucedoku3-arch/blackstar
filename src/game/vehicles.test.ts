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


test('vehicle cleanup disposes each unique material once and keeps shared geometry alive', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshBasicMaterial();
  const secondary = new THREE.MeshStandardMaterial();
  let sharedDisposed = 0;
  let secondaryDisposed = 0;
  let geometryDisposed = 0;
  shared.addEventListener('dispose', () => { sharedDisposed += 1; });
  secondary.addEventListener('dispose', () => { secondaryDisposed += 1; });
  const sharedGeometry = new THREE.BoxGeometry();
  sharedGeometry.addEventListener('dispose', () => { geometryDisposed += 1; });
  root.add(new THREE.Mesh(sharedGeometry, shared));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(), [shared, secondary]));

  disposeVehicleMaterials(root);

  assert.equal(sharedDisposed, 1);
  assert.equal(secondaryDisposed, 1);
  assert.equal(geometryDisposed, 0);
});
