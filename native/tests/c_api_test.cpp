#include "blackstar/c_api.h"

#include <cmath>
#include <cstdlib>
#include <iostream>
#include <string>

namespace {

void require(bool condition, const char* message) {
    if (!condition) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

} // namespace

int main() {
    require(bs_native_api_version() == BLACKSTAR_NATIVE_API_VERSION,
        "C ABI version is exposed");
    require(bs_input_action_count() >= 10, "action catalogue is available");

    char code[32] = {};
    require(bs_input_get("move_forward", code, sizeof(code)) == 5,
        "input getter reports required buffer length");
    require(std::string(code) == "KeyW", "input getter returns the default code");
    require(bs_input_set("move_forward", "ArrowUp") == 1,
        "C ABI can rebind a control");
    require(bs_input_set("interact", "AltLeft") == 0,
        "C ABI rejects a global context conflict");
    require(bs_input_set("handbrake", "KeyW") == 1,
        "C ABI permits a vehicle-specific overlap");
    bs_input_reset();

    double duration = 0.0;
    require(bs_pedestrian_response(2, 1, 1.0, &duration) == 2,
        "C ABI returns gang retaliation state");
    require(duration >= 9.5 && duration < 12.0,
        "C ABI returns the response duration");
    require(bs_pedestrian_response_state(2, 1, 1.0) == 2,
        "scalar C ABI returns gang retaliation state");
    require(std::abs(bs_pedestrian_response_duration(2, 1, 1.0) - duration) < 1e-9,
        "scalar C ABI returns the same reaction duration");

    require(bs_is_pedestrian_aimed_at(
        {0, 0, 0}, {0, 0, -10}, {0, 0, -1}, 30.0, 0.992) == 1,
        "C ABI exposes aiming-cone query");

    bs_police_pursuit pursuit{};
    require(bs_police_foot_pursuit(
        {0, 0}, {30, 40}, 2.0, 105.0, 2.8, &pursuit) == 1,
        "C ABI exposes police pursuit query");
    require(std::abs(pursuit.speed - 6.56) < 1e-9,
        "C ABI returns pursuit speed");
    require(bs_ambient_time_band(22.0) == 2,
        "C ABI exposes ambient time band");
    require(bs_traffic_following_speed(20.0, 0.0, 0.0, 3.8, 1.15) == 0.0,
        "C ABI exposes traffic following query");

    std::cout << "All BLACKSTAR C ABI tests passed.\n";
    return EXIT_SUCCESS;
}
