#include "blackstar/input_bindings.hpp"

#include <cstdlib>
#include <iostream>
#include <string>

using blackstar::InputAction;
using blackstar::InputBindings;

namespace {

void require(bool condition, const std::string& message) {
    if (!condition) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

void test_defaults_are_loaded() {
    const InputBindings bindings;
    require(bindings.get(InputAction::MoveForward) == std::optional<std::string>("KeyW"),
        "W is the default forward key");
    require(bindings.all().size() == blackstar::action_definitions().size(),
        "every catalogue action receives a binding");
}

void test_rebinding_and_reset() {
    InputBindings bindings;
    require(bindings.set(InputAction::MoveForward, std::string("ArrowUp")),
        "a free key can be assigned");
    require(bindings.get(InputAction::MoveForward) == std::optional<std::string>("ArrowUp"),
        "the new key is returned");
    bindings.reset();
    require(bindings.get(InputAction::MoveForward) == std::optional<std::string>("KeyW"),
        "reset restores the default");
}

void test_same_context_conflict_is_rejected() {
    InputBindings bindings;
    require(!bindings.set(InputAction::MoveForward, std::string("KeyS")),
        "forward cannot take the backward key in the same context");
    require(bindings.get(InputAction::MoveForward) == std::optional<std::string>("KeyW"),
        "a rejected assignment does not mutate the old binding");
}

void test_context_specific_overlap_is_allowed() {
    InputBindings bindings;
    require(bindings.set(InputAction::Handbrake, std::string("KeyW")),
        "vehicle and on-foot contexts may intentionally share a key");
}

void test_global_binding_conflicts_with_gameplay_contexts() {
    InputBindings bindings;
    require(!bindings.set(InputAction::Interact, std::string("AltLeft")),
        "a global action cannot reuse a key assigned to an on-foot action");
}

void test_unbinding_is_supported() {
    InputBindings bindings;
    require(bindings.set(InputAction::Jump, std::nullopt), "an action can be unbound");
    require(!bindings.get(InputAction::Jump).has_value(), "unbound action returns no key");
}

} // namespace

int main() {
    test_defaults_are_loaded();
    test_rebinding_and_reset();
    test_same_context_conflict_is_rejected();
    test_context_specific_overlap_is_allowed();
    test_global_binding_conflicts_with_gameplay_contexts();
    test_unbinding_is_supported();
    std::cout << "All BLACKSTAR native-core tests passed.\n";
    return EXIT_SUCCESS;
}
