package xyz.sagartracker.app.navigation

import kotlinx.serialization.Serializable

@Serializable
data object LoginRoute

@Serializable
data object MainShellRoute

enum class MainTab(val label: String) {
    EXPLORE("Explore"),
    PLAN_TRIP("Plan Trip"),
    HUB("Fleet Hub")
}
