#include "traffic_agent.hpp"
#include <algorithm>
#include <cmath>
namespace blackstar::traffic {
namespace { double clamp(double v,double lo,double hi){return std::max(lo,std::min(hi,v));} }
TrafficAgentOutput update_traffic_agent(const TrafficAgentInput& in) {
    TrafficAgentOutput out{0,0,0,TrafficMotionState::Stopped};
    if (!std::isfinite(in.speed) || !std::isfinite(in.cruise_speed) ||
        !std::isfinite(in.lane_center_offset) || !std::isfinite(in.minimum_gap) ||
        in.minimum_gap < 0 || !std::isfinite(in.time_headway) || in.time_headway <= 0 ||
        !std::isfinite(in.acceleration_limit) || in.acceleration_limit < 0 ||
        !std::isfinite(in.braking_limit) || in.braking_limit < 0 ||
        !std::isfinite(in.speed_response) || in.speed_response < 0 ||
        !std::isfinite(in.lane_response) || in.lane_response < 0 ||
        (in.has_leader && (!std::isfinite(in.leader_gap) || !std::isfinite(in.leader_speed)))) return out;

    const double cruise = std::max(0.0, in.cruise_speed);
    double target = cruise;
    if (in.has_leader) {
        const double gap = std::max(0.0, in.leader_gap - in.minimum_gap);
        target = std::min(cruise, std::max(0.0, in.leader_speed) + gap / in.time_headway);
    }
    out.target_speed = target;
    out.acceleration = clamp((target - std::max(0.0, in.speed)) * in.speed_response,
                             -in.braking_limit, in.acceleration_limit);
    out.steering = clamp(-in.lane_center_offset * in.lane_response, -1.0, 1.0);

    if (target <= 0.05 && in.speed <= 0.15) {
        out.state = TrafficMotionState::Stopped;
    } else if (out.acceleration < -3.5) {
        out.state = TrafficMotionState::Brake;
    } else if (in.has_leader && target < cruise - 0.1) {
        out.state = TrafficMotionState::Follow;
    } else if (out.acceleration < -0.35) {
        out.state = TrafficMotionState::Brake;
    } else {
        out.state = TrafficMotionState::Cruise;
    }
    return out;
}
} // namespace blackstar::traffic
