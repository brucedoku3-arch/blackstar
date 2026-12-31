#include "ai/pedestrian_navigation.hpp"
#include <cmath>
#include <cstdlib>
#include <iostream>
using namespace blackstar::ai;
namespace { void require(bool v, const char* m) { if (!v) { std::cerr << "FAIL: " << m << '\n'; std::exit(EXIT_FAILURE); } } }
int main() {
    const NavigationInput seek{{0,0},{0,0},{10,0},NavigationMode::Seek,3,8,0.5,1.0/60.0};
    const auto moving = steer_pedestrian(seek, {});
    require(moving.desired_velocity_x > 0, "seek produces forward intent");
    require(std::hypot(moving.acceleration_x,moving.acceleration_z) <= 8.0+1e-8,
        "steering acceleration is bounded");
    const NavigationInput arrive{{9.8,0},{1,0},{10,0},NavigationMode::Seek,3,8,0.5,1.0/60.0};
    require(steer_pedestrian(arrive, {}).arrived, "arrival radius is respected");
    const std::vector<ObstacleFootprint> obstacles{{{5,0},1,2}};
    require(steer_pedestrian(seek, obstacles).obstacle_avoided, "blocking footprint selects a corner");
    const NavigationInput flee{{0,0},{0,0},{5,0},NavigationMode::Flee,4,8,0.5,1.0/60.0};
    require(steer_pedestrian(flee, {}).desired_velocity_x < 0, "flee moves away from threat");
    const NavigationInput invalid{{NAN,0},{0,0},{1,0},NavigationMode::Seek,3,8,0.5,1.0/60.0};
    const auto safe = steer_pedestrian(invalid, {});
    require(safe.acceleration_x == 0 && safe.acceleration_z == 0, "invalid coordinates are safe");
    std::cout << "All BLACKSTAR Agent B navigation tests passed.\n";
    return EXIT_SUCCESS;
}
