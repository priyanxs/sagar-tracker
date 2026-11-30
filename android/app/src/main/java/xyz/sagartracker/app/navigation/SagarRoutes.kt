package xyz.sagartracker.app.navigation

import kotlinx.serialization.Serializable

@Serializable
data object LoginRoute

@Serializable
data object MainShellRoute

enum class MainTab(val label: String) {
    LIVE_TRACK("Map"),
    ROUTES("Routes"),
    ALERTS("Alerts"),
    HELPDESK("Support"),
    ACCOUNT("Account")
}
