#include "blackstar/player_motion.hpp"
#include "blackstar/vehicle_motion.hpp"

#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>

namespace {
void require(bool condition, const char* message) {
    if (!condition) {
        std::cerr << "FAIL: " << message << '\\n';
        std::exit(1);
    }
}
}

int main() {
    using namespace blackstar;
    PlayerMotionState player{0.0, 0.0, 100.0};
    const PlayerMotionInput run{1.0, 1.0, 5.0, 1.45, 12.0, 8.0, 0.25, 1.0 / 60.0, true, true};
    for (int i = 0; i < 60; ++i) player = step_player_motion(player, run);
    require(std::hypot(player.velocity_x, player.velocity_z) <= 5.0 * 1.45 + 1e-6,
        "player diagonal speed is normalized and sprint capped");
    require(player.stamina < 100.0, "sprinting drains stamina");
    const auto before_pause = player;
    auto paused = run;
    paused.delta_seconds = 0.0;
    const auto unchanged = step_player_motion(player, paused);
    require(std::abs(unchanged.velocity_x - before_pause.velocity_x) < 1e-9,
        "zero delta leaves player state unchanged");
    auto invalid_player_input = run;
    invalid_player_input.forward = std::numeric_limits<double>::quiet_NaN();
    const auto safe_player = step_player_motion(player, invalid_player_input);
    require(std::isfinite(safe_player.velocity_x) && std::isfinite(safe_player.velocity_z) &&
        safe_player.velocity_x == player.velocity_x && safe_player.velocity_z == player.velocity_z,
        "non-finite player input preserves the last valid state");

    VehicleHandling taxi{28.0, 10.0, 16.5, 26.0, 2.35, 7.4, 1.8};
    VehicleMotionState car{0, 0, 0, 0, 0, 50};
    const VehicleControl accelerate{1.0, 0.0, false, false, false, 1.0 / 60.0, 1.0};
    for (int i = 0; i < 120; ++i) car = step_vehicle_motion(car, taxi, accelerate);
    require(car.velocity_z > 0.0 && car.velocity_z <= taxi.max_speed,
        "vehicle accelerates forward within its handling speed limit");
    const double straight_yaw = car.yaw;
    const VehicleControl turn{0.6, 0.8, false, false, true, 1.0 / 60.0, 1.0};
    for (int i = 0; i < 30; ++i) car = step_vehicle_motion(car, taxi, turn);
    require(std::abs(car.yaw - straight_yaw) > 0.01, "steering changes vehicle heading");
    require(car.nitro < nitro_before_turn, "nitro boost consumes stored nitro");
    const double nitro_before_turn = car.nitro;
    auto stopped = accelerate;
    stopped.braking = true;
    stopped.throttle = 0.0;
    for (int i = 0; i < 120; ++i) car = step_vehicle_motion(car, taxi, stopped);
    require(std::abs(car.velocity_x) + std::abs(car.velocity_z) < 0.2,
        "brakes reduce vehicle speed");
    auto invalid_vehicle_control = accelerate;
    invalid_vehicle_control.steering = std::numeric_limits<double>::quiet_NaN();
    const auto safe_vehicle = step_vehicle_motion(car, taxi, invalid_vehicle_control);
    require(safe_vehicle.x == car.x && safe_vehicle.z == car.z &&
        safe_vehicle.velocity_x == car.velocity_x && safe_vehicle.velocity_z == car.velocity_z,
        "non-finite vehicle controls preserve the last valid state");

    VehicleMotionState reversing{0, 0, 0, 0, 0, 0};
    const VehicleControl reverse{-1.0, 0.0, false, false, false, 1.0 / 60.0, 1.0, 0.0};
    for (int i = 0; i < 30; ++i) reversing = step_vehicle_motion(reversing, taxi, reverse);
    require(reversing.velocity_z < 0.0 &&
        std::abs(reversing.velocity_z) <= taxi.reverse_speed,
        "reverse throttle accelerates backward within the reverse speed limit");

    VehicleMotionState near_stop{0, 0, 0, 0, 0, 0};
    near_stop.velocity_z = 0.6;
    auto reverse_transition = reverse;
    reverse_transition.delta_seconds = 0.05;
    const auto first_reverse_step = step_vehicle_motion(near_stop, taxi, reverse_transition);
    require(first_reverse_step.velocity_z >= 0.0,
        "reverse throttle brakes low forward speed without crossing zero");
    const auto second_reverse_step = step_vehicle_motion(first_reverse_step, taxi, reverse_transition);
    require(second_reverse_step.velocity_z < 0.0,
        "reverse acceleration engages after forward speed reaches rest");

    VehicleMotionState reverse_braking{0, 0, 0, -4.0, 0, 0};
    VehicleControl brake_reverse{0.0, 0.0, true, false, false, 0.05, 1.0, 0.0};
    const auto progressively_braked = step_vehicle_motion(reverse_braking, taxi, brake_reverse);
    require(progressively_braked.velocity_z < 0.0 &&
        std::abs(progressively_braked.velocity_z) < std::abs(reverse_braking.velocity_z),
        "service brakes progressively reduce reverse speed without snapping to zero");

    VehicleMotionState large_yaw{0, 0, 0, 0, 1.0e300, 0};
    const auto normalized_yaw = step_vehicle_motion(large_yaw, taxi, accelerate);
    require(std::isfinite(normalized_yaw.yaw) &&
        std::abs(normalized_yaw.yaw) <= 3.14159265358979323846,
        "very large finite yaw is normalized in constant time");

    VehicleMotionState lateral{0, 0, 8.0, 4.0, 0, 0};
    auto normal_grip = step_vehicle_motion(lateral, taxi,
        {0, 0, false, false, false, 1.0 / 60.0, 1.0, 0.0});
    auto drift_grip = step_vehicle_motion(lateral, taxi,
        {0, 0, false, true, false, 1.0 / 60.0, 1.0, 0.0});
    require(std::abs(drift_grip.velocity_x) > std::abs(normal_grip.velocity_x),
        "handbrake preserves more lateral speed for a controlled drift");

    std::cout << "Player and vehicle native simulation tests passed.\\n";
    return 0;
}
