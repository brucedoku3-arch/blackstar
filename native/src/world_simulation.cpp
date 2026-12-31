#include "blackstar/world_simulation.hpp"

#include <algorithm>
#include <cmath>

namespace blackstar {

AmbientTimeBand get_ambient_time_band(double clock_hours) {
    const double hour = std::isfinite(clock_hours)
        ? std::fmod(std::fmod(clock_hours, 24.0) + 24.0, 24.0)
        : 17.5;
    if (hour >= 20.0 || hour < 6.0) {
        return AmbientTimeBand::Night;
    }
    if (hour >= 16.0) {
        return AmbientTimeBand::Sunset;
    }
    return AmbientTimeBand::Afternoon;
}

PoliceFootPursuit get_police_foot_pursuit(
    WorldPoint officer,
    WorldPoint target,
    double wanted_level,
    double max_distance,
    double stop_distance,
    bool* pursuing
) {
    if (pursuing != nullptr) {
        *pursuing = false;
    }

    if (!std::isfinite(officer.x) || !std::isfinite(officer.z) ||
        !std::isfinite(target.x) || !std::isfinite(target.z) ||
        !std::isfinite(wanted_level) || wanted_level <= 0.0 ||
        !std::isfinite(max_distance) || max_distance <= 0.0 ||
        !std::isfinite(stop_distance) || stop_distance < 0.0) {
        return {0.0, 0.0, 0.0, 0.0};
    }

    const double dx = target.x - officer.x;
    const double dz = target.z - officer.z;
    const double distance = std::hypot(dx, dz);
    if (!std::isfinite(distance) || distance <= stop_distance || distance >= max_distance) {
        return {0.0, 0.0, 0.0, distance};
    }

    const double level = std::max(1.0, std::min(6.0, std::floor(wanted_level)));
    const double speed = std::min(8.0, 5.8 + level * 0.38);
    if (pursuing != nullptr) {
        *pursuing = true;
    }
    return {(dx / distance) * speed, (dz / distance) * speed, speed, distance};
}

double get_traffic_following_speed(
    double cruise_speed,
    double gap,
    double leader_speed,
    double minimum_gap,
    double time_headway
) {
    if (!std::isfinite(cruise_speed) || cruise_speed <= 0.0 ||
        std::isnan(gap) || gap == -INFINITY || !std::isfinite(leader_speed) ||
        !std::isfinite(minimum_gap) || minimum_gap < 0.0 ||
        !std::isfinite(time_headway) || time_headway <= 0.0) {
        return 0.0;
    }

    const double safe_leader_speed = std::max(0.0, leader_speed);
    const double available_gap = std::max(0.0, gap - minimum_gap);
    return std::max(0.0, std::min(
        cruise_speed,
        safe_leader_speed + available_gap / time_headway
    ));
}

} // namespace blackstar
