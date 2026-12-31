#include "world/simulation_lod.hpp"
#include <cstdlib>
#include <iostream>
using namespace blackstar::world;
namespace { void require(bool v, const char* m) { if (!v) { std::cerr << "FAIL: " << m << '\n'; std::exit(EXIT_FAILURE); } } }
int main() {
    const auto nearby = choose_simulation_lod({40,SimulationTier::Dormant,false,false});
    require(nearby.tier == SimulationTier::Full && nearby.update_physics, "nearby actor gets full simulation");
    const auto hysteresis = choose_simulation_lod({90,SimulationTier::Full,false,false});
    require(hysteresis.tier == SimulationTier::Full, "full tier has downshift hysteresis");
    const auto reduced = choose_simulation_lod({150,SimulationTier::Dormant,false,false});
    require(reduced.tier == SimulationTier::Reduced && reduced.update_ai && !reduced.update_physics,
        "mid-distance actor gets reduced AI-only updates");
    const auto dormant = choose_simulation_lod({300,SimulationTier::Reduced,false,false});
    require(dormant.tier == SimulationTier::Dormant && !dormant.update_ai, "distant actor becomes dormant");
    const auto mission = choose_simulation_lod({500,SimulationTier::Dormant,false,true});
    require(mission.tier == SimulationTier::Full, "mission actor remains fully simulated");
    std::cout << "All BLACKSTAR Agent B world tests passed.\n";
    return EXIT_SUCCESS;
}
