#include "blackstar/pedestrian_behavior.hpp"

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

void test_role_aware_responses() {
    const auto civilian = get_pedestrian_threat_response(
        PedestrianReactionRole::Civilian, PedestrianThreatKind::Gunshot, 4.2);
    require(civilian.state == PedestrianReactionState::FleePanic,
        "civilian flees gunfire");

    const auto vendor = get_pedestrian_threat_response(
        PedestrianReactionRole::Vendor, PedestrianThreatKind::Gunshot, 0.0);
    require(vendor.state == PedestrianReactionState::Cower,
        "vendor cowers for a deterministic seed");

    const auto gang = get_pedestrian_threat_response(
        PedestrianReactionRole::Gang, PedestrianThreatKind::Assault, 1.0);
    require(gang.state == PedestrianReactionState::FightBack,
        "gang member retaliates when assaulted");

    const auto cop = get_pedestrian_threat_response(
        PedestrianReactionRole::Cop, PedestrianThreatKind::Gunshot, 1.0);
    require(cop.state == PedestrianReactionState::IdleChat,
        "cop response remains owned by the law-enforcement runtime");
}

void test_seed_is_deterministic_and_duration_is_bounded() {
    const auto first = get_pedestrian_threat_response(
        PedestrianReactionRole::Gang, PedestrianThreatKind::Gunshot, 7.25);
    const auto second = get_pedestrian_threat_response(
        PedestrianReactionRole::Gang, PedestrianThreatKind::Gunshot, 7.25);
    require(first.state == second.state && first.duration_seconds == second.duration_seconds,
        "same seed produces the same response");
    require(first.duration_seconds >= 9.5 && first.duration_seconds < 12.0,
        "gang response duration stays in the expected range");
    const auto huge_seed = get_pedestrian_threat_response(
        PedestrianReactionRole::Gang, PedestrianThreatKind::Gunshot,
        std::numeric_limits<double>::max());
    require(std::isfinite(huge_seed.duration_seconds) &&
        huge_seed.duration_seconds >= 9.5 && huge_seed.duration_seconds < 12.0,
        "maximum finite seed produces a finite bounded response duration");
}

void test_aim_cone_and_invalid_vectors() {
    require(is_pedestrian_aimed_at({0, 0, 0}, {0, 0, -10}, {0, 0, -1}),
        "target directly ahead is inside the aiming cone");
    require(!is_pedestrian_aimed_at({0, 0, 0}, {10, 0, 0}, {0, 0, -1}),
        "target outside the aiming cone is rejected");
    require(!is_pedestrian_aimed_at({0, 0, 0}, {0, 0, -40}, {0, 0, -1}),
        "target beyond max distance is rejected");
    require(!is_pedestrian_aimed_at(
        {0, 0, 0}, {0, 0, -2},
        {std::numeric_limits<double>::quiet_NaN(), 0, 0}),
        "non-finite direction is rejected");
}

} // namespace

int main() {
    test_role_aware_responses();
    test_seed_is_deterministic_and_duration_is_bounded();
    test_aim_cone_and_invalid_vectors();
    std::cout << "All BLACKSTAR pedestrian behavior tests passed.\n";
    return EXIT_SUCCESS;
}
