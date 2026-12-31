#include "blackstar/c_api.h"

#include "blackstar/input_bindings.hpp"
#include "blackstar/pedestrian_behavior.hpp"
#include "blackstar/player_motion.hpp"
#include "blackstar/vehicle_motion.hpp"
#include "blackstar/world_simulation.hpp"
#include "ai/pedestrian_navigation.hpp"
#include "traffic/traffic_agent.hpp"
#include "world/simulation_lod.hpp"

#include <cstring>
#include <vector>
#include <optional>
#include <string>
#include <utility>

namespace {

blackstar::InputBindings& input_bindings() {
    static blackstar::InputBindings bindings;
    return bindings;
}

std::optional<blackstar::InputAction> parse_action(const char* id) {
    if (id == nullptr) {
        return std::nullopt;
    }
    for (const auto& definition : blackstar::action_definitions()) {
        if (std::strcmp(definition.id, id) == 0) {
            return definition.action;
        }
    }
    return std::nullopt;
}

bool valid_role(int role) {
    return role >= 0 && role <= 3;
}

bool valid_threat(int threat) {
    return threat >= 0 && threat <= 3;
}

blackstar::PedestrianThreatResponse pedestrian_response(int role, int threat, double seed) {
    return blackstar::get_pedestrian_threat_response(
        static_cast<blackstar::PedestrianReactionRole>(role),
        static_cast<blackstar::PedestrianThreatKind>(threat),
        seed
    );
}

} // namespace

extern "C" {

int bs_native_api_version(void) {
    return BLACKSTAR_NATIVE_API_VERSION;
}

size_t bs_input_action_count(void) {
    return blackstar::action_definitions().size();
}

const char* bs_input_action_id(size_t index) {
    const auto& actions = blackstar::action_definitions();
    return index < actions.size() ? actions[index].id : nullptr;
}

const char* bs_input_action_label(size_t index) {
    const auto& actions = blackstar::action_definitions();
    return index < actions.size() ? actions[index].label : nullptr;
}

const char* bs_input_action_context(size_t index) {
    const auto& actions = blackstar::action_definitions();
    if (index >= actions.size()) {
        return nullptr;
    }
    switch (actions[index].context) {
        case blackstar::InputContext::Global: return "global";
        case blackstar::InputContext::OnFoot: return "on_foot";
        case blackstar::InputContext::Vehicle: return "vehicle";
    }
    return nullptr;
}

const char* bs_input_default_code(size_t index) {
    const auto& actions = blackstar::action_definitions();
    return index < actions.size() ? actions[index].default_code : nullptr;
}

int bs_input_get(const char* action_id, char* output, size_t output_capacity) {
    const auto action = parse_action(action_id);
    if (!action) {
        return 0;
    }

    const auto code = input_bindings().get(*action);
    if (!code) {
        return 0;
    }

    const size_t required = code->size() + 1;
    if (output != nullptr && output_capacity >= required) {
        std::memcpy(output, code->c_str(), required);
    }
    return static_cast<int>(required);
}

int bs_input_set(const char* action_id, const char* physical_code) {
    const auto action = parse_action(action_id);
    if (!action) {
        return 0;
    }

    std::optional<std::string> code;
    if (physical_code != nullptr && physical_code[0] != '\0') {
        code = physical_code;
    }
    return input_bindings().set(*action, std::move(code)) ? 1 : 0;
}

void bs_input_reset(void) {
    input_bindings().reset();
}

int bs_pedestrian_response(int role, int threat, double seed, double* duration_seconds) {
    if (!valid_role(role) || !valid_threat(threat)) {
        return -1;
    }

    const auto response = pedestrian_response(role, threat, seed);
    if (duration_seconds != nullptr) {
        *duration_seconds = response.duration_seconds;
    }
    return static_cast<int>(response.state);
}

int bs_pedestrian_response_state(int role, int threat, double seed) {
    if (!valid_role(role) || !valid_threat(threat)) {
        return -1;
    }
    return static_cast<int>(pedestrian_response(role, threat, seed).state);
}

double bs_pedestrian_response_duration(int role, int threat, double seed) {
    if (!valid_role(role) || !valid_threat(threat)) {
        return 0.0;
    }
    return pedestrian_response(role, threat, seed).duration_seconds;
}

int bs_is_pedestrian_aimed_at(
    bs_vector3 origin,
    bs_vector3 target,
    bs_vector3 direction,
    double max_distance,
    double minimum_dot
) {
    return blackstar::is_pedestrian_aimed_at(
        {origin.x, origin.y, origin.z},
        {target.x, target.y, target.z},
        {direction.x, direction.y, direction.z},
        max_distance,
        minimum_dot
    ) ? 1 : 0;
}

double bs_player_motion_step(
    double velocity_x, double velocity_z, double stamina,
    double forward, double strafe, double move_speed, double sprint_multiplier,
    double acceleration, double ground_friction, double air_control,
    double delta_seconds, int grounded, int sprinting,
    double* output_velocity_x, double* output_velocity_z
) {
    const auto state = blackstar::step_player_motion(
        {velocity_x, velocity_z, stamina},
        {forward, strafe, move_speed, sprint_multiplier, acceleration, ground_friction,
         air_control, delta_seconds, grounded != 0, sprinting != 0}
    );
    if (output_velocity_x != nullptr) *output_velocity_x = state.velocity_x;
    if (output_velocity_z != nullptr) *output_velocity_z = state.velocity_z;
    return state.stamina;
}

void bs_vehicle_motion_step(
    double x, double z, double velocity_x, double velocity_z, double yaw, double nitro,
    double max_speed, double reverse_speed, double acceleration, double brake_force,
    double steer_rate, double lateral_grip, double handbrake_grip,
    double throttle, double steering, int braking, int handbrake, int nitro_active,
    double delta_seconds, double surface_grip, double rolling_resistance,
    double* output_x, double* output_z, double* output_velocity_x, double* output_velocity_z,
    double* output_yaw, double* output_nitro
) {
    const auto state = blackstar::step_vehicle_motion(
        {x, z, velocity_x, velocity_z, yaw, nitro},
        {max_speed, reverse_speed, acceleration, brake_force, steer_rate, lateral_grip, handbrake_grip},
        {throttle, steering, braking != 0, handbrake != 0, nitro_active != 0, delta_seconds, surface_grip, rolling_resistance}
    );
    if (output_x != nullptr) *output_x = state.x;
    if (output_z != nullptr) *output_z = state.z;
    if (output_velocity_x != nullptr) *output_velocity_x = state.velocity_x;
    if (output_velocity_z != nullptr) *output_velocity_z = state.velocity_z;
    if (output_yaw != nullptr) *output_yaw = state.yaw;
    if (output_nitro != nullptr) *output_nitro = state.nitro;
}

int bs_ambient_time_band(double clock_hours) {
    return static_cast<int>(blackstar::get_ambient_time_band(clock_hours));
}

int bs_police_foot_pursuit(
    bs_world_point officer,
    bs_world_point target,
    double wanted_level,
    double max_distance,
    double stop_distance,
    bs_police_pursuit* output
) {
    bool pursuing = false;
    const auto result = blackstar::get_police_foot_pursuit(
        {officer.x, officer.z},
        {target.x, target.z},
        wanted_level,
        max_distance,
        stop_distance,
        &pursuing
    );
    if (output != nullptr) {
        *output = {result.velocity_x, result.velocity_z, result.speed, result.distance};
    }
    return pursuing ? 1 : 0;
}

double bs_traffic_following_speed(
    double cruise_speed,
    double gap,
    double leader_speed,
    double minimum_gap,
    double time_headway
) {
    return blackstar::get_traffic_following_speed(
        cruise_speed,
        gap,
        leader_speed,
        minimum_gap,
        time_headway
    );
}


int bs_pedestrian_navigation_step(
    int mode, double position_x, double position_z, double velocity_x, double velocity_z,
    double target_x, double target_z, double max_speed, double max_acceleration,
    double arrival_radius, double delta_seconds, int obstacle_count,
    const double* obstacle_values, double* output_values
) {
    if (mode < 0 || mode > 3 || obstacle_count < 0 || obstacle_count > 128 ||
        (obstacle_count > 0 && obstacle_values == nullptr) || output_values == nullptr) return 0;
    thread_local std::vector<blackstar::ai::ObstacleFootprint> obstacles;
    obstacles.clear();
    if (obstacles.capacity() < static_cast<std::size_t>(obstacle_count)) {
        obstacles.reserve(static_cast<std::size_t>(obstacle_count));
    }
    for (int index = 0; index < obstacle_count; ++index) {
        const double* item = obstacle_values + static_cast<std::size_t>(index) * 4;
        obstacles.push_back({{item[0], item[1]}, item[2], item[3]});
    }
    const auto result = blackstar::ai::steer_pedestrian({
        {position_x, position_z}, {velocity_x, velocity_z}, {target_x, target_z},
        static_cast<blackstar::ai::NavigationMode>(mode), max_speed, max_acceleration,
        arrival_radius, delta_seconds
    }, obstacles);
    output_values[0] = result.desired_velocity_x;
    output_values[1] = result.desired_velocity_z;
    output_values[2] = result.acceleration_x;
    output_values[3] = result.acceleration_z;
    output_values[4] = result.heading_radians;
    output_values[5] = result.arrived ? 1.0 : 0.0;
    output_values[6] = result.obstacle_avoided ? 1.0 : 0.0;
    return 1;
}

int bs_traffic_agent_step(
    double speed, double cruise_speed, double lane_center_offset,
    double leader_gap, double leader_speed, double minimum_gap, double time_headway,
    double acceleration_limit, double braking_limit, double speed_response, double lane_response,
    int has_leader, double* output_target_speed, double* output_acceleration, double* output_steering
) {
    const auto result = blackstar::traffic::update_traffic_agent({
        speed, cruise_speed, lane_center_offset, leader_gap, leader_speed, minimum_gap,
        time_headway, acceleration_limit, braking_limit, speed_response, lane_response,
        has_leader != 0
    });
    if (output_target_speed != nullptr) *output_target_speed = result.target_speed;
    if (output_acceleration != nullptr) *output_acceleration = result.acceleration;
    if (output_steering != nullptr) *output_steering = result.steering;
    return static_cast<int>(result.state);
}

int bs_simulation_lod_step(
    double distance_to_player, int previous_tier, int player_focused, int mission_relevant,
    double* output_tick_interval, double* output_flags
) {
    const auto safe_tier = previous_tier >= 0 && previous_tier <= 2
        ? static_cast<blackstar::world::SimulationTier>(previous_tier)
        : blackstar::world::SimulationTier::Dormant;
    const auto result = blackstar::world::choose_simulation_lod({
        distance_to_player, safe_tier, player_focused != 0, mission_relevant != 0
    });
    if (output_tick_interval != nullptr) *output_tick_interval = result.tick_interval_seconds;
    if (output_flags != nullptr) {
        *output_flags = (result.update_ai ? 1.0 : 0.0) + (result.update_physics ? 2.0 : 0.0) +
            (result.update_animation ? 4.0 : 0.0) + (result.update_audio ? 8.0 : 0.0);
    }
    return static_cast<int>(result.tier);
}

} // extern "C"
