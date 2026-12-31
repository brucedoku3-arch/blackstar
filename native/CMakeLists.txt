cmake_minimum_required(VERSION 3.20)
project(blackstar_native_core VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(blackstar_core STATIC
  src/c_api.cpp
  src/input_bindings.cpp
  src/pedestrian_behavior.cpp
  src/world_simulation.cpp
)
target_include_directories(blackstar_core PUBLIC include)
target_compile_features(blackstar_core PUBLIC cxx_std_17)

if(MSVC)
  target_compile_options(blackstar_core PRIVATE /W4 /permissive-)
else()
  target_compile_options(blackstar_core PRIVATE -Wall -Wextra -Wpedantic -Werror)
endif()

include(CTest)
if(BUILD_TESTING)
  add_executable(blackstar_input_bindings_tests tests/input_bindings_test.cpp)
  target_link_libraries(blackstar_input_bindings_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_input_bindings_tests COMMAND blackstar_input_bindings_tests)

  add_executable(blackstar_pedestrian_behavior_tests tests/pedestrian_behavior_test.cpp)
  target_link_libraries(blackstar_pedestrian_behavior_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_pedestrian_behavior_tests COMMAND blackstar_pedestrian_behavior_tests)

  add_executable(blackstar_world_simulation_tests tests/world_simulation_test.cpp)
  target_link_libraries(blackstar_world_simulation_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_world_simulation_tests COMMAND blackstar_world_simulation_tests)

  add_executable(blackstar_c_api_tests tests/c_api_test.cpp)
  target_link_libraries(blackstar_c_api_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_c_api_tests COMMAND blackstar_c_api_tests)
endif()
