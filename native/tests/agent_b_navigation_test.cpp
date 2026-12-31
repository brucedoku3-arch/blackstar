#include "ai/pedestrian_navigation.hpp"

#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>

using namespace blackstar::ai;

namespace {
void require(bool value, const char* message) {
    if (!value) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}
}

int main() {
    const NavigationInput seek{{0, 0}, {0, 0}, {10, 0},
        NavigationMode::Seek, 3, 8, 0.5, 1.0 / 60.0};
    const auto moving = steer_pedestrian(seek, {});
    require(moving.desired_velocity_x > 0, "seek produces forward intent");
    require(std::hypot(moving.acceleration_x, moving.acceleration_z) <= 8.0 + 1e-8,
        "steering acceleration is bounded");

    const NavigationInput route{{0, 0}, {0, 0}, {0, 10},
        NavigationMode::ReturnToRoute, 3, 8, 0.5, 1.0 / 60.0};
    require(steer_pedestrian(route, {}).desired_velocity_z > 0,
        "return-to-route steers toward its route target");

    const NavigationInput hold{{0, 0}, {2, 0}, {0, 0},
        NavigationMode::Hold, 3, 8, 0.5, 1.0 / 60.0};
    const auto held = steer_pedestrian(hold, {});
    require(held.arrived && held.acceleration_x < 0 &&
        std::abs(held.acceleration_x) <= 8.0 + 1e-8,
        "hold applies bounded braking");

    const NavigationInput arrive{{9.8, 0}, {1, 0}, {10, 0},
        NavigationMode::Seek, 3, 8, 0.5, 1.0 / 60.0};
    require(steer_pedestrian(arrive, {}).arrived, "arrival radius is respected");

    const std::vector<ObstacleFootprint> obstacles{{{5, 0}, 1, 2}};
    const auto avoided = steer_pedestrian(seek, obstacles);
    require(avoided.obstacle_avoided, "blocking footprint selects a safe corner");

    const NavigationInput flee{{0, 0}, {0, 0}, {5, 0},
        NavigationMode::Flee, 4, 8, 0.5, 1.0 / 60.0};
    require(steer_pedestrian(flee, {}).desired_velocity_x < 0,
        "flee moves away from threat");

    const NavigationInput coincident{{2, 3}, {0, 0}, {2, 3},
        NavigationMode::Flee, 4, 8, 0.5, 1.0 / 60.0};
    const auto escape_a = steer_pedestrian(coincident, {});
    const auto escape_b = steer_pedestrian(coincident, {});
    require(escape_a.desired_velocity_x > 0 &&
        std::abs(escape_a.desired_velocity_z) < 1e-9,
        "coincident flee uses deterministic positive-X escape");
    require(escape_a.desired_velocity_x == escape_b.desired_velocity_x &&
        escape_a.desired_velocity_z == escape_b.desired_velocity_z,
        "coincident flee direction is repeatable");

    const NavigationInput inside_footprint{{5, 0}, {0, 0}, {10, 0},
        NavigationMode::Seek, 3, 8, 0.5, 1.0 / 60.0};
    const auto recovered = steer_pedestrian(inside_footprint, obstacles);
    require(recovered.obstacle_avoided &&
        std::hypot(recovered.desired_velocity_x, recovered.desired_velocity_z) > 0.0,
        "pedestrian already inside a blocking footprint can choose an exit corner");

    const std::vector<ObstacleFootprint> blocked_corners{
        {{5, 0}, 1.0, 2.0},
        {{3.15, -2.85}, 0.5, 0.5},
        {{6.85, -2.85}, 0.5, 0.5},
        {{6.85, 2.85}, 0.5, 0.5},
        {{3.15, 2.85}, 0.5, 0.5}
    };
    const auto safely_stopped = steer_pedestrian(seek, blocked_corners);
    require(!safely_stopped.obstacle_avoided &&
        safely_stopped.desired_velocity_x == 0.0 &&
        safely_stopped.desired_velocity_z == 0.0,
        "unsafe corner options stop movement rather than steering through buildings");

    const NavigationInput invalid{{NAN, 0}, {0, 0}, {1, 0},
        NavigationMode::Seek, 3, 8, 0.5, 1.0 / 60.0};
    const auto safe = steer_pedestrian(invalid, {});
    require(safe.acceleration_x == 0 && safe.acceleration_z == 0,
        "invalid coordinates are safe");

    const NavigationInput tiny_delta{{0, 0}, {0, 0}, {1, 0},
        NavigationMode::Seek, 3, 8, 0.5,
        std::numeric_limits<double>::denorm_min()};
    const auto tiny_delta_safe = steer_pedestrian(tiny_delta, {});
    require(std::isfinite(tiny_delta_safe.acceleration_x) &&
        std::isfinite(tiny_delta_safe.acceleration_z) &&
        tiny_delta_safe.acceleration_x == 0.0 && tiny_delta_safe.acceleration_z == 0.0,
        "sub-nanosecond delta is rejected without producing non-finite acceleration");

    std::cout << "All BLACKSTAR Agent B navigation tests passed.\n";
    return EXIT_SUCCESS;
}
