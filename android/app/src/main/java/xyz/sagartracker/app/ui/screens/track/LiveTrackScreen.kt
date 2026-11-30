package xyz.sagartracker.app.ui.screens.track

import android.content.Intent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Directions
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import xyz.sagartracker.app.data.BusRoute
import xyz.sagartracker.app.data.MapStyle
import xyz.sagartracker.app.data.RouteStop
import xyz.sagartracker.app.ui.components.BusStatusBadge
import xyz.sagartracker.app.ui.components.LivePulseBadge
import xyz.sagartracker.app.ui.components.RouteNumberPill
import xyz.sagartracker.app.ui.components.SagarLiveMap
import xyz.sagartracker.app.ui.components.SagarMapController
import xyz.sagartracker.app.ui.components.StopTimeline
import xyz.sagartracker.app.ui.components.ThemeTogglePill
import xyz.sagartracker.app.ui.theme.LocalSagarColors
import xyz.sagartracker.app.ui.theme.SagarThemeMode
import xyz.sagartracker.app.ui.theme.SagarTrackerTheme
import xyz.sagartracker.app.ui.theme.tabular
import kotlin.math.roundToInt

@Composable
fun LiveTrackScreen(
    routes: List<BusRoute>,
    selectedRoute: BusRoute?,
    selectedStop: RouteStop?,
    showAllBuses: Boolean,
    mapStyle: MapStyle,
    themeMode: SagarThemeMode,
    isLiveConnected: Boolean,
    lastSyncedLabel: String,
    onMapReady: () -> Unit,
    onRefreshNow: () -> Unit,
    onToggleTheme: () -> Unit,
    onCycleMapStyle: () -> Unit,
    onToggleShowAllBuses: () -> Unit,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (RouteStop) -> Unit,
    onOpenDirectory: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    val context = LocalContext.current
    val mapController = remember { SagarMapController() }
    var stopsExpanded by rememberSaveable { mutableStateOf(false) }

    val quickRoutes = remember(routes) {
        val favs = routes.filter { it.isFavorite }
        val withStops = routes.filter { !it.isFavorite && it.stops.isNotEmpty() }
        (favs + withStops).take(12)
    }

    fun openGoogleMapsDirections(lat: Double, lng: Double) {
        val url = "https://www.google.com/maps/dir/?api=1&destination=$lat,$lng&travelmode=driving"
        val intent = Intent(Intent.ACTION_VIEW, url.toUri())
        context.startActivity(intent)
    }

    Box(modifier = modifier.fillMaxSize()) {
        // 1. Full-bleed Google Maps Leaflet map
        SagarLiveMap(
            routes = routes,
            selectedRoute = selectedRoute,
            selectedStop = selectedStop,
            showAllBuses = showAllBuses,
            mapStyle = mapStyle,
            controller = mapController,
            onMapReady = onMapReady,
            onSelectRouteById = onSelectRoute,
            onSelectStopByIndex = { idx ->
                selectedRoute?.stops?.getOrNull(idx)?.let(onSelectStop)
            },
            modifier = Modifier.fillMaxSize()
        )

        // Subtle status bar legibility scrim
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(82.dp)
                .align(Alignment.TopCenter)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            MaterialTheme.colorScheme.background.copy(alpha = 0.55f),
                            Color.Transparent
                        )
                    )
                )
        )

        // 2. Minimal floating top controls
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(horizontal = 14.dp, vertical = 10.dp),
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
                    border = BorderStroke(0.8.dp, sagarColors.glassBorder)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DirectionsBus,
                            contentDescription = "Center on SISTec Campus",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = "SISTec GN · 9:15 AM",
                            style = MaterialTheme.typography.labelMedium.tabular(),
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }

                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    LivePulseBadge(
                        label = if (isLiveConnected) "Live" else "Cached",
                        isLive = isLiveConnected
                    )
                    Surface(
                        onClick = onCycleMapStyle,
                        shape = CircleShape,
                        color = sagarColors.glassSurface,
                        border = BorderStroke(0.8.dp, sagarColors.glassBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Layers,
                                contentDescription = "Switch Google Map layer",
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

            // Slim search trigger pill
            Surface(
                onClick = onOpenDirectory,
                shape = CircleShape,
                color = sagarColors.glassSurface,
                border = BorderStroke(0.8.dp, sagarColors.glassBorder)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Search,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(17.dp)
                    )
                    Text(
                        text = "Search stop, route, or driver…",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = "${routes.size} buses",
                        style = MaterialTheme.typography.labelSmall.tabular(),
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }

        // 3. Bottom floating stack: Map tools + quick pills + active bus card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .padding(bottom = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Map zoom / fleet / locate controls aligned on the right
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom
            ) {
                // Selected stop mini-chip (when user taps a stop on map/timeline)
                if (selectedStop != null) {
                    Surface(
                        onClick = { openGoogleMapsDirections(selectedStop.lat, selectedStop.lng) },
                        shape = RoundedCornerShape(14.dp),
                        color = sagarColors.glassSurface,
                        border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Column {
                                Text(
                                    text = selectedStop.name,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "Stop #${selectedStop.sequence} · ${selectedStop.scheduledTime}",
                                    style = MaterialTheme.typography.bodySmall.tabular(),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Icon(
                                imageVector = Icons.Rounded.Directions,
                                contentDescription = "Navigate to stop in Google Maps",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }
                } else {
                    Spacer(modifier = Modifier.width(1.dp))
                }

                Column(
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
                            0.8.dp,
                            if (showAllBuses) MaterialTheme.colorScheme.primary.copy(alpha = 0.35f) else sagarColors.glassBorder
                        )
                    ) {
                        Text(
                            text = if (showAllBuses) "All ${routes.size}" else "Selected",
                            style = MaterialTheme.typography.labelSmall.tabular(),
                            color = if (showAllBuses) {
                                MaterialTheme.colorScheme.primary
                            } else {
                                MaterialTheme.colorScheme.onSurface
                            },
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                        )
                    }

                    Surface(
                        shape = CircleShape,
                        color = sagarColors.glassSurface,
                        border = BorderStroke(0.8.dp, sagarColors.glassBorder)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(
                                onClick = { mapController.zoomOut() },
                                modifier = Modifier.size(34.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Remove,
                                    contentDescription = "Zoom out",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            IconButton(
                                onClick = { mapController.zoomIn() },
                                modifier = Modifier.size(34.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Add,
                                    contentDescription = "Zoom in",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            IconButton(
                                onClick = onRefreshNow,
                                modifier = Modifier.size(34.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Refresh,
                                    contentDescription = "Refresh live GPS",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            if (selectedRoute != null) {
                                Surface(
                                    onClick = {
                                        mapController.focusBus(selectedRoute.liveLat, selectedRoute.liveLng)
                                    },
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.padding(end = 3.dp)
                                ) {
                                    Box(
                                        modifier = Modifier.size(30.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.MyLocation,
                                            contentDescription = "Center live bus",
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

            // Quick horizontal route switcher pills
            if (quickRoutes.isNotEmpty()) {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    items(quickRoutes, key = { it.id }) { route ->
                        val isSel = route.id == selectedRoute?.id
                        FilterChip(
                            selected = isSel,
                            onClick = { onSelectRoute(route.id) },
                            label = {
                                Text(
                                    text = "${route.routeCode} · ${route.title}",
                                    style = MaterialTheme.typography.labelMedium.tabular(),
                                    maxLines = 1
                                )
                            },
                            shape = CircleShape,
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = isSel,
                                borderColor = sagarColors.glassBorder,
                                selectedBorderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)
                            ),
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = sagarColors.glassSurface,
                                labelColor = MaterialTheme.colorScheme.onSurface,
                                selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                selectedLabelColor = MaterialTheme.colorScheme.primary
                            )
                        )
                    }
                }
            }

            // Active Bus Minimal Telemetry Card
            if (selectedRoute != null) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    shape = RoundedCornerShape(22.dp),
                    color = sagarColors.glassSurface,
                    border = BorderStroke(0.8.dp, sagarColors.glassBorder)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            RouteNumberPill(
                                routeNumber = selectedRoute.routeNumber,
                                isSelected = true
                            )

                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = selectedRoute.title,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val metaLine = buildString {
                                    append(selectedRoute.busPlate)
                                    append(" · ")
                                    append(selectedRoute.driverName)
                                    selectedRoute.distanceKm?.let { dist ->
                                        append(" · ${((dist * 10).roundToInt() / 10.0)} km")
                                    }
                                }
                                Text(
                                    text = metaLine,
                                    style = MaterialTheme.typography.bodySmall.tabular(),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }

                            BusStatusBadge(
                                status = selectedRoute.status,
                                speedKmh = selectedRoute.speedKmh,
                                isFresh = selectedRoute.isFresh
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = selectedRoute.liveLocationText.ifBlank {
                                        "${selectedRoute.originLabel} → ${selectedRoute.destinationLabel}"
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.85f),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val syncHint = if (selectedRoute.lastUpdatedTime.isNotBlank()) {
                                    "Updated ${selectedRoute.lastUpdatedTime} · $lastSyncedLabel"
                                } else {
                                    lastSyncedLabel
                                }
                                Text(
                                    text = syncHint,
                                    style = MaterialTheme.typography.labelSmall.tabular(),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }

                            Spacer(modifier = Modifier.width(8.dp))

                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                // Free Google Maps Directions API intent
                                val targetLat = selectedStop?.lat ?: selectedRoute.liveLat
                                val targetLng = selectedStop?.lng ?: selectedRoute.liveLng
                                if (targetLat != 0.0 && targetLng != 0.0) {
                                    Surface(
                                        onClick = { openGoogleMapsDirections(targetLat, targetLng) },
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.primaryContainer
                                    ) {
                                        Box(
                                            modifier = Modifier.size(34.dp),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Directions,
                                                contentDescription = "Directions in Google Maps",
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                }

                                Surface(
                                    onClick = {
                                        val dial = Intent(Intent.ACTION_DIAL, "tel:${selectedRoute.driverPhone}".toUri())
                                        context.startActivity(dial)
                                    },
                                    shape = CircleShape,
                                    color = sagarColors.liveGreenSoft
                                ) {
                                    Box(
                                        modifier = Modifier.size(34.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.Call,
                                            contentDescription = "Call ${selectedRoute.driverName}",
                                            tint = sagarColors.liveGreen,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }

                                if (selectedRoute.stops.isNotEmpty()) {
                                    Surface(
                                        onClick = { stopsExpanded = !stopsExpanded },
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                        border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text(
                                                text = "${selectedRoute.stops.size} stops",
                                                style = MaterialTheme.typography.labelMedium.tabular(),
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            Icon(
                                                imageVector = if (stopsExpanded) Icons.Rounded.ExpandMore else Icons.Rounded.ExpandLess,
                                                contentDescription = if (stopsExpanded) "Collapse stops" else "Expand stops",
                                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        AnimatedVisibility(
                            visible = stopsExpanded && selectedRoute.stops.isNotEmpty(),
                            enter = expandVertically() + fadeIn(),
                            exit = shrinkVertically() + fadeOut()
                        ) {
                            Column(modifier = Modifier.padding(top = 10.dp)) {
                                HorizontalDivider(
                                    thickness = 0.6.dp,
                                    color = MaterialTheme.colorScheme.outlineVariant
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(max = 200.dp)
                                        .verticalScroll(rememberScrollState())
                                ) {
                                    StopTimeline(
                                        stops = selectedRoute.stops,
                                        selectedStopId = selectedStop?.id,
                                        onStopClick = { stop ->
                                            onSelectStop(stop)
                                            mapController.focusStop(stop.lat, stop.lng)
                                        }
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

@Preview(showBackground = true, showSystemUi = true)
@Composable
private fun LiveTrackScreenPreview() {
    SagarTrackerTheme(themeMode = SagarThemeMode.LIGHT) {
        LiveTrackScreen(
            routes = emptyList(),
            selectedRoute = null,
            selectedStop = null,
            showAllBuses = true,
            mapStyle = MapStyle.STREETS,
            themeMode = SagarThemeMode.LIGHT,
            isLiveConnected = true,
            lastSyncedLabel = "Live",
            onMapReady = {},
            onRefreshNow = {},
            onToggleTheme = {},
            onCycleMapStyle = {},
            onToggleShowAllBuses = {},
            onSelectRoute = {},
            onSelectStop = {},
            onOpenDirectory = {},
        )
    }
}
