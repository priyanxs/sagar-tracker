package xyz.sagartracker.app

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.AltRoute
import androidx.compose.material.icons.automirrored.rounded.AltRoute
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.windowsizeclass.WindowSizeClass
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import xyz.sagartracker.app.ui.screens.auth.LoginScreen
import xyz.sagartracker.app.ui.screens.explore.ExploreScreen
import xyz.sagartracker.app.ui.screens.hub.FleetHubScreen
import xyz.sagartracker.app.ui.screens.planner.TripPlannerScreen
import xyz.sagartracker.app.ui.theme.LocalSagarColors
import xyz.sagartracker.app.ui.theme.SagarTrackerTheme

private data class NavTabMeta(
    val tab: MainTab,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
)

private val mainTabs = listOf(
    NavTabMeta(MainTab.EXPLORE, Icons.Rounded.Explore, Icons.Outlined.Explore),
    NavTabMeta(MainTab.PLAN_TRIP, Icons.AutoMirrored.Rounded.AltRoute, Icons.AutoMirrored.Outlined.AltRoute),
    NavTabMeta(MainTab.HUB, Icons.Rounded.GridView, Icons.Outlined.GridView),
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
                    routeCount = uiState.routes.size,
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
    BackHandler(enabled = uiState.mapPickTarget != null || uiState.inspectingRouteId != null || uiState.activeTab != MainTab.EXPLORE) {
        when {
            uiState.mapPickTarget != null -> viewModel.cancelMapPick()
            uiState.inspectingRouteId != null && uiState.activeTab == MainTab.EXPLORE -> viewModel.closeRouteInspector()
            else -> viewModel.selectTab(MainTab.EXPLORE)
        }
    }

    val useRail = windowSizeClass.widthSizeClass != WindowWidthSizeClass.Compact
    val urgentAlertsCount = uiState.advisories.count(TransitAdvisory::isUrgent)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        Row(modifier = Modifier.fillMaxSize()) {
            if (useRail) {
                NavigationRail(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
                    header = {
                        Box(modifier = Modifier.padding(top = 12.dp, bottom = 12.dp)) {
                            SagarBrandLogoBadge(size = 42.dp)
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

            AnimatedContent(
                targetState = uiState.activeTab,
                transitionSpec = {
                    fadeIn(animationSpec = tween(200)) togetherWith fadeOut(animationSpec = tween(160))
                },
                label = "main_tab_switch",
                modifier = Modifier.weight(1f)
            ) { tab ->
                when (tab) {
                    MainTab.EXPLORE -> ExploreScreen(
                        routes = uiState.routes,
                        filteredRoutes = uiState.filteredRoutes,
                        nearbyPlans = uiState.nearbyBusPlans,
                        plannerOrigin = uiState.plannerOrigin,
                        selectedRoute = uiState.selectedRoute,
                        inspectingRoute = uiState.inspectingRoute,
                        selectedStop = uiState.selectedStop,
                        activeTripPreview = uiState.activeTripPreview,
                        mapPickTarget = uiState.mapPickTarget,
                        exploreSheetTab = uiState.exploreSheetTab,
                        routeSearchQuery = uiState.routeSearchQuery,
                        activeRouteFilter = uiState.activeRouteFilter,
                        showAllBuses = uiState.showAllBusesOnMap,
                        mapStyle = uiState.mapStyle,
                        mapRegion = uiState.mapRegion,
                        themeMode = uiState.themeMode,
                        isLiveConnected = uiState.isLiveConnected,
                        lastSyncedLabel = uiState.lastSyncedLabel,
                        onMapReady = viewModel::onMapReady,
                        onRefreshNow = viewModel::refreshLiveNow,
                        onToggleTheme = viewModel::toggleThemeMode,
                        onCycleMapStyle = viewModel::cycleMapStyle,
                        onSelectMapRegion = viewModel::selectMapRegion,
                        onToggleShowAllBuses = viewModel::toggleShowAllBuses,
                        onSelectExploreTab = viewModel::selectExploreSheetTab,
                        onSearchChange = viewModel::updateRouteSearch,
                        onFilterSelect = viewModel::selectRouteFilter,
                        onSelectRouteOnMap = viewModel::selectRouteOnMap,
                        onOpenRouteInspector = viewModel::openRouteInspector,
                        onCloseRouteInspector = viewModel::closeRouteInspector,
                        onToggleFavorite = viewModel::toggleFavorite,
                        onSelectStop = viewModel::selectStop,
                        onClearTripPreview = viewModel::clearTripPreview,
                        onOpenTripPlanner = { viewModel.selectTab(MainTab.PLAN_TRIP) },
                        onCancelMapPick = viewModel::cancelMapPick,
                        onConfirmMapPick = viewModel::confirmMapPickedLocation,
                    )

                    MainTab.PLAN_TRIP -> TripPlannerScreen(
                        plannerMode = uiState.plannerMode,
                        plannerOrigin = uiState.plannerOrigin,
                        isLocatingGps = uiState.isLocatingGps,
                        locationStatusNote = uiState.locationStatusNote,
                        nearbyPlans = uiState.nearbyBusPlans,
                        dispersalQuery = uiState.dispersalQuery,
                        dispersalDestination = uiState.dispersalDestination,
                        placeSuggestions = uiState.placeSuggestions,
                        dispersalPlans = uiState.dispersalPlans,
                        themeMode = uiState.themeMode,
                        onToggleTheme = viewModel::toggleThemeMode,
                        onSelectMode = viewModel::selectPlannerMode,
                        onSetOrigin = viewModel::setPlannerOrigin,
                        onSetLocatingGps = viewModel::setLocatingGps,
                        onDispersalQueryChange = viewModel::updateDispersalQuery,
                        onSelectDispersalDestination = viewModel::selectDispersalDestination,
                        onClearDispersalDestination = viewModel::clearDispersalDestination,
                        onStartMapPick = viewModel::startMapPick,
                        onPreviewTripOnMap = viewModel::previewTripOnMap,
                        onTrackRouteLive = viewModel::selectRouteAndTrack,
                    )

                    MainTab.HUB -> FleetHubScreen(
                        routes = uiState.routes,
                        pinnedRoutes = uiState.pinnedRoutes,
                        advisories = uiState.filteredAdvisories,
                        selectedAdvisoryCategory = uiState.selectedAdvisoryCategory,
                        boardingReminderEnabled = uiState.boardingReminderEnabled,
                        delayAlertsEnabled = uiState.delayAlertsEnabled,
                        helpdeskSearchQuery = uiState.helpdeskSearchQuery,
                        userIdentifier = uiState.userIdentifier,
                        isGuestMode = uiState.isGuestMode,
                        isLiveConnected = uiState.isLiveConnected,
                        lastSyncedLabel = uiState.lastSyncedLabel,
                        movingCount = uiState.movingCount,
                        freshCount = uiState.freshCount,
                        themeMode = uiState.themeMode,
                        onSelectAdvisoryCategory = viewModel::selectAdvisoryCategory,
                        onToggleBoardingReminder = viewModel::setBoardingReminder,
                        onToggleDelayAlerts = viewModel::setDelayAlerts,
                        onSearchChange = viewModel::updateHelpdeskSearch,
                        onSelectThemeMode = viewModel::setThemeMode,
                        onTrackRoute = viewModel::selectRouteAndTrack,
                        onTrackRouteNumber = { routeNo ->
                            val target = uiState.routes.firstOrNull { it.routeNumber == routeNo }
                            if (target != null) {
                                viewModel.selectRouteAndTrack(target.id)
                            } else {
                                viewModel.selectTab(MainTab.EXPLORE)
                            }
                        },
                        onSignOut = onSignOut,
                    )
                }
            }
        }

        // Floating Pill Navigation Dock (Phone/Compact)
        if (!useRail && uiState.mapPickTarget == null) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .background(
                        androidx.compose.ui.graphics.Brush.verticalGradient(
                            colors = listOf(
                                MaterialTheme.colorScheme.background.copy(alpha = 0f),
                                MaterialTheme.colorScheme.background.copy(alpha = 0.85f)
                            )
                        )
                    ),
                contentAlignment = Alignment.BottomCenter
            ) {
                FloatingBottomPillDock(
                    activeTab = uiState.activeTab,
                    urgentAlertsCount = urgentAlertsCount,
                    onSelectTab = viewModel::selectTab,
                    modifier = Modifier
                        .navigationBarsPadding()
                        .padding(horizontal = 18.dp, vertical = 10.dp)
                )
            }
        }
    }
}

@Composable
private fun FloatingBottomPillDock(
    activeTab: MainTab,
    urgentAlertsCount: Int,
    onSelectTab: (MainTab) -> Unit,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .widthIn(max = 420.dp),
        shape = CircleShape,
        color = sagarColors.glassSurface,
        border = BorderStroke(1.dp, sagarColors.glassBorder),
        shadowElevation = 14.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            mainTabs.forEach { (tab, selectedIcon, unselectedIcon) ->
                val isSelected = activeTab == tab
                val bg by animateColorAsState(
                    targetValue = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface.copy(alpha = 0f),
                    animationSpec = tween(200),
                    label = "dock_bg"
                )
                val fg by animateColorAsState(
                    targetValue = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                    animationSpec = tween(200),
                    label = "dock_fg"
                )

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(CircleShape)
                        .background(bg)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null
                        ) { onSelectTab(tab) }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        val icon = if (isSelected) selectedIcon else unselectedIcon
                        Box {
                            Icon(
                                imageVector = icon,
                                contentDescription = tab.label,
                                tint = fg,
                                modifier = Modifier.size(18.dp)
                            )
                            if (tab == MainTab.HUB && urgentAlertsCount > 0 && !isSelected) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .size(6.5.dp)
                                        .clip(CircleShape)
                                        .background(sagarColors.warningAmber)
                                )
                            }
                        }
                        Text(
                            text = tab.label,
                            style = MaterialTheme.typography.labelMedium.copy(
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium
                            ),
                            color = fg
                        )
                    }
                }
            }
        }
    }
}
