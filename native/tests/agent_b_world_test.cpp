#include "world/simulation_lod.hpp"

#include <cstdlib>
#include <iostream>
#include <limits>

using namespace blackstar::world;

namespace {
void require(bool value, const char* message) {
    if (!value) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}
}

int main() {
    const auto nearby = choose_simulation_lod(
        {40.0, SimulationTier::Dormant, false, false});
    require(nearby.tier == SimulationTier::Full && nearby.update_physics,
        "nearby actors receive full simulation");

    const auto full_hysteresis = choose_simulation_lod(
        {90.0, SimulationTier::Full, false, false});
    require(full_hysteresis.tier == SimulationTier::Full,
        "full tier has a downshift hysteresis band");

    const auto full_downshift = choose_simulation_lod(
        {120.0, SimulationTier::Full, false, false});
    require(full_downshift.tier == SimulationTier::Reduced,
        "distant full-tier actors downshift to reduced simulation");

    const auto reduced_upgrade = choose_simulation_lod(
        {60.0, SimulationTier::Reduced, false, false});
    require(reduced_upgrade.tier == SimulationTier::Full,
        "reduced actors upgrade when they return close");

    const auto reduced = choose_simulation_lod(
        {150.0, SimulationTier::Dormant, false, false});
    require(reduced.tier == SimulationTier::Reduced &&
        reduced.update_ai && !reduced.update_physics,
        "mid-distance actors receive reduced AI-only updates");

    const auto dormant = choose_simulation_lod(
        {300.0, SimulationTier::Reduced, false, false});
    require(dormant.tier == SimulationTier::Dormant && !dormant.update_ai,
        "distant actors become dormant");

    const auto mission = choose_simulation_lod(
        {500.0, SimulationTier::Dormant, false, true});
    require(mission.tier == SimulationTier::Full,
        "mission-relevant actors remain fully simulated at distance");

    const auto focused = choose_simulation_lod(
        {500.0, SimulationTier::Dormant, true, false});
    require(focused.tier == SimulationTier::Full,
        "player-focused actors remain fully simulated at distance");

    const auto invalid = choose_simulation_lod(
        {std::numeric_limits<double>::quiet_NaN(), SimulationTier::Full, false, false});
    require(invalid.tier == SimulationTier::Dormant && !invalid.update_ai,
        "invalid distance returns a safe dormant result");

    std::cout << "All BLACKSTAR Agent B world tests passed.\n";
    return EXIT_SUCCESS;
}
