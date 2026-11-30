package xyz.sagartracker.app

import androidx.activity.compose.BackHandler
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DirectionsBus
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.SupportAgent
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.windowsizeclass.WindowSizeClass
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import xyz.sagartracker.app.data.SagarAppUiState
import xyz.sagartracker.app.data.SagarFleetViewModel
import xyz.sagartracker.app.data.TransitAdvisory
import xyz.sagartracker.app.navigation.LoginRoute
import xyz.sagartracker.app.navigation.MainShellRoute
import xyz.sagartracker.app.navigation.MainTab
import xyz.sagartracker.app.ui.components.SagarBrandLogoBadge
import xyz.sagartracker.app.ui.screens.account.AccountScreen
import xyz.sagartracker.app.ui.screens.alerts.AlertsScreen
import xyz.sagartracker.app.ui.screens.auth.LoginScreen
import xyz.sagartracker.app.ui.screens.helpdesk.HelpdeskScreen
import xyz.sagartracker.app.ui.screens.routes.RoutesDirectoryScreen
import xyz.sagartracker.app.ui.screens.track.LiveTrackScreen
import xyz.sagartracker.app.ui.theme.SagarTrackerTheme

private data class NavTabMeta(
    val tab: MainTab,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
)

private val mainTabs = listOf(
    NavTabMeta(MainTab.LIVE_TRACK, Icons.Rounded.Map, Icons.Outlined.Map),
    NavTabMeta(MainTab.ROUTES, Icons.Rounded.DirectionsBus, Icons.Outlined.DirectionsBus),
    NavTabMeta(MainTab.ALERTS, Icons.Rounded.Notifications, Icons.Outlined.Notifications),
    NavTabMeta(MainTab.HELPDESK, Icons.Rounded.SupportAgent, Icons.Outlined.SupportAgent),
    NavTabMeta(MainTab.ACCOUNT, Icons.Rounded.Person, Icons.Outlined.Person),
)

@Composable
fun SagarTrackerApp(
    viewModel: SagarFleetViewModel,
    windowSizeClass: WindowSizeClass,
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val navController = rememberNavController()
    val initialRoute = remember {
        if (uiState.isSignedIn) MainShellRoute else LoginRoute
    }

    SagarTrackerTheme(themeMode = uiState.themeMode) {
        NavHost(
            navController = navController,
            startDestination = initialRoute,
        ) {
            composable<LoginRoute> {
                LoginScreen(
                    themeMode = uiState.themeMode,
                    onToggleTheme = viewModel::toggleThemeMode,
                    onSignInSuccess = { identifier, rememberMe ->
                        viewModel.signIn(identifier, rememberMe)
                        navController.navigate(MainShellRoute) {
                            popUpTo<LoginRoute> { inclusive = true }
                        }
                    },
                    onContinueAsGuest = {
                        viewModel.continueAsGuest()
                        navController.navigate(MainShellRoute) {
                            popUpTo<LoginRoute> { inclusive = true }
                        }
                    },
                )
            }

            composable<MainShellRoute> {
                MainShell(
                    uiState = uiState,
                    windowSizeClass = windowSizeClass,
                    viewModel = viewModel,
                ) {
                    viewModel.signOut()
                    navController.navigate(LoginRoute) {
                        popUpTo<MainShellRoute> { inclusive = true }
                    }
                }
            }
        }
    }
}

@Composable
private fun MainShell(
    uiState: SagarAppUiState,
    windowSizeClass: WindowSizeClass,
    viewModel: SagarFleetViewModel,
    onSignOut: () -> Unit,
) {
    BackHandler(enabled = uiState.activeTab != MainTab.LIVE_TRACK) {
        viewModel.selectTab(MainTab.LIVE_TRACK)
    }

    val useRail = windowSizeClass.widthSizeClass != WindowWidthSizeClass.Compact
    val urgentAlertsCount = uiState.advisories.count(TransitAdvisory::isUrgent)

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            if (!useRail) {
                Column {
                    HorizontalDivider(
                        thickness = 0.6.dp,
                        color = MaterialTheme.colorScheme.outlineVariant
                    )
                    NavigationBar(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                        tonalElevation = 0.dp,
                    ) {
                        mainTabs.forEach { (tab, selectedIcon, unselectedIcon) ->
                            val selected = uiState.activeTab == tab
                            NavigationBarItem(
                                selected = selected,
                                onClick = { viewModel.selectTab(tab) },
                                icon = {
                                    val icon = if (selected) selectedIcon else unselectedIcon
                                    if ((tab == MainTab.ALERTS) && (urgentAlertsCount > 0)) {
                                        BadgedBox(badge = { Badge { Text(urgentAlertsCount.toString()) } }) {
                                            Icon(icon, contentDescription = tab.label)
                                        }
                                    } else {
                                        Icon(icon, contentDescription = tab.label)
                                    }
                                },
                                label = {
                                    Text(
                                        text = tab.label,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                    )
                                },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = MaterialTheme.colorScheme.primary,
                                    selectedTextColor = MaterialTheme.colorScheme.primary,
                                    indicatorColor = MaterialTheme.colorScheme.primaryContainer,
                                    unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                    unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                ),
                            )
                        }
                    }
                }
            }
        },
    ) { innerPadding ->
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            if (useRail) {
                NavigationRail(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
                    header = {
                        Box(modifier = Modifier.padding(top = 12.dp, bottom = 12.dp)) {
                            SagarBrandLogoBadge()
                        }
                    },
                ) {
                    mainTabs.forEach { (tab, selectedIcon, unselectedIcon) ->
                        val selected = uiState.activeTab == tab
                        NavigationRailItem(
                            selected = selected,
                            onClick = { viewModel.selectTab(tab) },
                            icon = {
                                Icon(
                                    imageVector = if (selected) selectedIcon else unselectedIcon,
                                    contentDescription = tab.label,
                                )
                            },
                            label = { Text(tab.label) },
                        )
                    }
                }
            }

            Crossfade(
                targetState = uiState.activeTab,
                label = "main_tab_crossfade",
                modifier = Modifier.weight(1f),
            ) { tab ->
                when (tab) {
                    MainTab.LIVE_TRACK -> LiveTrackScreen(
                        routes = uiState.routes,
                        selectedRoute = uiState.selectedRoute,
                        selectedStop = uiState.selectedStop,
                        showAllBuses = uiState.showAllBusesOnMap,
                        mapStyle = uiState.mapStyle,
                        themeMode = uiState.themeMode,
                        isLiveConnected = uiState.isLiveConnected,
                        lastSyncedLabel = uiState.lastSyncedLabel,
                        onMapReady = viewModel::onMapReady,
                        onRefreshNow = viewModel::refreshLiveNow,
                        onToggleTheme = viewModel::toggleThemeMode,
                        onCycleMapStyle = viewModel::cycleMapStyle,
                        onToggleShowAllBuses = viewModel::toggleShowAllBuses,
                        onSelectRoute = viewModel::selectRouteOnMap,
                        onSelectStop = viewModel::selectStop,
                        onOpenDirectory = { viewModel.selectTab(MainTab.ROUTES) },
                    )

                    MainTab.ROUTES -> RoutesDirectoryScreen(
                        allRoutes = uiState.routes,
                        filteredRoutes = uiState.filteredRoutes,
                        selectedRouteId = uiState.selectedRouteId,
                        searchQuery = uiState.routeSearchQuery,
                        activeFilter = uiState.activeRouteFilter,
                        expandedRouteIds = uiState.expandedRouteIds,
                        themeMode = uiState.themeMode,
                        freshCount = uiState.freshCount,
                        onRefreshNow = viewModel::refreshLiveNow,
                        onToggleTheme = viewModel::toggleThemeMode,
                        onSearchChange = viewModel::updateRouteSearch,
                        onFilterSelect = viewModel::selectRouteFilter,
                        onToggleExpand = viewModel::toggleRouteExpanded,
                        onToggleFavorite = viewModel::toggleFavorite,
                        onTrackLive = viewModel::selectRouteAndTrack,
                        onPreviewStop = { route, stop ->
                            viewModel.selectRouteAndTrack(route.id)
                            viewModel.selectStop(stop)
                        },
                    )

                    MainTab.ALERTS -> AlertsScreen(
                        advisories = uiState.filteredAdvisories,
                        selectedCategory = uiState.selectedAdvisoryCategory,
                        boardingReminderEnabled = uiState.boardingReminderEnabled,
                        delayAlertsEnabled = uiState.delayAlertsEnabled,
                        themeMode = uiState.themeMode,
                        onToggleTheme = viewModel::toggleThemeMode,
                        onSelectCategory = viewModel::selectAdvisoryCategory,
                        onToggleBoardingReminder = viewModel::setBoardingReminder,
                        onToggleDelayAlerts = viewModel::setDelayAlerts,
                        onOpenRoute = { routeNo ->
                            val target = uiState.routes.firstOrNull { it.routeNumber == routeNo }
                            if (target != null) {
                                viewModel.selectRouteAndTrack(target.id)
                            } else {
                                viewModel.selectTab(MainTab.ROUTES)
                            }
                        },
                    )

                    MainTab.HELPDESK -> HelpdeskScreen(
                        routes = uiState.routes,
                        searchQuery = uiState.helpdeskSearchQuery,
                        userIdentifier = uiState.userIdentifier,
                        isGuestMode = uiState.isGuestMode,
                        themeMode = uiState.themeMode,
                        onSearchChange = viewModel::updateHelpdeskSearch,
                        onSelectThemeMode = viewModel::setThemeMode,
                        onSignOut = onSignOut,
                    )

                    MainTab.ACCOUNT -> AccountScreen(
                        userIdentifier = uiState.userIdentifier,
                        isGuestMode = uiState.isGuestMode,
                        rememberedSession = uiState.rememberedSession,
                        isLiveConnected = uiState.isLiveConnected,
                        lastSyncedLabel = uiState.lastSyncedLabel,
                        selectedRoute = uiState.selectedRoute,
                        mapStyle = uiState.mapStyle,
                        themeMode = uiState.themeMode,
                        onSelectThemeMode = viewModel::setThemeMode,
                        onSignOut = onSignOut,
                    )
                }
            }
        }
    }
}
