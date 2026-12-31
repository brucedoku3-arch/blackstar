#include "traffic/traffic_agent.hpp"
#include <cmath>
#include <cstdlib>
#include <iostream>
using namespace blackstar::traffic;
namespace { void require(bool v, const char* m) { if (!v) { std::cerr << "FAIL: " << m << '\n'; std::exit(EXIT_FAILURE); } } }
int main() {
    const TrafficAgentInput clear{8,16,0,100,8,3.8,1.15,5,9,1.2,0.8,false};
    const auto cruise = update_traffic_agent(clear);
    require(cruise.state == TrafficMotionState::Cruise && cruise.target_speed == 16,
        "clear lane uses cruise speed");
    auto following = clear; following.has_leader = true; following.leader_gap = 8; following.leader_speed = 2;
    const auto follow = update_traffic_agent(following);
    require(follow.state == TrafficMotionState::Follow && follow.target_speed < cruise.target_speed,
        "close leader reduces target speed");
    following.leader_gap = 0; following.leader_speed = 0;
    const auto stopped = update_traffic_agent(following);
    require(stopped.state == TrafficMotionState::Brake && stopped.acceleration < 0,
        "blocked lane applies braking");
    auto offset = clear; offset.lane_center_offset = 2;
    require(update_traffic_agent(offset).steering < 0, "lane controller corrects lateral offset");
    auto invalid = clear; invalid.speed_response = NAN;
    require(update_traffic_agent(invalid).state == TrafficMotionState::Stopped,
        "invalid tuning returns safe stopped output");
    std::cout << "All BLACKSTAR Agent B traffic tests passed.\n";
    return EXIT_SUCCESS;
}
