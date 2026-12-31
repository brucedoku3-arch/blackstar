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
  ['number', 'number', 'number', 'number', 'number'], [20, 0, 0, 3.8, 1.15]), 0);

process.stdout.write('BLACKSTAR WebAssembly bridge smoke test passed.\\n');
