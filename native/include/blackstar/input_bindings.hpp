#pragma once

#include <optional>
#include <string>
#include <vector>

namespace blackstar {

enum class InputContext {
    Global,
    OnFoot,
    Vehicle
};

enum class InputAction {
    MoveForward,
    MoveBackward,
    MoveLeft,
    MoveRight,
    Sprint,
    Jump,
    Interact,
    Aim,
    Fire,
    EnterExitVehicle,
    Handbrake,
    Pause,
    OpenMap
};

struct ActionDefinition {
    InputAction action;
    const char* id;
    const char* label;
    InputContext context;
    const char* default_code;
};

struct InputBinding {
    InputAction action;
    std::optional<std::string> code;
};

struct BindingConflict {
    InputAction existing_action;
    InputAction requested_action;
    std::string code;
    InputContext context;
};

// Stable action catalogue. IDs are intended to remain stable across the UI,
// save files, and the native runtime.
const std::vector<ActionDefinition>& action_definitions();

class InputBindings {
public:
    InputBindings();

    const std::vector<InputBinding>& all() const noexcept;
    std::optional<std::string> get(InputAction action) const;

    // Returns false without changing state when another action in the same
    // context already owns the requested physical key.
    bool set(InputAction action, std::optional<std::string> code);
    void reset();

    std::optional<BindingConflict> conflict(
        InputAction action,
        const std::optional<std::string>& code
    ) const;

private:
    std::vector<InputBinding> bindings_;
};

} // namespace blackstar
