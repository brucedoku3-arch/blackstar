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

    double player_x = 0.0;
    double player_z = 0.0;
    const double stamina = bs_player_motion_step(0, 0, 100, 1, 0, 5, 1, 8, 12, 1,
        1.0 / 60.0, 1, 0, &player_x, &player_z);
    require(player_z > 0 && stamina == 100, "C ABI exposes native player motion");

    double vehicle_x = 0, vehicle_z = 0, vehicle_vx = 0, vehicle_vz = 0, vehicle_yaw = 0, nitro = 50;
    bs_vehicle_motion_step(0, 0, 0, 0, 0, nitro, 28, 10, 16.5, 26, 2.35, 7.4, 1.8,
        1, 0, 0, 0, 0, 1.0 / 60.0, 1, 0.1,
        &vehicle_x, &vehicle_z, &vehicle_vx, &vehicle_vz, &vehicle_yaw, &nitro);
    require(vehicle_z > 0 && vehicle_vz > 0, "C ABI exposes native vehicle motion");

    double reverse_z = 0.0;
    double reverse_vz = 0.0;
    bs_vehicle_motion_step(0, 0, 0, 0, 0, 0, 28, 10, 16.5, 26, 2.35, 7.4, 1.8,
        -1, 0, 0, 0, 0, 1.0 / 60.0, 1, 0,
        nullptr, &reverse_z, nullptr, &reverse_vz, nullptr, nullptr);
    require(reverse_z < 0 && reverse_vz < 0,
        "C ABI supports reverse motion and optional output pointers");

    double traffic_target = 0, traffic_acceleration = 0, traffic_steering = 0;
    const int traffic_state = bs_traffic_agent_step(8, 16, 0, 8, 2, 3.8, 1.15, 5, 9, 1.2, 0.8,
        1, &traffic_target, &traffic_acceleration, &traffic_steering);
    require(traffic_state == 1 && traffic_target < 16, "C ABI exposes native traffic following control");

    double lod_interval = 0, lod_flags = -1;
    const int lod_tier = bs_simulation_lod_step(300, 1, 0, 0, &lod_interval, &lod_flags);
    require(lod_tier == 2 && lod_flags == 0, "C ABI exposes native world simulation LOD");

    const double obstacle[] = {5, 0, 1, 2};
    double navigation_output[7]{};
    require(bs_pedestrian_navigation_step(1, 0, 0, 0, 0, 10, 0, 3, 8, 0.5,
        1.0 / 60.0, 1, obstacle, navigation_output) == 1 && navigation_output[0] > 0 &&
        navigation_output[6] == 1, "C ABI exposes pedestrian navigation and obstacle avoidance");
    require(bs_pedestrian_navigation_step(4, 0, 0, 0, 0, 10, 0, 3, 8, 0.5,
        1.0 / 60.0, 1, obstacle, navigation_output) == 0,
        "C ABI rejects unknown pedestrian navigation modes");
    require(bs_pedestrian_navigation_step(1, 0, 0, 0, 0, 10, 0, 3, 8, 0.5,
        1.0 / 60.0, 129, obstacle, navigation_output) == 0,
        "C ABI rejects obstacle counts beyond its fixed safety limit");

    std::cout << "All BLACKSTAR C ABI tests passed.\n";
    return EXIT_SUCCESS;
}
