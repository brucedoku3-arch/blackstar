cmake_minimum_required(VERSION 3.20)
project(blackstar_native_core VERSION 0.2.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(BLACKSTAR_CORE_SOURCES
  src/c_api.cpp
  src/input_bindings.cpp
  src/pedestrian_behavior.cpp
  src/player_motion.cpp
  src/vehicle_motion.cpp
  src/world_simulation.cpp
  ai/pedestrian_navigation.cpp
  traffic/traffic_agent.cpp
  world/simulation_lod.cpp
)

add_library(blackstar_core STATIC ${BLACKSTAR_CORE_SOURCES})
target_include_directories(blackstar_core PUBLIC include PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})
target_compile_features(blackstar_core PUBLIC cxx_std_17)

if(MSVC)
  target_compile_options(blackstar_core PRIVATE /W4 /permissive-)
else()
  target_compile_options(blackstar_core PRIVATE -Wall -Wextra -Wpedantic -Werror)
endif()

# Optional browser/Electron WebAssembly build. Activate Emscripten's SDK and run:
#   emcmake cmake -S native -B native/build-wasm -DBUILD_TESTING=OFF
#   cmake --build native/build-wasm --config Release
# The generated JS/WASM pair is written to public/native and is loaded lazily by
# src/game/nativeCore.ts. Normal Vite builds do not require Emscripten.
if(EMSCRIPTEN)
  file(MAKE_DIRECTORY "${CMAKE_SOURCE_DIR}/../public/native")
  add_executable(blackstar_wasm ${BLACKSTAR_CORE_SOURCES})
  target_include_directories(blackstar_wasm PRIVATE include ${CMAKE_CURRENT_SOURCE_DIR})
  target_compile_features(blackstar_wasm PRIVATE cxx_std_17)
  target_link_options(blackstar_wasm PRIVATE
    "--no-entry"
    "-sMODULARIZE=1"
    "-sEXPORT_ES6=1"
    "-sENVIRONMENT=web,worker,node"
    "-sALLOW_MEMORY_GROWTH=1"
    "-sEXPORTED_FUNCTIONS=[\"_bs_native_api_version\",\"_bs_pedestrian_response_state\",\"_bs_pedestrian_response_duration\",\"_bs_ambient_time_band\",\"_bs_traffic_following_speed\",\"_bs_player_motion_step\",\"_bs_vehicle_motion_step\",\"_bs_traffic_agent_step\",\"_bs_simulation_lod_step\",\"_bs_pedestrian_navigation_step\"]"
    "-sEXPORTED_RUNTIME_METHODS=[\"ccall\",\"stackAlloc\",\"stackRestore\",\"getValue\",\"setValue\"]"
  )
  set_target_properties(blackstar_wasm PROPERTIES
    OUTPUT_NAME "blackstar"
    SUFFIX ".js"
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_SOURCE_DIR}/../public/native"
  )
endif()

include(CTest)
if(BUILD_TESTING)
  add_executable(blackstar_input_bindings_tests tests/input_bindings_test.cpp)
  target_link_libraries(blackstar_input_bindings_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_input_bindings_tests COMMAND blackstar_input_bindings_tests)

  add_executable(blackstar_pedestrian_behavior_tests tests/pedestrian_behavior_test.cpp)
  target_link_libraries(blackstar_pedestrian_behavior_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_pedestrian_behavior_tests COMMAND blackstar_pedestrian_behavior_tests)

  add_executable(blackstar_player_vehicle_tests tests/player_vehicle_test.cpp)
  target_link_libraries(blackstar_player_vehicle_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_player_vehicle_tests COMMAND blackstar_player_vehicle_tests)

  add_executable(blackstar_world_simulation_tests tests/world_simulation_test.cpp)
  target_link_libraries(blackstar_world_simulation_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_world_simulation_tests COMMAND blackstar_world_simulation_tests)

  add_executable(blackstar_c_api_tests tests/c_api_test.cpp)
  target_link_libraries(blackstar_c_api_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_c_api_tests COMMAND blackstar_c_api_tests)

  add_executable(blackstar_agent_b_navigation_tests tests/agent_b_navigation_test.cpp)
  target_include_directories(blackstar_agent_b_navigation_tests PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})
  target_link_libraries(blackstar_agent_b_navigation_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_agent_b_navigation_tests COMMAND blackstar_agent_b_navigation_tests)

  add_executable(blackstar_agent_b_traffic_tests tests/agent_b_traffic_test.cpp)
  target_include_directories(blackstar_agent_b_traffic_tests PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})
  target_link_libraries(blackstar_agent_b_traffic_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_agent_b_traffic_tests COMMAND blackstar_agent_b_traffic_tests)

  add_executable(blackstar_agent_b_world_tests tests/agent_b_world_test.cpp)
  target_include_directories(blackstar_agent_b_world_tests PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})
  target_link_libraries(blackstar_agent_b_world_tests PRIVATE blackstar_core)
  add_test(NAME blackstar_agent_b_world_tests COMMAND blackstar_agent_b_world_tests)

  if(MSVC)
    target_compile_options(blackstar_agent_b_navigation_tests PRIVATE /W4 /permissive-)
    target_compile_options(blackstar_agent_b_traffic_tests PRIVATE /W4 /permissive-)
    target_compile_options(blackstar_agent_b_world_tests PRIVATE /W4 /permissive-)
  else()
    target_compile_options(blackstar_agent_b_navigation_tests PRIVATE -Wall -Wextra -Wpedantic -Werror)
    target_compile_options(blackstar_agent_b_traffic_tests PRIVATE -Wall -Wextra -Wpedantic -Werror)
    target_compile_options(blackstar_agent_b_world_tests PRIVATE -Wall -Wextra -Wpedantic -Werror)
  endif()
endif()
