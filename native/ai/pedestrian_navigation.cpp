#include "pedestrian_navigation.hpp"

#include <algorithm>
#include <cmath>
#include <limits>

namespace blackstar::ai {
namespace {

bool finite(Vec2 value) {
    return std::isfinite(value.x) && std::isfinite(value.z);
}

bool valid_obstacle(const ObstacleFootprint& obstacle) {
    return finite(obstacle.center) &&
        std::isfinite(obstacle.half_width) &&
        std::isfinite(obstacle.half_depth) &&
        obstacle.half_width > 0.0 &&
        obstacle.half_depth > 0.0;
}

double clamp(double value, double low, double high) {
    return std::max(low, std::min(high, value));
}

double segment_aabb_entry_fraction(
    Vec2 from,
    Vec2 to,
    double min_x,
    double max_x,
    double min_z,
    double max_z
) {
    const double dx = to.x - from.x;
    const double dz = to.z - from.z;
    double entry = 0.0;
    double exit = 1.0;

    const auto clip_axis = [&entry, &exit](
        double origin, double delta, double minimum, double maximum
    ) {
        if (std::abs(delta) < 1e-8) {
            return origin > minimum + 1e-7 && origin < maximum - 1e-7;
        }
        const double first = (minimum - origin) / delta;
        const double second = (maximum - origin) / delta;
        entry = std::max(entry, std::min(first, second));
        exit = std::min(exit, std::max(first, second));
        return entry <= exit;
    };

    if (!clip_axis(from.x, dx, min_x, max_x) ||
        !clip_axis(from.z, dz, min_z, max_z)) {
        return std::numeric_limits<double>::infinity();
    }
    if (exit < 0.0 || entry > 1.0) {
        return std::numeric_limits<double>::infinity();
    }

    const double clipped_entry = std::max(0.0, entry);
    // A single-point corner touch is not a blocked path.
    if (exit - clipped_entry <= 1e-8) {
        return std::numeric_limits<double>::infinity();
    }
    return clipped_entry;
}

bool is_inside_footprint(Vec2 point, const ObstacleFootprint& obstacle, double margin) {
    return std::abs(point.x - obstacle.center.x) < obstacle.half_width + margin &&
        std::abs(point.z - obstacle.center.z) < obstacle.half_depth + margin;
}

bool find_safe_waypoint(
    Vec2 from,
    Vec2 target,
    const std::vector<ObstacleFootprint>& obstacles,
    double margin,
    Vec2* waypoint
) {
    double first_entry = std::numeric_limits<double>::infinity();
    std::size_t blocking_index = obstacles.size();

    for (std::size_t index = 0; index < obstacles.size(); ++index) {
        const auto& obstacle = obstacles[index];
        if (!valid_obstacle(obstacle)) {
            continue;
        }
        const double entry = segment_aabb_entry_fraction(
            from,
            target,
            obstacle.center.x - obstacle.half_width - margin,
            obstacle.center.x + obstacle.half_width + margin,
            obstacle.center.z - obstacle.half_depth - margin,
            obstacle.center.z + obstacle.half_depth + margin
        );
        if (entry < first_entry) {
            first_entry = entry;
            blocking_index = index;
        }
    }

    if (blocking_index == obstacles.size()) {
        return false;
    }

    const auto& blocking = obstacles[blocking_index];
    const double half_x = blocking.half_width + margin;
    const double half_z = blocking.half_depth + margin;
    const Vec2 candidates[] = {
        {blocking.center.x - half_x, blocking.center.z - half_z},
        {blocking.center.x + half_x, blocking.center.z - half_z},
        {blocking.center.x + half_x, blocking.center.z + half_z},
        {blocking.center.x - half_x, blocking.center.z + half_z}
    };
    const bool start_inside =
        std::abs(from.x - blocking.center.x) <= half_x + 1e-6 &&
        std::abs(from.z - blocking.center.z) <= half_z + 1e-6;

    double best_cost = std::numeric_limits<double>::infinity();
    bool found = false;
    for (const auto& candidate : candidates) {
        if (std::hypot(candidate.x - from.x, candidate.z - from.z) < 1.25) {
            continue;
        }

        bool blocked_by_other = false;
        for (std::size_t index = 0; index < obstacles.size(); ++index) {
            if (index == blocking_index || !valid_obstacle(obstacles[index])) {
                continue;
            }
            const auto& other = obstacles[index];
            if (is_inside_footprint(candidate, other, margin) ||
                std::isfinite(segment_aabb_entry_fraction(
                    from,
                    candidate,
                    other.center.x - other.half_width - margin,
                    other.center.x + other.half_width + margin,
                    other.center.z - other.half_depth - margin,
                    other.center.z + other.half_depth + margin
                ))) {
                blocked_by_other = true;
                break;
            }
        }
        if (blocked_by_other) {
            continue;
        }

        if (!start_inside && std::isfinite(segment_aabb_entry_fraction(
            from,
            candidate,
            blocking.center.x - half_x,
            blocking.center.x + half_x,
            blocking.center.z - half_z,
            blocking.center.z + half_z
        ))) {
            continue;
        }

        const double cost =
            std::hypot(candidate.x - from.x, candidate.z - from.z) +
            std::hypot(target.x - candidate.x, target.z - candidate.z);
        if (cost < best_cost) {
            *waypoint = candidate;
            best_cost = cost;
            found = true;
        }
    }
    return found;
}

void brake_to_rest(const NavigationInput& input, NavigationOutput* output) {
    const double speed = std::hypot(input.velocity.x, input.velocity.z);
    if (speed > 1e-8 && input.max_acceleration > 0.0) {
        const double deceleration = std::min(speed, input.max_acceleration * input.delta_seconds);
        output->acceleration_x = -input.velocity.x / speed * deceleration / input.delta_seconds;
        output->acceleration_z = -input.velocity.z / speed * deceleration / input.delta_seconds;
    }
    output->heading_radians = speed > 1e-8
        ? std::atan2(input.velocity.x, input.velocity.z)
        : 0.0;
}

} // namespace

NavigationOutput steer_pedestrian(
    const NavigationInput& input,
    const std::vector<ObstacleFootprint>& obstacles
) {
    NavigationOutput output{0.0, 0.0, 0.0, 0.0, 0.0, false, false};
    if (!finite(input.position) || !finite(input.velocity) || !finite(input.target) ||
        !std::isfinite(input.max_speed) || input.max_speed < 0.0 ||
        !std::isfinite(input.max_acceleration) || input.max_acceleration < 0.0 ||
        !std::isfinite(input.arrival_radius) || input.arrival_radius < 0.0 ||
        !std::isfinite(input.delta_seconds) || input.delta_seconds < 1e-9) {
        return output;
    }

    if (input.mode == NavigationMode::Hold) {
        output.arrived = true;
        brake_to_rest(input, &output);
        return output;
    }

    Vec2 target = input.target;
    double dx = target.x - input.position.x;
    double dz = target.z - input.position.z;
    double distance = std::hypot(dx, dz);

    if (input.mode == NavigationMode::Flee) {
        dx = input.position.x - target.x;
        dz = input.position.z - target.z;
        distance = std::hypot(dx, dz);
        const double escape_distance = std::max(8.0, input.max_speed * 2.0);
        if (distance > 1e-8) {
            target = {
                input.position.x + dx / distance * escape_distance,
                input.position.z + dz / distance * escape_distance
            };
        } else {
            // No geometric direction exists at the exact threat position.
            // A fixed +X escape keeps the decision deterministic across runs.
            target = {input.position.x + escape_distance, input.position.z};
        }
    } else if (distance <= input.arrival_radius) {
        output.arrived = true;
        brake_to_rest(input, &output);
        return output;
    }

    constexpr double obstacle_margin = 0.85;
    Vec2 waypoint{};
    if (find_safe_waypoint(input.position, target, obstacles, obstacle_margin, &waypoint)) {
        target = waypoint;
        output.obstacle_avoided = true;
    } else {
        // If the direct path is blocked and every corner is unsafe, do not
        // produce movement intent that would push the actor through a building.
        bool direct_path_blocked = false;
        for (const auto& obstacle : obstacles) {
            if (!valid_obstacle(obstacle)) {
                continue;
            }
            if (std::isfinite(segment_aabb_entry_fraction(
                input.position,
                target,
                obstacle.center.x - obstacle.half_width - obstacle_margin,
                obstacle.center.x + obstacle.half_width + obstacle_margin,
                obstacle.center.z - obstacle.half_depth - obstacle_margin,
                obstacle.center.z + obstacle.half_depth + obstacle_margin
            ))) {
                direct_path_blocked = true;
                break;
            }
        }
        if (direct_path_blocked) {
            brake_to_rest(input, &output);
            return output;
        }
    }

    dx = target.x - input.position.x;
    dz = target.z - input.position.z;
    distance = std::hypot(dx, dz);
    if (distance <= 1e-8 || input.max_speed <= 0.0) {
        output.arrived = distance <= input.arrival_radius;
        return output;
    }

    const double arrival_scale = input.arrival_radius > 0.0
        ? clamp(distance / std::max(input.arrival_radius * 2.0, 1e-6), 0.18, 1.0)
        : 1.0;
    const double desired_speed = input.max_speed * arrival_scale;
    output.desired_velocity_x = dx / distance * desired_speed;
    output.desired_velocity_z = dz / distance * desired_speed;
    output.heading_radians = std::atan2(dx, dz);

    const double acceleration_x = output.desired_velocity_x - input.velocity.x;
    const double acceleration_z = output.desired_velocity_z - input.velocity.z;
    const double required_acceleration =
        std::hypot(acceleration_x, acceleration_z) / input.delta_seconds;
    const double acceleration_scale =
        required_acceleration > input.max_acceleration && required_acceleration > 1e-8
        ? input.max_acceleration / required_acceleration
        : 1.0;
    output.acceleration_x = acceleration_x / input.delta_seconds * acceleration_scale;
    output.acceleration_z = acceleration_z / input.delta_seconds * acceleration_scale;
    return output;
}

} // namespace blackstar::ai
