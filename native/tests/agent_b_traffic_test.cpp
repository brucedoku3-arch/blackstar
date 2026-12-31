#include "traffic/traffic_agent.hpp"

#include <cmath>
#include <cstdlib>
#include <iostream>

using namespace blackstar::traffic;

namespace {
void require(bool value, const char* message) {
    if (!value) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}
}

int main() {
    const TrafficAgentInput clear{8, 16, 0, 100, 8, 3.8, 1.15, 5, 9, 1.2, 0.8, false};
    const auto cruise = update_traffic_agent(clear);
    require(cruise.state == TrafficMotionState::Cruise && cruise.target_speed == 16,
        "clear lane uses cruise speed");

    auto following = clear;
    following.has_leader = true;
    following.leader_gap = 8;
    following.leader_speed = 2;
    const auto follow = update_traffic_agent(following);
    require(follow.state == TrafficMotionState::Follow &&
        follow.target_speed < cruise.target_speed,
        "ordinary gap reduction is classified as following, not emergency braking");

    following.leader_gap = 0;
    following.leader_speed = 0;
    const auto blocked = update_traffic_agent(following);
    require(blocked.state == TrafficMotionState::Brake && blocked.acceleration < 0,
        "gap at or below minimum applies braking");

    auto threshold = clear;
    threshold.speed = 10.0;
    threshold.cruise_speed = 10.0;
    threshold.has_leader = true;
    threshold.leader_gap = 0.0;
    threshold.minimum_gap = 0.0;
    threshold.time_headway = 1.0;
    threshold.leader_speed = 6.5;
    threshold.speed_response = 1.0;
    require(std::abs(update_traffic_agent(threshold).acceleration + 3.5) < 1e-9 &&
        update_traffic_agent(threshold).state == TrafficMotionState::Follow,
        "exact -3.5 deceleration remains ordinary leader following");
    threshold.leader_speed = 6.49;
    require(update_traffic_agent(threshold).state == TrafficMotionState::Brake,
        "deceleration below -3.5 is classified as hard braking");

    auto offset = clear;
    offset.lane_center_offset = 2;
    require(update_traffic_agent(offset).steering < 0,
        "lane controller corrects positive lateral offset");

    offset.lane_center_offset = 100;
    require(std::abs(update_traffic_agent(offset).steering) <= 1.0,
        "lane steering remains bounded");

    auto accelerate = clear;
    accelerate.speed = 0;
    accelerate.acceleration_limit = 2.5;
    accelerate.speed_response = 10;
    require(update_traffic_agent(accelerate).acceleration <= 2.5 + 1e-8,
        "longitudinal acceleration respects configured limit");

    auto invalid = clear;
    invalid.speed_response = NAN;
    require(update_traffic_agent(invalid).state == TrafficMotionState::Stopped,
        "invalid tuning returns safe stopped output");

    std::cout << "All BLACKSTAR Agent B traffic tests passed.\n";
    return EXIT_SUCCESS;
}
