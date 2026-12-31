#pragma once

namespace blackstar {

struct PlayerMotionInput {
    double forward;
    double strafe;
    double move_speed;
    double sprint_multiplier;
    double acceleration;
    double ground_friction;
    double air_control;
    double delta_seconds;
    bool grounded;
    bool sprinting;
};

struct PlayerMotionState {
    double velocity_x;
    double velocity_z;
    double stamina;
};

PlayerMotionState step_player_motion(
    PlayerMotionState state,
    const PlayerMotionInput& input
);

} // namespace blackstar
