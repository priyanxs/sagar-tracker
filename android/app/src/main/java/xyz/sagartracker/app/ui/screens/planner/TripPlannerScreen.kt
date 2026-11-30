package xyz.sagartracker.app.ui.screens.planner

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.material.icons.automirrored.rounded.DirectionsWalk
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Directions
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.LocalTaxi
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import xyz.sagartracker.app.data.MapPickTarget
import xyz.sagartracker.app.data.OriginPoint
import xyz.sagartracker.app.data.PlaceCandidate
import xyz.sagartracker.app.data.PlannedTrip
import xyz.sagartracker.app.data.TripPlanner
import xyz.sagartracker.app.data.TripPlannerMode
import xyz.sagartracker.app.ui.components.AnimatedSlidingSegmentedBar
import xyz.sagartracker.app.ui.components.BusStatusBadge
import xyz.sagartracker.app.ui.components.RouteNumberPill
import xyz.sagartracker.app.ui.components.ThemeTogglePill
import xyz.sagartracker.app.ui.theme.LocalSagarColors
import xyz.sagartracker.app.ui.theme.SagarThemeMode
import xyz.sagartracker.app.ui.theme.tabular

@Composable
fun TripPlannerScreen(
    plannerMode: TripPlannerMode,
    plannerOrigin: OriginPoint,
    isLocatingGps: Boolean,
    locationStatusNote: String?,
    nearbyPlans: List<PlannedTrip>,
    dispersalQuery: String,
    dispersalDestination: PlaceCandidate?,
    placeSuggestions: List<PlaceCandidate>,
    dispersalPlans: List<PlannedTrip>,
    themeMode: SagarThemeMode,
    onToggleTheme: () -> Unit,
    onSelectMode: (TripPlannerMode) -> Unit,
    onSetOrigin: (OriginPoint, String?) -> Unit,
    onSetLocatingGps: (Boolean, String?) -> Unit,
    onDispersalQueryChange: (String) -> Unit,
    onSelectDispersalDestination: (PlaceCandidate) -> Unit,
    onClearDispersalDestination: () -> Unit,
    onStartMapPick: (MapPickTarget) -> Unit,
    onPreviewTripOnMap: (PlannedTrip) -> Unit,
    onTrackRouteLive: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val sagarColors = LocalSagarColors.current
    var expandedTripIds by remember { mutableStateOf(setOf<String>()) }

    fun toggleTripStops(id: String) {
        expandedTripIds = if (id in expandedTripIds) {
            expandedTripIds - id
        } else {
            expandedTripIds + id
        }
    }

    @SuppressLint("MissingPermission")
    fun readBestAndroidLocation() {
        onSetLocatingGps(true, "Checking Android GPS…")
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (lm == null) {
            onSetLocatingGps(false, "Location service unavailable — choose a Bhopal landmark below.")
            return
        }
        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        )
        var bestLoc: Location? = null
        for (provider in providers) {
            val loc = runCatching { lm.getLastKnownLocation(provider) }.getOrNull()
            if (loc != null && (bestLoc == null || loc.accuracy < bestLoc.accuracy)) {
                bestLoc = loc
            }
        }
        if (bestLoc != null) {
            onSetOrigin(
                OriginPoint(bestLoc.latitude, bestLoc.longitude, "Your Live GPS", isLiveGps = true),
                "Located via Android GPS"
            )
        } else {
            onSetLocatingGps(false, "No GPS fix yet — tap Pick on Map or pick a Bhopal hub below.")
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = (grants[Manifest.permission.ACCESS_FINE_LOCATION] == true) ||
            (grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true)
        if (granted) {
            readBestAndroidLocation()
        } else {
            onSetLocatingGps(false, "Location permission denied — pick origin on map or quick chip.")
        }
    }

    fun requestLiveGps() {
        val hasFine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (hasFine || hasCoarse) {
            readBestAndroidLocation()
        } else {
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    fun openGoogleWalkOrDriveDirections(
        startLat: Double,
        startLng: Double,
        endLat: Double,
        endLng: Double,
        walking: Boolean
    ) {
        val mode = if (walking) "walking" else "driving"
        val url = "https://www.google.com/maps/dir/?api=1&origin=$startLat,$startLng&destination=$endLat,$endLng&travelmode=$mode"
        context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri()))
    }

    val modeOptions = remember {
        listOf(
            TripPlannerMode.NEARBY to "Nearby Buses",
            TripPlannerMode.DISPERSAL to "Dispersal · Go Home"
        )
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .statusBarsPadding()
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Plan Trip",
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Text(
                    text = "Walk-to-bus & college dispersal finder",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            ThemeTogglePill(themeMode = themeMode, onToggle = onToggleTheme)
        }

        // Animated 2-mode pill toggle
        AnimatedSlidingSegmentedBar(
            options = modeOptions,
            selected = plannerMode,
            onSelect = onSelectMode,
            height = 44.dp,
            modifier = Modifier.padding(horizontal = 16.dp)
        )

        Spacer(modifier = Modifier.height(12.dp))

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 104.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (plannerMode == TripPlannerMode.NEARBY) {
                item(key = "nearby_origin_card") {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.MyLocation,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Starting from: ${plannerOrigin.label}",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = locationStatusNote ?: "Sorted by shortest walk to boarding stop",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Surface(
                                    onClick = { requestLiveGps() },
                                    modifier = Modifier.weight(1f),
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primary
                                ) {
                                    Row(
                                        modifier = Modifier.padding(vertical = 10.dp),
                                        horizontalArrangement = Arrangement.Center,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        if (isLocatingGps) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(15.dp),
                                                color = MaterialTheme.colorScheme.onPrimary,
                                                strokeWidth = 2.dp
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Rounded.MyLocation,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onPrimary,
                                                modifier = Modifier.size(15.dp)
                                            )
                                        }
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = "Use My GPS",
                                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                            color = MaterialTheme.colorScheme.onPrimary
                                        )
                                    }
                                }

                                Surface(
                                    onClick = { onStartMapPick(MapPickTarget.NEARBY_ORIGIN) },
                                    modifier = Modifier.weight(1f),
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(vertical = 10.dp),
                                        horizontalArrangement = Arrangement.Center,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.Place,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = "Pick on Map",
                                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                }
                            }

                            LazyRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                items(TripPlanner.quickOriginPresets, key = { it.label }) { preset ->
                                    val isSel = plannerOrigin.label == preset.label
                                    FilterChip(
                                        selected = isSel,
                                        onClick = { onSetOrigin(preset, "Quick Bhopal origin selected") },
                                        label = {
                                            Text(preset.label, style = MaterialTheme.typography.labelSmall)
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
                        }
                    }
                }

                item(key = "nearby_results_header") {
                    Text(
                        text = "Closest Boarding Buses (${nearbyPlans.size})",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }

                items(nearbyPlans, key = { it.id }) { trip ->
                    MultimodalTripCard(
                        trip = trip,
                        isStopsExpanded = trip.id in expandedTripIds,
                        onToggleStops = { toggleTripStops(trip.id) },
                        onWalkDirections = {
                            openGoogleWalkOrDriveDirections(
                                startLat = trip.originLat,
                                startLng = trip.originLng,
                                endLat = trip.boardLat,
                                endLng = trip.boardLng,
                                walking = true
                            )
                        },
                        onPreviewOnMap = { onPreviewTripOnMap(trip) },
                        onTrackLive = { onTrackRouteLive(trip.route.id) }
                    )
                }
            } else {
                // Dispersal · Go Home Mode
                item(key = "dispersal_search_card") {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.DirectionsBus,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Column {
                                    Text(
                                        text = "Departing SISTec GN Campus",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "College dispersal at 01:45 PM & 05:15 PM",
                                        style = MaterialTheme.typography.bodySmall.tabular(),
                                        color = sagarColors.skyBlue
                                    )
                                }
                            }

                            OutlinedTextField(
                                value = dispersalQuery,
                                onValueChange = onDispersalQueryChange,
                                modifier = Modifier.fillMaxWidth(),
                                placeholder = { Text("Where do you want to go? (e.g. New Market)") },
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Rounded.Search,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                },
                                trailingIcon = {
                                    if (dispersalQuery.isNotEmpty()) {
                                        IconButton(onClick = onClearDispersalDestination) {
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

                            Surface(
                                onClick = { onStartMapPick(MapPickTarget.DISPERSAL_DESTINATION) },
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 9.dp),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Place,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "Pick Destination on Map",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }

                            // Suggestions dropdown / popular quick pills
                            if (dispersalDestination == null) {
                                Text(
                                    text = if (dispersalQuery.isBlank()) "Popular Bhopal Destinations" else "Matching Places",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    placeSuggestions.forEach { place ->
                                        Surface(
                                            onClick = { onSelectDispersalDestination(place) },
                                            shape = RoundedCornerShape(14.dp),
                                            color = MaterialTheme.colorScheme.surfaceContainer,
                                            border = BorderStroke(0.7.dp, MaterialTheme.colorScheme.outlineVariant)
                                        ) {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.Place,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(17.dp)
                                                )
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(
                                                        text = place.name,
                                                        style = MaterialTheme.typography.titleSmall,
                                                        color = MaterialTheme.colorScheme.onSurface,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis
                                                    )
                                                    Text(
                                                        text = place.subtitle,
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis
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

                if (dispersalDestination != null) {
                    item(key = "dispersal_results_header") {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "Buses near ${dispersalDestination.name} (${dispersalPlans.size})",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onBackground,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(onClick = onClearDispersalDestination) {
                                Text("Change")
                            }
                        }
                    }

                    items(dispersalPlans, key = { it.id }) { trip ->
                        MultimodalTripCard(
                            trip = trip,
                            isStopsExpanded = trip.id in expandedTripIds,
                            onToggleStops = { toggleTripStops(trip.id) },
                            onWalkDirections = {
                                openGoogleWalkOrDriveDirections(
                                    startLat = trip.dropLat,
                                    startLng = trip.dropLng,
                                    endLat = trip.destinationLat,
                                    endLng = trip.destinationLng,
                                    walking = !trip.useAutoAfterDrop
                                )
                            },
                            onPreviewOnMap = { onPreviewTripOnMap(trip) },
                            onTrackLive = { onTrackRouteLive(trip.route.id) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MultimodalTripCard(
    trip: PlannedTrip,
    isStopsExpanded: Boolean,
    onToggleStops: () -> Unit,
    onWalkDirections: () -> Unit,
    onPreviewOnMap: () -> Unit,
    onTrackLive: () -> Unit
) {
    val sagarColors = LocalSagarColors.current
    val isNearby = trip.mode == TripPlannerMode.NEARBY

    Surface(
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(0.9.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            // Top Summary Header: ETA + Direct + Distance highlight
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "~${trip.totalMin} min",
                        style = MaterialTheme.typography.titleLarge.tabular().copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primaryContainer
                    ) {
                        Text(
                            text = if (isNearby) "Walk + Bus" else if (trip.useAutoAfterDrop) "Bus + Auto" else "Bus + Walk",
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }

                val distLabel = if (isNearby) {
                    "${TripPlanner.formatDistanceKm(trip.walkToBoardKm)} walk"
                } else {
                    "${TripPlanner.formatDistanceKm(trip.walkFromDropKm)} from drop"
                }
                Text(
                    text = distLabel,
                    style = MaterialTheme.typography.labelMedium.tabular().copy(fontWeight = FontWeight.Bold),
                    color = sagarColors.warningAmber
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Leg 1 (Nearby): Walk to boarding stop
            if (isNearby) {
                TransitStepRow(
                    icon = Icons.AutoMirrored.Rounded.DirectionsWalk,
                    accentColor = sagarColors.warningAmber,
                    showConnectorBelow = true
                ) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        border = BorderStroke(0.7.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Walk to ${trip.boardLabel}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${trip.walkToBoardMin} min · ${TripPlanner.formatDistanceKm(trip.walkToBoardKm)}",
                                    style = MaterialTheme.typography.bodySmall.tabular(),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Surface(
                                onClick = onWalkDirections,
                                shape = CircleShape,
                                color = sagarColors.warningAmberSoft
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Directions,
                                        contentDescription = "Walking directions",
                                        tint = sagarColors.warningAmber,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = "Walk",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                        color = sagarColors.warningAmber
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Bus Leg
            TransitStepRow(
                icon = Icons.Rounded.DirectionsBus,
                accentColor = MaterialTheme.colorScheme.primary,
                showConnectorBelow = !isNearby
            ) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceContainer,
                    border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f))
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                RouteNumberPill(routeNumber = trip.route.routeNumber, isSelected = true)
                                Column {
                                    Text(
                                        text = trip.route.title,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "Scheduled ${trip.scheduledTime}",
                                        style = MaterialTheme.typography.labelSmall.tabular(),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            BusStatusBadge(
                                status = trip.route.status,
                                speedKmh = trip.route.speedKmh,
                                isFresh = trip.route.isFresh
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Text(
                            text = "From ${trip.boardLabel}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "To ${trip.dropLabel}",
                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                            color = MaterialTheme.colorScheme.primary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            val stopCount = trip.intermediateStops.size
                            if (stopCount > 0) {
                                Surface(
                                    onClick = onToggleStops,
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                                    ) {
                                        Text(
                                            text = if (stopCount == 1) "1 Stop" else "$stopCount Stops",
                                            style = MaterialTheme.typography.labelSmall.tabular().copy(fontWeight = FontWeight.Bold),
                                            color = sagarColors.warningAmber
                                        )
                                        Icon(
                                            imageVector = if (isStopsExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                                            contentDescription = null,
                                            tint = sagarColors.warningAmber,
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                }
                            } else {
                                Spacer(modifier = Modifier.width(1.dp))
                            }

                            Text(
                                text = "~${trip.rideMin} min ride",
                                style = MaterialTheme.typography.labelMedium.tabular(),
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        AnimatedVisibility(
                            visible = isStopsExpanded && trip.intermediateStops.isNotEmpty(),
                            enter = expandVertically() + fadeIn(),
                            exit = shrinkVertically() + fadeOut()
                        ) {
                            Column(modifier = Modifier.padding(top = 8.dp)) {
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                Spacer(modifier = Modifier.height(6.dp))
                                trip.intermediateStops.forEachIndexed { idx, stop ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 3.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = if (isNearby) {
                                                "${idx + 1}. ${stop.name}"
                                            } else {
                                                "Stop ${idx + 1} · ${stop.name}"
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f)
                                        )
                                        if (isNearby && stop.scheduledTime.isNotBlank()) {
                                            Text(
                                                text = stop.scheduledTime,
                                                style = MaterialTheme.typography.labelSmall.tabular(),
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Surface(
                                onClick = onPreviewOnMap,
                                modifier = Modifier.weight(1f),
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant)
                            ) {
                                Row(
                                    modifier = Modifier.padding(vertical = 8.dp),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Map,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Spacer(modifier = Modifier.width(5.dp))
                                    Text(
                                        text = if (isNearby) "Preview Walk" else "View Route",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }

                            Surface(
                                onClick = onTrackLive,
                                modifier = Modifier.weight(1f),
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary
                            ) {
                                Row(
                                    modifier = Modifier.padding(vertical = 8.dp),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.MyLocation,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onPrimary,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Spacer(modifier = Modifier.width(5.dp))
                                    Text(
                                        text = "Track Live",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Final Leg (Dispersal): Walk or Auto to Destination
            if (!isNearby) {
                TransitStepRow(
                    icon = if (trip.useAutoAfterDrop) Icons.Rounded.LocalTaxi else Icons.AutoMirrored.Rounded.DirectionsWalk,
                    accentColor = sagarColors.skyBlue,
                    showConnectorBelow = true
                ) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        border = BorderStroke(0.7.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (trip.useAutoAfterDrop) {
                                        "Auto / Cab to ${trip.destinationLabel}"
                                    } else {
                                        "Walk to ${trip.destinationLabel}"
                                    },
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val legTime = if (trip.useAutoAfterDrop) trip.autoFromDropMin else trip.walkFromDropMin
                                Text(
                                    text = "$legTime min · ${TripPlanner.formatDistanceKm(trip.walkFromDropKm)}",
                                    style = MaterialTheme.typography.bodySmall.tabular(),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Surface(
                                onClick = onWalkDirections,
                                shape = CircleShape,
                                color = sagarColors.skyBlueSoft
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Directions,
                                        contentDescription = "Directions",
                                        tint = sagarColors.skyBlue,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = "Go",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                        color = sagarColors.skyBlue
                                    )
                                }
                            }
                        }
                    }
                }

                // Destination Flag
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(26.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primaryContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Flag,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                    Text(
                        text = trip.destinationLabel,
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }
    }
}

@Composable
private fun TransitStepRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    accentColor: androidx.compose.ui.graphics.Color,
    showConnectorBelow: Boolean,
    content: @Composable () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min),
        verticalAlignment = Alignment.Top
    ) {
        Column(
            modifier = Modifier
                .width(26.dp)
                .fillMaxHeight(),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .size(26.dp)
                    .clip(CircleShape)
                    .background(accentColor.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = accentColor,
                    modifier = Modifier.size(14.dp)
                )
            }
            if (showConnectorBelow) {
                Box(
                    modifier = Modifier
                        .width(2.dp)
                        .weight(1f)
                        .padding(vertical = 3.dp)
                        .background(accentColor.copy(alpha = 0.4f))
                )
            }
        }
        Spacer(modifier = Modifier.width(10.dp))
        Box(
            modifier = Modifier
                .weight(1f)
                .padding(bottom = if (showConnectorBelow) 10.dp else 0.dp)
        ) {
            content()
        }
    }
}
