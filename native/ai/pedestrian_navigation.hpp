#pragma once
#include <vector>
namespace blackstar::ai {
struct Vec2 { double x; double z; };
struct ObstacleFootprint { Vec2 center; double half_width; double half_depth; };
enum class NavigationMode { Hold, Seek, Flee, ReturnToRoute };
struct NavigationInput {
    Vec2 position; Vec2 velocity; Vec2 target; NavigationMode mode;
    double max_speed; double max_acceleration; double arrival_radius; double delta_seconds;
};
struct NavigationOutput {
    double desired_velocity_x; double desired_velocity_z;
    double acceleration_x; double acceleration_z; double heading_radians;
    bool arrived; bool obstacle_avoided;
};
// Deterministic steering intent only; the host owns route choice, collision and animation.
NavigationOutput steer_pedestrian(const NavigationInput& input,
    const std::vector<ObstacleFootprint>& obstacles);
} // namespace blackstar::ai
