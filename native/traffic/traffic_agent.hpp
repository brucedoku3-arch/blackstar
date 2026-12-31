#pragma once
namespace blackstar::traffic {
enum class TrafficMotionState { Cruise, Follow, Brake, Stopped };
struct TrafficAgentInput {
    double speed; double cruise_speed; double lane_center_offset;
    double leader_gap; double leader_speed; double minimum_gap; double time_headway;
    double acceleration_limit; double braking_limit; double speed_response; double lane_response;
    bool has_leader;
};
struct TrafficAgentOutput {
    double target_speed; double acceleration; double steering; TrafficMotionState state;
};
// Host supplies same-lane leader and lane offset; vehicle physics applies the output.
TrafficAgentOutput update_traffic_agent(const TrafficAgentInput& input);
} // namespace blackstar::traffic
