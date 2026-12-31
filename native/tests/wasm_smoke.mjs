import assert from 'node:assert/strict';
import createBlackstarModule from '../../public/native/blackstar.js';

const native = await createBlackstarModule();
assert.equal(native.ccall('bs_native_api_version', 'number', [], []), 1);
assert.equal(native.ccall('bs_pedestrian_response_state', 'number',
  ['number', 'number', 'number'], [2, 1, 1.0]), 2);
const duration = native.ccall('bs_pedestrian_response_duration', 'number',
  ['number', 'number', 'number'], [2, 1, 1.0]);
assert.ok(duration >= 9.5 && duration < 12.0);
assert.equal(native.ccall('bs_ambient_time_band', 'number', ['number'], [22.0]), 2);
assert.equal(native.ccall('bs_traffic_following_speed', 'number',
  Array(5).fill('number'), [20, 0, 0, 3.8, 1.15]), 0);

// Player motion: two double outputs plus the returned stamina.
{
  const base = native.stackAlloc(16);
  try {
    const stamina = native.ccall('bs_player_motion_step', 'number', Array(15).fill('number'), [
      0, 0, 100, 1, 0, 5, 1, 8, 12, 1, 1 / 60, 1, 0, base, base + 8,
    ]);
    assert.ok(native.getValue(base + 8, 'double') > 0);
    assert.equal(stamina, 100);
  } finally {
    native.stackRestore(base);
  }
}

// Vehicle motion: six double outputs.
{
  const base = native.stackAlloc(48);
  try {
    native.ccall('bs_vehicle_motion_step', null, Array(27).fill('number'), [
      0, 0, 0, 0, 0, 50, 28, 10, 16.5, 26, 2.35, 7.4, 1.8,
      1, 0, 0, 0, 0, 1 / 60, 1, 0.1,
      base, base + 8, base + 16, base + 24, base + 32, base + 40,
    ]);
    assert.ok(native.getValue(base + 8, 'double') > 0);
  } finally {
    native.stackRestore(base);
  }
}

// Reverse vehicle motion uses the same C ABI and output layout.
{
  const base = native.stackAlloc(48);
  try {
    native.ccall('bs_vehicle_motion_step', null, Array(27).fill('number'), [
      0, 0, 0, 0, 0, 0, 28, 10, 16.5, 26, 2.35, 7.4, 1.8,
      -1, 0, 0, 0, 0, 1 / 60, 1, 0,
      base, base + 8, base + 16, base + 24, base + 32, base + 40,
    ]);
    assert.ok(native.getValue(base + 8, 'double') < 0);
    assert.ok(native.getValue(base + 24, 'double') < 0);
  } finally {
    native.stackRestore(base);
  }
}

// Native traffic following and world LOD.
{
  const base = native.stackAlloc(24);
  try {
    const state = native.ccall('bs_traffic_agent_step', 'number', Array(15).fill('number'), [
      8, 16, 0, 8, 2, 3.8, 1.15, 5, 9, 1.2, 0.8, 1, base, base + 8, base + 16,
    ]);
    assert.equal(state, 1);
    assert.ok(native.getValue(base, 'double') < 16);
  } finally {
    native.stackRestore(base);
  }
}
{
  const base = native.stackAlloc(16);
  try {
    const tier = native.ccall('bs_simulation_lod_step', 'number', Array(6).fill('number'), [
      300, 1, 0, 0, base, base + 8,
    ]);
    assert.equal(tier, 2);
    assert.equal(native.getValue(base + 8, 'double'), 0);
  } finally {
    native.stackRestore(base);
  }
}

// Pedestrian seek with one blocking building footprint.
{
  const base = native.stackAlloc(88);
  try {
    native.setValue(base, 5, 'double');
    native.setValue(base + 8, 0, 'double');
    native.setValue(base + 16, 1, 'double');
    native.setValue(base + 24, 2, 'double');
    const ok = native.ccall('bs_pedestrian_navigation_step', 'number', Array(14).fill('number'), [
      1, 0, 0, 0, 0, 10, 0, 3, 8, 0.5, 1 / 60, 1, base, base + 32,
    ]);
    assert.equal(ok, 1);
    assert.equal(native.getValue(base + 32 + 48, 'double'), 1);
  } finally {
    native.stackRestore(base);
  }
}

process.stdout.write('BLACKSTAR WebAssembly bridge smoke test passed.\n');
