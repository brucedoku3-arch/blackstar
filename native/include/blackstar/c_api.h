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

#ifdef __cplusplus
}
#endif
