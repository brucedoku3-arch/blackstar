#include "pedestrian_navigation.hpp"
#include <algorithm>
#include <cmath>
#include <limits>
namespace blackstar::ai {
namespace {
bool finite(Vec2 v) { return std::isfinite(v.x) && std::isfinite(v.z); }
double clamp(double v, double lo, double hi) { return std::max(lo, std::min(hi, v)); }
bool segment_hits_box(Vec2 from, Vec2 to, double min_x, double max_x, double min_z, double max_z) {
    const double dx = to.x - from.x, dz = to.z - from.z;
    double enter = 0.0, leave = 1.0;
    const auto clip = [&enter, &leave](double origin, double delta, double low, double high) {
        if (std::abs(delta) < 1e-9) return origin > low + 1e-7 && origin < high - 1e-7;
        const double a = (low - origin) / delta, b = (high - origin) / delta;
        enter = std::max(enter, std::min(a, b));
        leave = std::min(leave, std::max(a, b));
        return enter <= leave;
    };
    if (!clip(from.x, dx, min_x, max_x) || !clip(from.z, dz, min_z, max_z)) return false;
    return leave >= 0.0 && enter <= 1.0 && leave - std::max(0.0, enter) > 1e-8;
}
Vec2 choose_waypoint(Vec2 from, Vec2 target, const ObstacleFootprint& obstacle,
                     double margin, bool* found) {
    const double hx = obstacle.half_width + margin, hz = obstacle.half_depth + margin;
    const Vec2 candidates[] = {
        {obstacle.center.x - hx, obstacle.center.z - hz},
        {obstacle.center.x + hx, obstacle.center.z - hz},
        {obstacle.center.x + hx, obstacle.center.z + hz},
        {obstacle.center.x - hx, obstacle.center.z + hz}
    };
    Vec2 best{target.x, target.z};
    double best_cost = std::numeric_limits<double>::infinity();
    *found = false;
    for (const auto& candidate : candidates) {
        const double first = std::hypot(candidate.x - from.x, candidate.z - from.z);
        if (first < 0.75) continue;
        const double cost = first + std::hypot(target.x - candidate.x, target.z - candidate.z);
        if (cost < best_cost) { best = candidate; best_cost = cost; *found = true; }
    }
    return best;
}
} // namespace
NavigationOutput steer_pedestrian(const NavigationInput& input,
                                  const std::vector<ObstacleFootprint>& obstacles) {
    NavigationOutput out{0, 0, 0, 0, 0, false, false};
    if (!finite(input.position) || !finite(input.velocity) || !finite(input.target) ||
        !std::isfinite(input.max_speed) || input.max_speed < 0 ||
        !std::isfinite(input.max_acceleration) || input.max_acceleration < 0 ||
        !std::isfinite(input.arrival_radius) || input.arrival_radius < 0 ||
        !std::isfinite(input.delta_seconds) || input.delta_seconds <= 0) return out;

    if (input.mode == NavigationMode::Hold) {
        const double speed = std::hypot(input.velocity.x, input.velocity.z);
        if (speed > 1e-8 && input.max_acceleration > 0) {
            const double decel = std::min(speed, input.max_acceleration * input.delta_seconds);
            out.acceleration_x = -input.velocity.x / speed * decel / input.delta_seconds;
            out.acceleration_z = -input.velocity.z / speed * decel / input.delta_seconds;
        }
        out.arrived = true;
        out.heading_radians = speed > 1e-8 ? std::atan2(input.velocity.x, input.velocity.z) : 0;
        return out;
    }

    Vec2 target = input.target;
    double dx = target.x - input.position.x, dz = target.z - input.position.z;
    double distance = std::hypot(dx, dz);
    if (input.mode == NavigationMode::Flee) {
        dx = input.position.x - target.x; dz = input.position.z - target.z;
        distance = std::hypot(dx, dz);
        if (distance > 1e-8) {
            const double escape = std::max(8.0, input.max_speed * 2.0);
            target = {input.position.x + dx / distance * escape,
                      input.position.z + dz / distance * escape};
        }
    } else if (distance <= input.arrival_radius) {
        out.arrived = true;
        const double speed = std::hypot(input.velocity.x, input.velocity.z);
        if (speed > 1e-8 && input.max_acceleration > 0) {
            const double decel = std::min(speed, input.max_acceleration * input.delta_seconds);
            out.acceleration_x = -input.velocity.x / speed * decel / input.delta_seconds;
            out.acceleration_z = -input.velocity.z / speed * decel / input.delta_seconds;
        }
        out.heading_radians = speed > 1e-8 ? std::atan2(input.velocity.x, input.velocity.z) : 0;
        return out;
    }

    double nearest = std::numeric_limits<double>::infinity();
    const ObstacleFootprint* blocking = nullptr;
    for (const auto& obstacle : obstacles) {
        if (!finite(obstacle.center) || !std::isfinite(obstacle.half_width) ||
            !std::isfinite(obstacle.half_depth) || obstacle.half_width <= 0 ||
            obstacle.half_depth <= 0) continue;
        constexpr double margin = 0.85;
        if (segment_hits_box(input.position, target,
            obstacle.center.x - obstacle.half_width - margin,
            obstacle.center.x + obstacle.half_width + margin,
            obstacle.center.z - obstacle.half_depth - margin,
            obstacle.center.z + obstacle.half_depth + margin)) {
            const double d = std::hypot(obstacle.center.x - input.position.x,
                                        obstacle.center.z - input.position.z);
            if (d < nearest) { nearest = d; blocking = &obstacle; }
        }
    }
    if (blocking) {
        bool found = false;
        const Vec2 waypoint = choose_waypoint(input.position, target, *blocking, 0.85, &found);
        if (found) { target = waypoint; out.obstacle_avoided = true; }
    }

    dx = target.x - input.position.x; dz = target.z - input.position.z;
    distance = std::hypot(dx, dz);
    if (distance <= 1e-8 || input.max_speed <= 0) {
        out.arrived = distance <= input.arrival_radius;
        return out;
    }
    const double arrival_scale = input.arrival_radius > 0
        ? clamp(distance / std::max(input.arrival_radius * 2.0, 1e-6), 0.18, 1.0) : 1.0;
    const double desired_speed = input.max_speed * arrival_scale;
    out.desired_velocity_x = dx / distance * desired_speed;
    out.desired_velocity_z = dz / distance * desired_speed;
    out.heading_radians = std::atan2(dx, dz);
    const double ax = out.desired_velocity_x - input.velocity.x;
    const double az = out.desired_velocity_z - input.velocity.z;
    const double needed = std::hypot(ax, az) / input.delta_seconds;
    const double scale = needed > input.max_acceleration && needed > 1e-8
        ? input.max_acceleration / needed : 1.0;
    out.acceleration_x = ax / input.delta_seconds * scale;
    out.acceleration_z = az / input.delta_seconds * scale;
    return out;
}
} // namespace blackstar::ai
