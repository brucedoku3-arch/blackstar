#include "blackstar/pedestrian_behavior.hpp"

#include <cmath>

namespace blackstar {
namespace {

double finite_seed(double seed) {
    if (!std::isfinite(seed)) {
        return 0.0;
    }
    // All downstream remainder divisors divide 33000, so reducing the seed
    // modulo 33 before scaling preserves ordinary results without overflow.
    return std::trunc(std::fmod(std::abs(seed), 33.0) * 1000.0);
}

double positive_remainder(double value, double divisor) {
    return std::fmod(value, divisor);
}

} // namespace

PedestrianThreatResponse get_pedestrian_threat_response(
    PedestrianReactionRole role,
    PedestrianThreatKind threat,
    double seed
) {
    const double stable_seed = finite_seed(seed);

    if (role == PedestrianReactionRole::Cop) {
        return {
            PedestrianReactionState::IdleChat,
            threat == PedestrianThreatKind::Carjack ? 2.8 : 3.2
        };
    }

    if (role == PedestrianReactionRole::Gang && threat != PedestrianThreatKind::Carjack) {
        return {
            PedestrianReactionState::FightBack,
            9.5 + positive_remainder(stable_seed, 250.0) / 100.0
        };
    }

    if (threat == PedestrianThreatKind::AimedAt) {
        return {
            role == PedestrianReactionRole::Gang
                ? PedestrianReactionState::FightBack
                : PedestrianReactionState::Cower,
            5.5 + positive_remainder(stable_seed, 200.0) / 100.0
        };
    }

    if (role == PedestrianReactionRole::Vendor &&
        threat != PedestrianThreatKind::Carjack &&
        positive_remainder(stable_seed, 100.0) < 62.0) {
        return {
            PedestrianReactionState::Cower,
            4.8 + positive_remainder(stable_seed, 220.0) / 100.0
        };
    }

    return {
        PedestrianReactionState::FleePanic,
        5.5 + positive_remainder(stable_seed, 300.0) / 100.0
    };
}

bool is_pedestrian_aimed_at(
    Vector3 origin,
    Vector3 target,
    Vector3 direction,
    double max_distance,
    double minimum_dot
) {
    if (!std::isfinite(origin.x) || !std::isfinite(origin.y) || !std::isfinite(origin.z) ||
        !std::isfinite(target.x) || !std::isfinite(target.y) || !std::isfinite(target.z) ||
        !std::isfinite(direction.x) || !std::isfinite(direction.y) || !std::isfinite(direction.z) ||
        !std::isfinite(max_distance) || max_distance < 0.0 ||
        !std::isfinite(minimum_dot) || minimum_dot < -1.0 || minimum_dot > 1.0) {
        return false;
    }

    const double dx = target.x - origin.x;
    const double dy = target.y - origin.y;
    const double dz = target.z - origin.z;
    const double distance = std::hypot(dx, dy, dz);
    const double direction_length = std::hypot(direction.x, direction.y, direction.z);

    if (distance <= 0.001 || distance > max_distance || direction_length <= 0.001) {
        return false;
    }

    const double dot = (dx * direction.x + dy * direction.y + dz * direction.z) /
        (distance * direction_length);
    return dot >= minimum_dot;
}

} // namespace blackstar
