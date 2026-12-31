#pragma once
namespace blackstar::world {
enum class SimulationTier { Full, Reduced, Dormant };
struct SimulationLodInput {
    double distance_to_player; SimulationTier previous_tier;
    bool player_focused; bool mission_relevant;
};
struct SimulationLodOutput {
    SimulationTier tier; double tick_interval_seconds;
    bool update_ai; bool update_physics; bool update_animation; bool update_audio;
};
// Hysteretic distance LOD; mission-relevant and player-focused actors stay Full.
SimulationLodOutput choose_simulation_lod(const SimulationLodInput& input);
} // namespace blackstar::world
