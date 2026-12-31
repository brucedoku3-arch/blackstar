#pragma once

namespace blackstar {

struct WorldPoint {
    double x;
    double z;
};

enum class AmbientTimeBand { Afternoon, Sunset, Night };

struct PoliceFootPursuit {
    double velocity_x;
    double velocity_z;
    double speed;
    double distance;
};

AmbientTimeBand get_ambient_time_band(double clock_hours);

PoliceFootPursuit get_police_foot_pursuit(
    WorldPoint officer,
    WorldPoint target,
    double wanted_level,
    double max_distance = 105.0,
    double stop_distance = 2.8,
    bool* pursuing = nullptr
);

double get_traffic_following_speed(
    double cruise_speed,
    double gap,
    double leader_speed = 0.0,
    double minimum_gap = 3.8,
    double time_headway = 1.15
);

} // namespace blackstar
