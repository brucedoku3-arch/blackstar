#include "blackstar/player_motion.hpp"

#include <algorithm>
#include <cmath>

namespace blackstar {
namespace {
double clamp_axis(double value) {
    return std::max(-1.0, std::min(1.0, value));
}
double move_toward(double current, double target, double max_delta) {
    if (std::abs(target - current) <= max_delta) return target;
    return current + std::copysign(max_delta, target - current);
}
}

PlayerMotionState step_player_motion(
    PlayerMotionState state,
    const PlayerMotionInput& input
) {
    if (!std::isfinite(state.velocity_x) || !std::isfinite(state.velocity_z) ||
        !std::isfinite(state.stamina) || !std::isfinite(input.forward) ||
        !std::isfinite(input.strafe) || !std::isfinite(input.move_speed) ||
        !std::isfinite(input.sprint_multiplier) || !std::isfinite(input.acceleration) ||
        !std::isfinite(input.ground_friction) || !std::isfinite(input.air_control) ||
        !std::isfinite(input.delta_seconds)) {
        return state;
    }
    const double dt = std::max(0.0, std::min(input.delta_seconds, 0.1));
    if (dt <= 0.0) return state;

    const double forward = clamp_axis(input.forward);
    const double strafe = clamp_axis(input.strafe);
    const double input_length = std::hypot(forward, strafe);
    const double normalizer = input_length > 1.0 ? 1.0 / input_length : 1.0;
    const double control = input.grounded ? 1.0 : std::max(0.0, std::min(1.0, input.air_control));
    const double sprint = input.sprinting && state.stamina > 0.0
        ? std::max(1.0, input.sprint_multiplier) : 1.0;
    const double target_x = strafe * normalizer * input.move_speed * sprint;
    const double target_z = forward * normalizer * input.move_speed * sprint;
    const double max_delta = std::max(0.0, input.acceleration) * control * dt;
    state.velocity_x = move_toward(state.velocity_x, target_x, max_delta);
    state.velocity_z = move_toward(state.velocity_z, target_z, max_delta);

    state.stamina = std::max(0.0, std::min(100.0, state.stamina));
    if (input.sprinting && input_length > 1e-6 && state.stamina > 0.0) {
        state.stamina = std::max(0.0, state.stamina - 18.0 * dt);
    } else {
        state.stamina = std::min(100.0, state.stamina + 11.0 * dt);
    }
    return state;
}

} // namespace blackstar
