#include "simulation_lod.hpp"
#include <cmath>
namespace blackstar::world {
SimulationLodOutput choose_simulation_lod(const SimulationLodInput& in) {
    if (in.player_focused || in.mission_relevant)
        return {SimulationTier::Full, 1.0 / 60.0, true, true, true, true};
    if (!std::isfinite(in.distance_to_player) || in.distance_to_player < 0)
        return {SimulationTier::Dormant, 1.0, false, false, false, false};
    SimulationTier tier = SimulationTier::Dormant;
    switch (in.previous_tier) {
        case SimulationTier::Full:
            tier = in.distance_to_player <= 95 ? SimulationTier::Full
                : (in.distance_to_player <= 240 ? SimulationTier::Reduced : SimulationTier::Dormant);
            break;
        case SimulationTier::Reduced:
            tier = in.distance_to_player < 70 ? SimulationTier::Full
                : (in.distance_to_player <= 240 ? SimulationTier::Reduced : SimulationTier::Dormant);
            break;
        case SimulationTier::Dormant:
            tier = in.distance_to_player < 70 ? SimulationTier::Full
                : (in.distance_to_player < 200 ? SimulationTier::Reduced : SimulationTier::Dormant);
            break;
    }
    if (tier == SimulationTier::Full)
        return {tier, 1.0 / 30.0, true, true, true, true};
    if (tier == SimulationTier::Reduced)
        return {tier, 0.20, true, false, false, false};
    return {SimulationTier::Dormant, 1.0, false, false, false, false};
}
} // namespace blackstar::world
