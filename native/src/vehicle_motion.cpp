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
    const double dt = clamp(control.delta_seconds, 0.0, 0.05);
    if (dt <= 0.0) return state;

    const double throttle = clamp(control.throttle, -1.0, 1.0);
    const double steering = clamp(control.steering, -1.0, 1.0);
    const double surface = clamp(control.surface_grip, 0.05, 1.5);
    const double forward_x = std::sin(state.yaw);
    const double forward_z = std::cos(state.yaw);
    const double right_x = std::cos(state.yaw);
    const double right_z = -std::sin(state.yaw);
    double forward_speed = state.velocity_x * forward_x + state.velocity_z * forward_z;
    double lateral_speed = state.velocity_x * right_x + state.velocity_z * right_z;

    const bool reverse = throttle < -0.05 && forward_speed < 1.0;
    const double speed_limit = reverse ? std::max(0.0, handling.reverse_speed)
                                       : std::max(0.0, handling.max_speed);
    if (control.braking) {
        const double reduction = std::max(0.0, handling.brake_force) * dt;
        if (std::abs(forward_speed) <= reduction) forward_speed = 0.0;
        else forward_speed -= std::copysign(reduction, forward_speed);
    } else {
        double power = std::max(0.0, handling.acceleration) * throttle;
        if (control.nitro && throttle > 0.0 && state.nitro > 0.0) {
            power *= 1.55;
            state.nitro = std::max(0.0, state.nitro - 32.0 * dt);
        } else {
            state.nitro = std::min(100.0, state.nitro + 4.0 * dt);
        }
        forward_speed += power * dt;
    }
    forward_speed = clamp(forward_speed, -std::max(0.0, handling.reverse_speed), speed_limit);

    const double grip = std::max(0.0, control.handbrake ? handling.handbrake_grip
                                                        : handling.lateral_grip) * surface;
    const double lateral_damping = std::exp(-grip * dt);
    lateral_speed *= lateral_damping;

    const double speed_factor = clamp(std::abs(forward_speed) / 8.0, 0.12, 1.0);
    const double steer_rate = std::max(0.0, handling.steer_rate) * speed_factor;
    const double yaw_sign = forward_speed < -0.2 ? -1.0 : 1.0;
    state.yaw = wrap_angle(state.yaw + steering * steer_rate * yaw_sign * dt);

    state.velocity_x = std::sin(state.yaw) * forward_speed + std::cos(state.yaw) * lateral_speed;
    state.velocity_z = std::cos(state.yaw) * forward_speed - std::sin(state.yaw) * lateral_speed;
    state.x += state.velocity_x * dt;
    state.z += state.velocity_z * dt;
    return state;
}

} // namespace blackstar
