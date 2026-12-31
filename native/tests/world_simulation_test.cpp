#include "blackstar/world_simulation.hpp"

#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <string>

using namespace blackstar;

namespace {

void require(bool condition, const std::string& message) {
    if (!condition) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

void test_ambient_time_bands() {
    require(get_ambient_time_band(12.0) == AmbientTimeBand::Afternoon,
        "midday is afternoon");
    require(get_ambient_time_band(17.0) == AmbientTimeBand::Sunset,
        "late afternoon is sunset");
    require(get_ambient_time_band(22.0) == AmbientTimeBand::Night,
        "late evening is night");
    require(get_ambient_time_band(-1.0) == AmbientTimeBand::Night,
        "negative clock values wrap safely");
    require(get_ambient_time_band(std::numeric_limits<double>::quiet_NaN()) ==
        AmbientTimeBand::Sunset, "invalid clock uses the safe fallback");
}

void test_police_foot_pursuit() {
    bool pursuing = false;
    const auto pursuit = get_police_foot_pursuit(
        {0.0, 0.0}, {30.0, 40.0}, 2.0, 105.0, 2.8, &pursuing);
    require(pursuing, "nearby wanted target triggers pursuit");
    require(std::abs(pursuit.distance - 50.0) < 1e-9,
        "pursuit distance uses planar distance");
    require(std::abs(pursuit.speed - 6.56) < 1e-9,
        "wanted level scales patrol speed");
    require(std::abs(std::hypot(pursuit.velocity_x, pursuit.velocity_z) - pursuit.speed) < 1e-9,
        "closing velocity magnitude matches speed");

    const auto stopped = get_police_foot_pursuit(
        {0.0, 0.0}, {1.0, 1.0}, 2.0, 105.0, 2.8, &pursuing);
    require(!pursuing && stopped.speed == 0.0,
        "officer stops inside the stop distance");
}

void test_traffic_following_speed() {
    require(std::abs(get_traffic_following_speed(20.0, 15.0, 5.0) -
        (5.0 + (15.0 - 3.8) / 1.15)) < 1e-9,
        "traffic follows using time headway");
    require(get_traffic_following_speed(20.0, 0.0, 0.0) == 0.0,
        "traffic stops for a close obstruction");
    require(get_traffic_following_speed(20.0, 100.0, 0.0) == 20.0,
        "traffic never exceeds cruise speed");
}

} // namespace

int main() {
    test_ambient_time_bands();
    test_police_foot_pursuit();
    test_traffic_following_speed();
    std::cout << "All BLACKSTAR world simulation tests passed.\n";
    return EXIT_SUCCESS;
}
