#include "blackstar/input_bindings.hpp"

#include <algorithm>
#include <utility>

namespace blackstar {
namespace {

const std::vector<ActionDefinition> kActions = {
    {InputAction::MoveForward, "move_forward", "Move forward", InputContext::OnFoot, "KeyW"},
    {InputAction::MoveBackward, "move_backward", "Move backward", InputContext::OnFoot, "KeyS"},
    {InputAction::MoveLeft, "move_left", "Move left", InputContext::OnFoot, "KeyA"},
    {InputAction::MoveRight, "move_right", "Move right", InputContext::OnFoot, "KeyD"},
    {InputAction::Sprint, "sprint", "Sprint", InputContext::OnFoot, "ShiftLeft"},
    {InputAction::Jump, "jump", "Jump", InputContext::OnFoot, "Space"},
    {InputAction::Interact, "interact", "Interact", InputContext::Global, "KeyF"},
    {InputAction::Aim, "aim", "Aim", InputContext::OnFoot, "AltLeft"},
    {InputAction::Fire, "fire", "Fire", InputContext::OnFoot, "KeyJ"},
    {InputAction::EnterExitVehicle, "enter_exit_vehicle", "Enter / exit vehicle", InputContext::Global, "KeyE"},
    {InputAction::Handbrake, "handbrake", "Handbrake", InputContext::Vehicle, "Space"},
    {InputAction::Pause, "pause", "Pause", InputContext::Global, "Escape"},
    {InputAction::OpenMap, "open_map", "Open map", InputContext::Global, "KeyM"}
};

const ActionDefinition* definition_for(InputAction action) {
    const auto found = std::find_if(kActions.begin(), kActions.end(),
        [action](const ActionDefinition& definition) {
            return definition.action == action;
        });
    return found == kActions.end() ? nullptr : &*found;
}

bool contexts_conflict(InputContext first, InputContext second) {
    return first == InputContext::Global ||
        second == InputContext::Global ||
        first == second;
}

} // namespace

const std::vector<ActionDefinition>& action_definitions() {
    return kActions;
}

InputBindings::InputBindings() {
    reset();
}

const std::vector<InputBinding>& InputBindings::all() const noexcept {
    return bindings_;
}

std::optional<std::string> InputBindings::get(InputAction action) const {
    const auto found = std::find_if(bindings_.begin(), bindings_.end(),
        [action](const InputBinding& binding) {
            return binding.action == action;
        });
    return found == bindings_.end() ? std::nullopt : found->code;
}

std::optional<BindingConflict> InputBindings::conflict(
    InputAction action,
    const std::optional<std::string>& code
) const {
    if (!code || code->empty()) {
        return std::nullopt;
    }

    const auto* requested = definition_for(action);
    if (requested == nullptr) {
        return std::nullopt;
    }

    for (const auto& binding : bindings_) {
        if (binding.action == action || binding.code != code) {
            continue;
        }

        const auto* existing = definition_for(binding.action);
        if (existing != nullptr &&
            contexts_conflict(existing->context, requested->context)) {
            return BindingConflict{
                binding.action,
                action,
                *code,
                requested->context
            };
        }
    }

    return std::nullopt;
}

bool InputBindings::set(InputAction action, std::optional<std::string> code) {
    if (definition_for(action) == nullptr) {
        return false;
    }

    if (code && code->empty()) {
        code = std::nullopt;
    }

    if (conflict(action, code)) {
        return false;
    }

    const auto found = std::find_if(bindings_.begin(), bindings_.end(),
        [action](const InputBinding& binding) {
            return binding.action == action;
        });

    if (found == bindings_.end()) {
        bindings_.push_back(InputBinding{action, std::move(code)});
    } else {
        found->code = std::move(code);
    }

    return true;
}

void InputBindings::reset() {
    bindings_.clear();
    bindings_.reserve(kActions.size());
    for (const auto& definition : kActions) {
        bindings_.push_back(InputBinding{
            definition.action,
            std::string(definition.default_code)
        });
    }
}

} // namespace blackstar
