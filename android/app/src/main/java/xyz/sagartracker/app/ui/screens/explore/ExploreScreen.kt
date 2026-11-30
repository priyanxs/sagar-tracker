package xyz.sagartracker.app.ui.screens.explore

import android.content.Intent
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.DirectionsWalk
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Directions
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material3.BottomSheetScaffold
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberBottomSheetScaffoldState
import androidx.compose.material3.rememberStandardBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import kotlinx.coroutines.launch
import xyz.sagartracker.app.data.BusRoute
import xyz.sagartracker.app.data.ExploreSheetTab
import xyz.sagartracker.app.data.MapPickTarget
import xyz.sagartracker.app.data.MapRegionPreset
import xyz.sagartracker.app.data.MapStyle
import xyz.sagartracker.app.data.OriginPoint
import xyz.sagartracker.app.data.PlannedTrip
import xyz.sagartracker.app.data.RouteFilter
import xyz.sagartracker.app.data.RouteStop
import xyz.sagartracker.app.data.TripPlanner
import xyz.sagartracker.app.ui.components.AnimatedSlidingSegmentedBar
import xyz.sagartracker.app.ui.components.BusStatusBadge
import xyz.sagartracker.app.ui.components.LivePulseBadge
import xyz.sagartracker.app.ui.components.RouteNumberPill
import xyz.sagartracker.app.ui.components.SagarBrandLogoBadge
import xyz.sagartracker.app.ui.components.SagarLiveMap
import xyz.sagartracker.app.ui.components.SagarMapController
import xyz.sagartracker.app.ui.components.StopTimeline
import xyz.sagartracker.app.ui.components.ThemeTogglePill
import xyz.sagartracker.app.ui.theme.LocalSagarColors
import xyz.sagartracker.app.ui.theme.SagarThemeMode
import xyz.sagartracker.app.ui.theme.tabular
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExploreScreen(
    routes: List<BusRoute>,
    filteredRoutes: List<BusRoute>,
    nearbyPlans: List<PlannedTrip>,
    plannerOrigin: OriginPoint,
    selectedRoute: BusRoute?,
    inspectingRoute: BusRoute?,
    selectedStop: RouteStop?,
    activeTripPreview: PlannedTrip?,
    mapPickTarget: MapPickTarget?,
    exploreSheetTab: ExploreSheetTab,
    routeSearchQuery: String,
    activeRouteFilter: RouteFilter,
    showAllBuses: Boolean,
    mapStyle: MapStyle,
    mapRegion: MapRegionPreset,
    themeMode: SagarThemeMode,
    isLiveConnected: Boolean,
    lastSyncedLabel: String,
    onMapReady: () -> Unit,
    onRefreshNow: () -> Unit,
    onToggleTheme: () -> Unit,
    onCycleMapStyle: () -> Unit,
    onSelectMapRegion: (MapRegionPreset) -> Unit,
    onToggleShowAllBuses: () -> Unit,
    onSelectExploreTab: (ExploreSheetTab) -> Unit,
    onSearchChange: (String) -> Unit,
    onFilterSelect: (RouteFilter) -> Unit,
    onSelectRouteOnMap: (String) -> Unit,
    onOpenRouteInspector: (String) -> Unit,
    onCloseRouteInspector: () -> Unit,
    onToggleFavorite: (String) -> Unit,
    onSelectStop: (RouteStop) -> Unit,
    onClearTripPreview: () -> Unit,
    onOpenTripPlanner: () -> Unit,
    onCancelMapPick: () -> Unit,
    onConfirmMapPick: (Double, Double) -> Unit,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val mapController = remember { SagarMapController() }
    val screenHeight = LocalConfiguration.current.screenHeightDp.dp
    val peekHeight = if (mapPickTarget != null) 0.dp else (screenHeight * 0.43f).coerceIn(330.dp, 385.dp)

    val sheetState = rememberStandardBottomSheetState(
        initialValue = SheetValue.PartiallyExpanded,
        skipHiddenState = false
    )
    val scaffoldState = rememberBottomSheetScaffoldState(bottomSheetState = sheetState)

    LaunchedEffect(inspectingRoute?.id, mapPickTarget) {
        if (mapPickTarget != null) {
            sheetState.hide()
        } else if (sheetState.currentValue == SheetValue.Hidden) {
            sheetState.partialExpand()
        }
    }

    fun openGoogleMapsDirections(lat: Double, lng: Double) {
        val url = "https://www.google.com/maps/dir/?api=1&destination=$lat,$lng&travelmode=driving"
        context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri()))
    }

    fun dialPhone(phone: String) {
        val clean = phone.replace(" ", "")
        context.startActivity(Intent(Intent.ACTION_DIAL, "tel:$clean".toUri()))
    }

    BottomSheetScaffold(
        modifier = modifier.fillMaxSize(),
        scaffoldState = scaffoldState,
        sheetPeekHeight = peekHeight,
        sheetContainerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        sheetContentColor = MaterialTheme.colorScheme.onSurface,
        sheetShape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        sheetShadowElevation = 14.dp,
        sheetTonalElevation = 0.dp,
        sheetDragHandle = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp, bottom = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Surface(
                    modifier = Modifier.size(width = 40.dp, height = 4.dp),
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.outline
                ) {}
            }
        },
        sheetContent = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 240.dp, max = screenHeight * 0.78f)
            ) {
                AnimatedContent(
                    targetState = inspectingRoute,
                    transitionSpec = { fadeIn() togetherWith fadeOut() },
                    label = "sheet_inspector_switch"
                ) { detailRoute ->
                    if (detailRoute != null) {
                        RouteInspectorSheetContent(
                            route = detailRoute,
                            selectedStop = selectedStop,
                            lastSyncedLabel = lastSyncedLabel,
                            onBackToFleet = onCloseRouteInspector,
                            onToggleFavorite = { onToggleFavorite(detailRoute.id) },
                            onDialDriver = { dialPhone(detailRoute.driverPhone) },
                            onDirections = {
                                val lat = selectedStop?.lat ?: detailRoute.liveLat
                                val lng = selectedStop?.lng ?: detailRoute.liveLng
                                if (lat != 0.0 && lng != 0.0) openGoogleMapsDirections(lat, lng)
                            },
                            onFocusBus = {
                                mapController.focusBus(detailRoute.liveLat, detailRoute.liveLng)
                                scope.launch { sheetState.partialExpand() }
                            },
                            onStopClick = { stop ->
                                onSelectStop(stop)
                                mapController.focusStop(stop.lat, stop.lng)
                                scope.launch { sheetState.partialExpand() }
                            }
                        )
                    } else {
                        FleetBrowseSheetContent(
                            routes = routes,
                            filteredRoutes = filteredRoutes,
                            nearbyPlans = nearbyPlans,
                            plannerOrigin = plannerOrigin,
                            selectedRouteId = selectedRoute?.id,
                            exploreSheetTab = exploreSheetTab,
                            routeSearchQuery = routeSearchQuery,
                            activeRouteFilter = activeRouteFilter,
                            onSelectExploreTab = onSelectExploreTab,
                            onSearchChange = onSearchChange,
                            onFilterSelect = onFilterSelect,
                            onOpenRouteInspector = onOpenRouteInspector,
                            onToggleFavorite = onToggleFavorite,
                            onOpenTripPlanner = onOpenTripPlanner
                        )
                    }
                }
            }
        }
    ) { _ ->
        Box(modifier = Modifier.fillMaxSize()) {
            // 1. Full-bleed interactive Leaflet Google Map
            SagarLiveMap(
                routes = routes,
                selectedRoute = selectedRoute,
                selectedStop = selectedStop,
                activeTripPreview = activeTripPreview,
                showAllBuses = showAllBuses,
                pickModeActive = mapPickTarget != null,
                mapStyle = mapStyle,
                controller = mapController,
                onMapReady = onMapReady,
                onSelectRouteById = onSelectRouteOnMap,
                onSelectStopByIndex = { idx ->
                    selectedRoute?.stops?.getOrNull(idx)?.let(onSelectStop)
                },
                onMapPicked = onConfirmMapPick,
                modifier = Modifier.fillMaxSize()
            )

            // 2. Top Floating Header & Controls
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.TopCenter)
                    .statusBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Surface(
                        onClick = { mapController.focusCampus() },
                        shape = CircleShape,
                        color = sagarColors.glassSurface,
                        border = BorderStroke(0.9.dp, sagarColors.glassBorder),
                        shadowElevation = 4.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(start = 6.dp, end = 10.dp, top = 5.dp, bottom = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            SagarBrandLogoBadge(size = 28.dp)
                            Column {
                                Text(
                                    text = "SISTec GN",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = if (isLiveConnected) "Live GPS · ${routes.size} buses" else "${routes.size} corridors",
                                    style = MaterialTheme.typography.labelSmall.tabular(),
                                    color = if (isLiveConnected) sagarColors.liveGreen else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(
                            onClick = onCycleMapStyle,
                            shape = CircleShape,
                            color = sagarColors.glassSurface,
                            border = BorderStroke(0.9.dp, sagarColors.glassBorder),
                            shadowElevation = 4.dp
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Layers,
                                    contentDescription = "Cycle map layer",
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = mapStyle.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                        ThemeTogglePill(themeMode = themeMode, onToggle = onToggleTheme)
                    }
                }

                // Region Preset Strip + Live Pulse Pill
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Surface(
                        shape = CircleShape,
                        color = sagarColors.glassSurface,
                        border = BorderStroke(0.8.dp, sagarColors.glassBorder),
                        shadowElevation = 3.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(3.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            MapRegionPreset.entries.forEach { preset ->
                                val isSel = preset == mapRegion
                                Surface(
                                    onClick = {
                                        onSelectMapRegion(preset)
                                        mapController.focusRegion(preset)
                                    },
                                    shape = CircleShape,
                                    color = if (isSel) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface.copy(alpha = 0f)
                                ) {
                                    Text(
                                        text = preset.label,
                                        style = MaterialTheme.typography.labelSmall.copy(
                                            fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium
                                        ),
                                        color = if (isSel) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }
                        }
                    }

                    LivePulseBadge(
                        label = if (isLiveConnected) "Live" else "Cached",
                        isLive = isLiveConnected
                    )
                }

                // Map Coordinate Pick Banner
                AnimatedVisibility(
                    visible = mapPickTarget != null,
                    enter = fadeIn() + slideInVertically(),
                    exit = fadeOut() + slideOutVertically()
                ) {
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = MaterialTheme.colorScheme.primary,
                        shadowElevation = 8.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Place,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = if (mapPickTarget == MapPickTarget.NEARBY_ORIGIN) {
                                        "Tap anywhere on map to set starting point"
                                    } else {
                                        "Tap anywhere on map to pick destination"
                                    },
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                    color = MaterialTheme.colorScheme.onPrimary
                                )
                            }
                            TextButton(onClick = onCancelMapPick) {
                                Text(
                                    text = "Cancel",
                                    color = MaterialTheme.colorScheme.onPrimary,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }

                // Active Trip Preview Banner
                AnimatedVisibility(
                    visible = activeTripPreview != null && mapPickTarget == null,
                    enter = fadeIn() + slideInVertically(),
                    exit = fadeOut() + slideOutVertically()
                ) {
                    activeTripPreview?.let { trip ->
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = sagarColors.glassSurface,
                            border = BorderStroke(1.dp, sagarColors.warningAmber.copy(alpha = 0.55f)),
                            shadowElevation = 6.dp
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    modifier = Modifier.weight(1f),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.DirectionsWalk,
                                        contentDescription = null,
                                        tint = sagarColors.warningAmber,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Column {
                                        Text(
                                            text = "${trip.route.routeCode} · ${trip.boardLabel} → ${trip.dropLabel}",
                                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        val walkText = if (trip.walkToBoardKm > 0) {
                                            "Walk ${trip.walkToBoardMin} min (${TripPlanner.formatDistanceKm(trip.walkToBoardKm)}) · Total ~${trip.totalMin} min"
                                        } else {
                                            val legLabel = if (trip.useAutoAfterDrop) "Auto ${trip.autoFromDropMin} min" else "Walk ${trip.walkFromDropMin} min"
                                            "$legLabel (${TripPlanner.formatDistanceKm(trip.walkFromDropKm)}) · Total ~${trip.totalMin} min"
                                        }
                                        Text(
                                            text = walkText,
                                            style = MaterialTheme.typography.bodySmall.tabular(),
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                IconButton(
                                    onClick = onClearTripPreview,
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = "Clear preview",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 3. Right-hand Map Tool Controls positioned cleanly above Sheet Peek
            Column(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 12.dp, bottom = peekHeight + 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                horizontalAlignment = Alignment.End
            ) {
                Surface(
                    onClick = onToggleShowAllBuses,
                    shape = CircleShape,
                    color = if (showAllBuses) {
                        MaterialTheme.colorScheme.primaryContainer
                    } else {
                        sagarColors.glassSurface
                    },
                    border = BorderStroke(
                        0.9.dp,
                        if (showAllBuses) MaterialTheme.colorScheme.primary.copy(alpha = 0.4f) else sagarColors.glassBorder
                    ),
                    shadowElevation = 4.dp
                ) {
                    Text(
                        text = if (showAllBuses) "All ${routes.size}" else "Selected",
                        style = MaterialTheme.typography.labelSmall.tabular().copy(fontWeight = FontWeight.SemiBold),
                        color = if (showAllBuses) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp)
                    )
                }

                Surface(
                    shape = CircleShape,
                    color = sagarColors.glassSurface,
                    border = BorderStroke(0.9.dp, sagarColors.glassBorder),
                    shadowElevation = 5.dp
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        IconButton(
                            onClick = { mapController.zoomIn() },
                            modifier = Modifier.size(36.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Add,
                                contentDescription = "Zoom in",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(17.dp)
                            )
                        }
                        HorizontalDivider(modifier = Modifier.width(20.dp), color = MaterialTheme.colorScheme.outlineVariant)
                        IconButton(
                            onClick = { mapController.zoomOut() },
                            modifier = Modifier.size(36.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Remove,
                                contentDescription = "Zoom out",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(17.dp)
                            )
                        }
                        HorizontalDivider(modifier = Modifier.width(20.dp), color = MaterialTheme.colorScheme.outlineVariant)
                        IconButton(
                            onClick = onRefreshNow,
                            modifier = Modifier.size(36.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Refresh,
                                contentDescription = "Refresh GPS",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(17.dp)
                            )
                        }
                        if (selectedRoute != null) {
                            Surface(
                                onClick = { mapController.focusBus(selectedRoute.liveLat, selectedRoute.liveLng) },
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(bottom = 4.dp)
                            ) {
                                Box(
                                    modifier = Modifier.size(32.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.MyLocation,
                                        contentDescription = "Center active bus",
                                        tint = MaterialTheme.colorScheme.onPrimary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FleetBrowseSheetContent(
    routes: List<BusRoute>,
    filteredRoutes: List<BusRoute>,
    nearbyPlans: List<PlannedTrip>,
    plannerOrigin: OriginPoint,
    selectedRouteId: String?,
    exploreSheetTab: ExploreSheetTab,
    routeSearchQuery: String,
    activeRouteFilter: RouteFilter,
    onSelectExploreTab: (ExploreSheetTab) -> Unit,
    onSearchChange: (String) -> Unit,
    onFilterSelect: (RouteFilter) -> Unit,
    onOpenRouteInspector: (String) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onOpenTripPlanner: () -> Unit
) {
    val sagarColors = LocalSagarColors.current
    val tabOptions = remember {
        listOf(
            ExploreSheetTab.ROUTES to "Routes",
            ExploreSheetTab.NEARBY to "Nearby",
            ExploreSheetTab.LIVE to "Live",
            ExploreSheetTab.PINNED to "Pinned"
        )
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        text = "Campus Transit Fleet",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "${routes.size} corridors · ${routes.count { it.isFresh }} live GPS",
                        style = MaterialTheme.typography.bodySmall.tabular(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Surface(
                    onClick = onOpenTripPlanner,
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer
                ) {
                    Text(
                        text = "Plan Trip →",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp)
                    )
                }
            }

            AnimatedSlidingSegmentedBar(
                options = tabOptions,
                selected = exploreSheetTab,
                onSelect = onSelectExploreTab
            )
        }

        Spacer(modifier = Modifier.height(10.dp))

        if (exploreSheetTab == ExploreSheetTab.NEARBY) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                item(key = "nearby_banner") {
                    Surface(
                        onClick = onOpenTripPlanner,
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.3f))
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Near ${plannerOrigin.label}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Tap to switch origin or plan return dispersal",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(
                                text = "Change",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }

                items(nearbyPlans.take(10), key = { it.id }) { plan ->
                    Surface(
                        onClick = { onOpenRouteInspector(plan.route.id) },
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            RouteNumberPill(
                                routeNumber = plan.route.routeNumber,
                                isSelected = plan.route.id == selectedRouteId
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Board at ${plan.boardLabel}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${plan.route.title} · ${plan.scheduledTime}",
                                    style = MaterialTheme.typography.bodySmall.tabular(),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Surface(
                                shape = CircleShape,
                                color = sagarColors.warningAmberSoft
                            ) {
                                Text(
                                    text = "${plan.walkToBoardMin} min walk",
                                    style = MaterialTheme.typography.labelSmall.tabular().copy(fontWeight = FontWeight.Bold),
                                    color = sagarColors.warningAmber,
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
                                )
                            }
                        }
                    }
                }
            }
        } else {
            Column(modifier = Modifier.fillMaxSize()) {
                OutlinedTextField(
                    value = routeSearchQuery,
                    onValueChange = onSearchChange,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    placeholder = { Text("Search stop, R07, driver, or plate…") },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.Search,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                    },
                    trailingIcon = {
                        if (routeSearchQuery.isNotEmpty()) {
                            IconButton(onClick = { onSearchChange("") }) {
                                Icon(Icons.Rounded.Close, contentDescription = "Clear", modifier = Modifier.size(18.dp))
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = MaterialTheme.colorScheme.surfaceContainer,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainer,
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant
                    )
                )

                Spacer(modifier = Modifier.height(8.dp))

                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    items(RouteFilter.entries, key = { it.name }) { filter ->
                        val isSel = activeRouteFilter == filter
                        FilterChip(
                            selected = isSel,
                            onClick = { onFilterSelect(filter) },
                            label = {
                                Text(
                                    text = filter.label,
                                    style = MaterialTheme.typography.labelSmall
                                )
                            },
                            shape = CircleShape,
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = isSel,
                                borderColor = MaterialTheme.colorScheme.outlineVariant,
                                selectedBorderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)
                            ),
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = MaterialTheme.colorScheme.surfaceContainer,
                                labelColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                selectedLabelColor = MaterialTheme.colorScheme.primary
                            )
                        )
                    }
                }

                Spacer(modifier = Modifier.height(6.dp))

                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (filteredRoutes.isEmpty()) {
                        item(key = "empty_fleet") {
                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = MaterialTheme.colorScheme.surfaceContainer,
                                border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(24.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = "No matching routes",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "Clear your corridor filter or search query to view all ${routes.size} buses.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    } else {
                        items(filteredRoutes, key = { it.id }) { route ->
                            val isSelected = route.id == selectedRouteId
                            Surface(
                                onClick = { onOpenRouteInspector(route.id) },
                                shape = RoundedCornerShape(18.dp),
                                color = MaterialTheme.colorScheme.surfaceContainer,
                                border = BorderStroke(
                                    width = if (isSelected) 1.3.dp else 0.8.dp,
                                    color = if (isSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.6f) else MaterialTheme.colorScheme.outlineVariant
                                )
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 13.dp, vertical = 11.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    RouteNumberPill(
                                        routeNumber = route.routeNumber,
                                        isSelected = isSelected
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = route.title,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        val stopText = if (route.stops.isNotEmpty()) {
                                            val countLabel = if (route.stops.size == 1) "1 stop" else "${route.stops.size} stops"
                                            "${route.originLabel} · $countLabel"
                                        } else {
                                            "${route.busPlate} · ${route.driverName}"
                                        }
                                        Text(
                                            text = stopText,
                                            style = MaterialTheme.typography.bodySmall.tabular(),
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }

                                    BusStatusBadge(
                                        status = route.status,
                                        speedKmh = route.speedKmh,
                                        isFresh = route.isFresh
                                    )

                                    IconButton(
                                        onClick = { onToggleFavorite(route.id) },
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (route.isFavorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                            contentDescription = if (route.isFavorite) "Unpin" else "Pin",
                                            tint = if (route.isFavorite) sagarColors.warningAmber else MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RouteInspectorSheetContent(
    route: BusRoute,
    selectedStop: RouteStop?,
    lastSyncedLabel: String,
    onBackToFleet: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDialDriver: () -> Unit,
    onDirections: () -> Unit,
    onFocusBus: () -> Unit,
    onStopClick: (RouteStop) -> Unit
) {
    val sagarColors = LocalSagarColors.current

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item(key = "inspector_header") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Surface(
                    onClick = onBackToFleet,
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surfaceContainerHigh
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Back to fleet",
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = "All Fleet",
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    BusStatusBadge(
                        status = route.status,
                        speedKmh = route.speedKmh,
                        isFresh = route.isFresh
                    )
                    IconButton(
                        onClick = onToggleFavorite,
                        modifier = Modifier.size(32.dp)
                    ) {
                        Icon(
                            imageVector = if (route.isFavorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                            contentDescription = "Pin route",
                            tint = if (route.isFavorite) sagarColors.warningAmber else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }
        }

        item(key = "inspector_hero") {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surfaceContainer,
                border = BorderStroke(0.9.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        RouteNumberPill(routeNumber = route.routeNumber, isSelected = true)
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = route.title,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            val distPart = route.distanceKm?.let { " · ${((it * 10).roundToInt() / 10.0)} km" }.orEmpty()
                            Text(
                                text = "${route.busPlate} · ${route.driverName}$distPart",
                                style = MaterialTheme.typography.bodySmall.tabular(),
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    Text(
                        text = route.liveLocationText.ifBlank { "${route.originLabel} → ${route.destinationLabel}" },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = if (route.lastUpdatedTime.isNotBlank()) "Updated ${route.lastUpdatedTime} · $lastSyncedLabel" else lastSyncedLabel,
                        style = MaterialTheme.typography.labelSmall.tabular(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            onClick = onFocusBus,
                            modifier = Modifier.weight(1f),
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primary
                        ) {
                            Row(
                                modifier = Modifier.padding(vertical = 9.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.MyLocation,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimary,
                                    modifier = Modifier.size(15.dp)
                                )
                                Spacer(modifier = Modifier.width(5.dp))
                                Text(
                                    text = "Locate",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                    color = MaterialTheme.colorScheme.onPrimary
                                )
                            }
                        }

                        Surface(
                            onClick = onDirections,
                            modifier = Modifier.weight(1f),
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.secondaryContainer
                        ) {
                            Row(
                                modifier = Modifier.padding(vertical = 9.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Directions,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.secondary,
                                    modifier = Modifier.size(15.dp)
                                )
                                Spacer(modifier = Modifier.width(5.dp))
                                Text(
                                    text = "Navigate",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = MaterialTheme.colorScheme.secondary
                                )
                            }
                        }

                        Surface(
                            onClick = onDialDriver,
                            modifier = Modifier.weight(1f),
                            shape = CircleShape,
                            color = sagarColors.liveGreenSoft
                        ) {
                            Row(
                                modifier = Modifier.padding(vertical = 9.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Call,
                                    contentDescription = null,
                                    tint = sagarColors.liveGreen,
                                    modifier = Modifier.size(15.dp)
                                )
                                Spacer(modifier = Modifier.width(5.dp))
                                Text(
                                    text = "Driver",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = sagarColors.liveGreen
                                )
                            }
                        }
                    }
                }
            }
        }

        if (route.stops.isNotEmpty()) {
            item(key = "inspector_stops_card") {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = MaterialTheme.colorScheme.surfaceContainer,
                    border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        val stopCountText = if (route.stops.size == 1) "1 Stop" else "${route.stops.size} Stops"
                        Text(
                            text = "Corridor Timeline · $stopCountText",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Tap any stop to zoom map",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        StopTimeline(
                            stops = route.stops,
                            selectedStopId = selectedStop?.id,
                            onStopClick = onStopClick
                        )
                    }
                }
            }
        }
    }
}
