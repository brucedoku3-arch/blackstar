#pragma once

namespace blackstar {

struct VehicleHandling {
    double max_speed;
    double reverse_speed;
    double acceleration;
    double brake_force;
    double steer_rate;
    double lateral_grip;
    double handbrake_grip;
};

struct VehicleControl {
    double throttle;
    double steering;
    bool braking;
    bool handbrake;
    bool nitro;
    double delta_seconds;
    double surface_grip;
    double rolling_resistance;
};

struct VehicleMotionState {
    double x;
    double z;
    double velocity_x;
    double velocity_z;
    double yaw;
    double nitro;
};

VehicleMotionState step_vehicle_motion(
    VehicleMotionState state,
    const VehicleHandling& handling,
    const VehicleControl& control
);

} // namespace blackstar
