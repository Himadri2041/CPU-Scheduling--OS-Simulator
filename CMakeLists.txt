cmake_minimum_required(VERSION 3.20)
project(CPUSchedulingSimulator LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)

FetchContent_Declare(
    crow
    GIT_REPOSITORY https://github.com/CrowCpp/Crow.git
    GIT_TAG v1.2.1
)
FetchContent_MakeAvailable(crow)

FetchContent_Declare(
    json
    URL https://github.com/nlohmann/json/releases/download/v3.11.3/json.tar.xz
)
FetchContent_MakeAvailable(json)

add_executable(cpu_scheduler
    src/main.cpp
    src/Scheduler.cpp
)

target_include_directories(cpu_scheduler PRIVATE include)
target_link_libraries(cpu_scheduler PRIVATE Crow::Crow nlohmann_json::nlohmann_json)

enable_testing()
add_executable(cpu_scheduler_tests
    tests/test_scheduler.cpp
    src/Scheduler.cpp
)
target_include_directories(cpu_scheduler_tests PRIVATE include)
add_test(NAME scheduler_tests COMMAND cpu_scheduler_tests)
