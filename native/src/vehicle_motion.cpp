#include "blackstar/vehicle_motion.hpp"

#include <algorithm>
#include <cmath>

namespace blackstar {
namespace {
constexpr double kPi = 3.14159265358979323846;

double clamp(double value, double low, double high) {
    return std::max(low, std::min(high, value));
}

double wrap_angle(double angle) {
    while (angle > kPi) angle -= 2.0 * kPi;
    while (angle < -kPi) angle += 2.0 * kPi;
    return angle;
}
}

VehicleMotionState step_vehicle_motion(
    VehicleMotionState state,
    const VehicleHandling& handling,
    const VehicleControl& control
) {
    if (!std::isfinite(control.throttle) || !std::isfinite(control.steering) ||
        !std::isfinite(control.delta_seconds) || !std::isfinite(control.surface_grip) ||
        !std::isfinite(control.rolling_resistance)) {
        return state;
    }
    const double dt = clamp(control.delta_seconds, 0.0, 0.05);
    if (dt <= 0.0) return state;

    const double throttle = clamp(control.throttle, -1.0, 1.0);
    const double steering = clamp(control.steering, -1.0, 1.0);
    const double surface = clamp(control.surface_grip, 0.05, 1.5);
    if (!std::isfinite(state.x) || !std::isfinite(state.z) ||
        !std::isfinite(state.velocity_x) || !std::isfinite(state.velocity_z) ||
        !std::isfinite(state.yaw) || !std::isfinite(state.nitro) ||
        !std::isfinite(handling.max_speed) || !std::isfinite(handling.reverse_speed) ||
        !std::isfinite(handling.acceleration) || !std::isfinite(handling.brake_force) ||
        !std::isfinite(handling.steer_rate) || !std::isfinite(handling.lateral_grip) ||
        !std::isfinite(handling.handbrake_grip) || !std::isfinite(surface) ||
        !std::isfinite(control.rolling_resistance)) return state;

    const double forward_x = std::sin(state.yaw);
    const double forward_z = std::cos(state.yaw);
    const double right_x = std::cos(state.yaw);
    const double right_z = -std::sin(state.yaw);
    double forward_speed = state.velocity_x * forward_x + state.velocity_z * forward_z;
    double lateral_speed = state.velocity_x * right_x + state.velocity_z * right_z;
    const double brake = std::max(0.0, handling.brake_force) * surface;
    const bool nitro_boosting = control.nitro && throttle > 0.0 && state.nitro > 2.0;
    const double acceleration = std::max(0.0, handling.acceleration) * surface *
        (nitro_boosting ? 1.55 : 1.0);

    // Preserve BLACKSTAR's existing drive model: handbrake decelerates,
    // opposite throttle brakes before reverse, and neutral coasts with drag.
    if (control.handbrake) {
        const double reduction = brake * 0.65 * dt;
        if (std::abs(forward_speed) <= reduction) forward_speed = 0.0;
        else forward_speed -= std::copysign(reduction, forward_speed);
    } else if (control.braking) {
        const double reduction = brake * dt;
        forward_speed = std::max(0.0, forward_speed - reduction);
    } else if (throttle > 0.0) {
        if (forward_speed < 0.0) {
            forward_speed = std::min(0.0, forward_speed + brake * dt);
        } else {
            forward_speed = std::min(std::max(0.0, handling.max_speed),
                                     forward_speed + acceleration * throttle * dt);
        }
    } else if (throttle < 0.0) {
        if (forward_speed > 0.5) {
            forward_speed -= brake * (-throttle) * dt;
        } else {
            forward_speed = std::max(-std::max(0.0, handling.reverse_speed),
                forward_speed + acceleration * throttle * 0.6 * dt);
        }
    } else {
        forward_speed *= std::exp(-(1.15 + std::max(0.0, control.rolling_resistance) * 2.2) * dt);
    }

    if (nitro_boosting) {
        // Nitro multiplies the same effective power curve used by the host model.
        state.nitro = std::max(0.0, state.nitro - 32.0 * dt);
    } else {
        state.nitro = std::min(100.0, state.nitro + 9.0 * dt);
    }

    const double speed_limit = throttle < -0.05 && forward_speed < 1.0
        ? std::max(0.0, handling.reverse_speed)
        : std::max(0.0, handling.max_speed);
    forward_speed = clamp(forward_speed, -std::max(0.0, handling.reverse_speed), speed_limit);

    const double grip = std::max(0.0, control.handbrake ? handling.handbrake_grip
                                                        : handling.lateral_grip) * surface;
    lateral_speed *= std::exp(-grip * dt);

    const double speed_factor = std::min(1.0, std::abs(forward_speed) / 6.5);
    const double reverse_sign = forward_speed >= -0.2 ? 1.0 : -1.0;
    const double drift_boost = control.handbrake ? 1.38 : 1.0;
    state.yaw = wrap_angle(state.yaw + steering * std::max(0.0, handling.steer_rate) *
        speed_factor * reverse_sign * drift_boost * std::max(0.78, surface) * dt);

    state.velocity_x = std::sin(state.yaw) * forward_speed + std::cos(state.yaw) * lateral_speed;
    state.velocity_z = std::cos(state.yaw) * forward_speed - std::sin(state.yaw) * lateral_speed;
    state.x += state.velocity_x * dt;
    state.z += state.velocity_z * dt;
    return state;
}

} // namespace blackstar
