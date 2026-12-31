#pragma once

namespace blackstar {

enum class PedestrianThreatKind { Gunshot, Assault, Carjack, AimedAt };
enum class PedestrianReactionState { FleePanic, Cower, FightBack, IdleChat };
enum class PedestrianReactionRole { Civilian, Vendor, Gang, Cop };

struct PedestrianThreatResponse {
    PedestrianReactionState state;
    double duration_seconds;
};

struct Vector3 {
    double x;
    double y;
    double z;
};

// Deterministic decision layer. The game runtime remains responsible for
// navigation, animation, damage and physics.
PedestrianThreatResponse get_pedestrian_threat_response(
    PedestrianReactionRole role,
    PedestrianThreatKind threat,
    double seed
);

bool is_pedestrian_aimed_at(
    Vector3 origin,
    Vector3 target,
    Vector3 direction,
    double max_distance = 30.0,
    double minimum_dot = 0.992
);

} // namespace blackstar
