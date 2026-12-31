#pragma once

#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BLACKSTAR_NATIVE_API_VERSION 1

typedef struct bs_vector3 {
    double x;
    double y;
    double z;
} bs_vector3;

typedef struct bs_world_point {
    double x;
    double z;
} bs_world_point;

typedef struct bs_police_pursuit {
    double velocity_x;
    double velocity_z;
    double speed;
    double distance;
} bs_police_pursuit;

// Input action catalogue and bindings. Action IDs are stable snake_case IDs.
// For bs_input_set, pass NULL or an empty string to clear a binding.
int bs_native_api_version(void);
size_t bs_input_action_count(void);
const char* bs_input_action_id(size_t index);
const char* bs_input_action_label(size_t index);
const char* bs_input_action_context(size_t index);
const char* bs_input_default_code(size_t index);
int bs_input_get(const char* action_id, char* output, size_t output_capacity);
int bs_input_set(const char* action_id, const char* physical_code);
void bs_input_reset(void);

// Pedestrian response state: 0=fleePanic, 1=cower, 2=fightBack, 3=idleChat.
// Role: 0=civilian, 1=vendor, 2=gang, 3=cop.
// Threat: 0=gunshot, 1=assault, 2=carjack, 3=aimedAt.
int bs_pedestrian_response(int role, int threat, double seed, double* duration_seconds);
// Scalar-only variants are safe to call through WebAssembly's ccall bridge.
int bs_pedestrian_response_state(int role, int threat, double seed);
double bs_pedestrian_response_duration(int role, int threat, double seed);
int bs_is_pedestrian_aimed_at(
    bs_vector3 origin,
    bs_vector3 target,
    bs_vector3 direction,
    double max_distance,
    double minimum_dot
);

// Player motion step: returns the updated stamina; velocity outputs are written by pointer.
double bs_player_motion_step(
    double velocity_x, double velocity_z, double stamina,
    double forward, double strafe, double move_speed, double sprint_multiplier,
    double acceleration, double ground_friction, double air_control,
    double delta_seconds, int grounded, int sprinting,
    double* output_velocity_x, double* output_velocity_z
);

// Vehicle motion step: scalar-only ABI for WebAssembly ccall.
void bs_vehicle_motion_step(
    double x, double z, double velocity_x, double velocity_z, double yaw, double nitro,
    double max_speed, double reverse_speed, double acceleration, double brake_force,
    double steer_rate, double lateral_grip, double handbrake_grip,
    double throttle, double steering, int braking, int handbrake, int nitro_active,
    double delta_seconds, double surface_grip, double rolling_resistance,
    double* output_x, double* output_z, double* output_velocity_x, double* output_velocity_z,
    double* output_yaw, double* output_nitro
);

// World query results: 0=afternoon, 1=sunset, 2=night.
int bs_ambient_time_band(double clock_hours);
int bs_police_foot_pursuit(
    bs_world_point officer,
    bs_world_point target,
    double wanted_level,
    double max_distance,
    double stop_distance,
    bs_police_pursuit* output
);
double bs_traffic_following_speed(
    double cruise_speed,
    double gap,
    double leader_speed,
    double minimum_gap,
    double time_headway
);

// Pedestrian navigation mode: Hold=0, Seek=1, Flee=2, ReturnToRoute=3.
// Each obstacle is four doubles: center_x, center_z, half_width, half_depth.
// Output is seven doubles: desired_vx, desired_vz, accel_x, accel_z, heading, arrived, avoided.
int bs_pedestrian_navigation_step(
    int mode, double position_x, double position_z, double velocity_x, double velocity_z,
    double target_x, double target_z, double max_speed, double max_acceleration,
    double arrival_radius, double delta_seconds, int obstacle_count,
    const double* obstacle_values, double* output_values
);

// Traffic controller returns Cruise=0, Follow=1, Brake=2, Stopped=3.
int bs_traffic_agent_step(
    double speed, double cruise_speed, double lane_center_offset,
    double leader_gap, double leader_speed, double minimum_gap, double time_headway,
    double acceleration_limit, double braking_limit, double speed_response, double lane_response,
    int has_leader, double* output_target_speed, double* output_acceleration, double* output_steering
);

// Simulation LOD returns Full=0, Reduced=1, Dormant=2; flags: AI=1, physics=2, animation=4, audio=8.
int bs_simulation_lod_step(
    double distance_to_player, int previous_tier, int player_focused, int mission_relevant,
    double* output_tick_interval, double* output_flags
);

#ifdef __cplusplus
}
#endif
