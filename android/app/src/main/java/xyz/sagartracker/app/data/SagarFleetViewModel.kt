package xyz.sagartracker.app.data

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import xyz.sagartracker.app.navigation.MainTab
import xyz.sagartracker.app.ui.theme.SagarThemeMode
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class RouteFilter(val label: String) {
    ALL("All"),
    LIVE("Fresh GPS"),
    PINNED("Pinned"),
    PIPLANI("Piplani"),
    KAROND("Karond"),
    KOLAR("Kolar"),
    BAIRAGARH("Bairagarh"),
    SEHORE("Sehore"),
    VIDISHA("Vidisha"),
    BERASIA("Berasia")
}

data class SagarAppUiState(
    val isSignedIn: Boolean = false,
    val isGuestMode: Boolean = false,
    val rememberedSession: Boolean = false,
    val userIdentifier: String = "",
    val themeMode: SagarThemeMode = SagarThemeMode.DARK,
    val activeTab: MainTab = MainTab.EXPLORE,
    val routes: List<BusRoute> = emptyList(),
    val selectedRouteId: String = "route_01",
    val inspectingRouteId: String? = null,
    val selectedStop: RouteStop? = null,
    val mapStyle: MapStyle = MapStyle.DARK,
    val mapRegion: MapRegionPreset = MapRegionPreset.BHOPAL,
    val showAllBusesOnMap: Boolean = true,
    val exploreSheetTab: ExploreSheetTab = ExploreSheetTab.ROUTES,
    val isLiveConnected: Boolean = false,
    val isRefreshing: Boolean = false,
    val lastSyncedLabel: String = "Cached",
    val routeSearchQuery: String = "",
    val activeRouteFilter: RouteFilter = RouteFilter.ALL,
    val advisories: List<TransitAdvisory> = SagarFleetRepository.initialAdvisories,
    val selectedAdvisoryCategory: AdvisoryCategory? = null,
    val boardingReminderEnabled: Boolean = true,
    val delayAlertsEnabled: Boolean = true,
    val helpdeskSearchQuery: String = "",
    // Multimodal Trip Planner state
    val plannerMode: TripPlannerMode = TripPlannerMode.NEARBY,
    val plannerOrigin: OriginPoint = OriginPoint(23.2356, 77.4017, "New Market (Default)"),
    val isLocatingGps: Boolean = false,
    val locationStatusNote: String? = null,
    val dispersalQuery: String = "",
    val dispersalDestination: PlaceCandidate? = null,
    val remotePlaceSuggestions: List<PlaceCandidate> = emptyList(),
    val activeTripPreview: PlannedTrip? = null,
    val mapPickTarget: MapPickTarget? = null
) {
    val selectedRoute: BusRoute?
        get() = routes.firstOrNull { it.id == selectedRouteId } ?: routes.firstOrNull()

    val inspectingRoute: BusRoute?
        get() = inspectingRouteId?.let { id -> routes.firstOrNull { it.id == id } }

    val freshCount: Int
        get() = routes.count { it.isFresh }

    val movingCount: Int
        get() = routes.count { it.status == BusLiveStatus.MOVING }

    val pinnedRoutes: List<BusRoute>
        get() = routes.filter { it.isFavorite }

    val filteredRoutes: List<BusRoute>
        get() {
            val q = routeSearchQuery.trim().lowercase()
            return routes.filter { route ->
                val matchesTab = when (exploreSheetTab) {
                    ExploreSheetTab.ROUTES -> true
                    ExploreSheetTab.NEARBY -> true
                    ExploreSheetTab.LIVE -> route.isFresh || route.status == BusLiveStatus.MOVING
                    ExploreSheetTab.PINNED -> route.isFavorite
                }
                val matchesFilter = when (activeRouteFilter) {
                    RouteFilter.ALL -> true
                    RouteFilter.LIVE -> route.isFresh
                    RouteFilter.PINNED -> route.isFavorite
                    RouteFilter.PIPLANI -> route.corridor == TransitCorridor.PIPLANI
                    RouteFilter.KAROND -> route.corridor == TransitCorridor.KAROND
                    RouteFilter.KOLAR -> route.corridor == TransitCorridor.KOLAR
                    RouteFilter.BAIRAGARH -> route.corridor == TransitCorridor.BAIRAGARH
                    RouteFilter.SEHORE -> route.corridor == TransitCorridor.SEHORE
                    RouteFilter.VIDISHA -> route.corridor == TransitCorridor.VIDISHA
                    RouteFilter.BERASIA -> route.corridor == TransitCorridor.BERASIA
                }
                val matchesQuery = q.isEmpty() ||
                    route.title.lowercase().contains(q) ||
                    route.originLabel.lowercase().contains(q) ||
                    route.driverName.lowercase().contains(q) ||
                    route.busPlate.lowercase().contains(q) ||
                    "route ${route.routeNumber}".contains(q) ||
                    "r${route.formattedNumber}".contains(q) ||
                    route.routeNumber.toString() == q ||
                    route.stops.any { it.name.lowercase().contains(q) }
                matchesTab && matchesFilter && matchesQuery
            }
        }

    val nearbyBusPlans: List<PlannedTrip>
        get() = TripPlanner.findNearbyBuses(plannerOrigin, routes, limit = 15)

    val dispersalPlans: List<PlannedTrip>
        get() = dispersalDestination?.let { dest ->
            TripPlanner.planDispersalTrips(dest, routes, limit = 12)
        }.orEmpty()

    val placeSuggestions: List<PlaceCandidate>
        get() {
            val local = TripPlanner.searchPlaces(dispersalQuery, routes)
            val seen = local.map { it.name.lowercase() }.toMutableSet()
            val merged = local.toMutableList()
            remotePlaceSuggestions.forEach { remote ->
                if (seen.add(remote.name.lowercase())) {
                    merged.add(remote)
                }
            }
            return merged.take(10)
        }

    val filteredAdvisories: List<TransitAdvisory>
        get() = if (selectedAdvisoryCategory == null) {
            advisories
        } else {
            advisories.filter { it.category == selectedAdvisoryCategory }
        }
}

class SagarFleetViewModel(application: Application) : AndroidViewModel(application) {

    private val prefs = application.getSharedPreferences("sagar_tracker_prefs", Application.MODE_PRIVATE)

    private val _uiState = MutableStateFlow(loadInitialUiState(application))
    val uiState: StateFlow<SagarAppUiState> = _uiState.asStateFlow()

    private fun loadInitialUiState(application: Application): SagarAppUiState {
        val savedSignedIn = prefs.getBoolean("is_signed_in", false)
        val savedUser = prefs.getString("user_identifier", "").orEmpty()
        val savedThemeName = prefs.getString("theme_mode", SagarThemeMode.DARK.name)
        val savedTheme = runCatching {
            SagarThemeMode.valueOf(savedThemeName ?: SagarThemeMode.DARK.name)
        }.getOrDefault(SagarThemeMode.DARK)
        val savedFavs = prefs.getStringSet("favorite_route_ids", null)
            ?: setOf("route_01", "route_02", "route_07")
        val initialMapStyle = if (savedTheme == SagarThemeMode.LIGHT) MapStyle.STREETS else MapStyle.DARK

        val seeded = SagarFleetRepository.loadSeedData(application).map { route ->
            route.copy(isFavorite = route.id in savedFavs)
        }

        return SagarAppUiState(
            isSignedIn = savedSignedIn && savedUser.isNotBlank(),
            isGuestMode = false,
            rememberedSession = savedSignedIn && savedUser.isNotBlank(),
            userIdentifier = if (savedSignedIn) savedUser else "",
            themeMode = savedTheme,
            mapStyle = initialMapStyle,
            routes = seeded
        )
    }

    private val geometryCache = mutableMapOf<String, ApiRouteGeometryResponse>()
    private var rawRoutesCache: List<ApiRouteDto> = emptyList()
    private var geometryJob: Job? = null
    private var geocodeJob: Job? = null
    private val timeFormat = SimpleDateFormat("hh:mm a", Locale.getDefault())

    init {
        startLiveTelemetryLoop()
        fetchGeometryForRoute(_uiState.value.selectedRouteId)
    }

    private fun startLiveTelemetryLoop() {
        viewModelScope.launch {
            syncLiveRoutesAndFleet()
            while (isActive) {
                delay(5000L)
                if (_uiState.value.isSignedIn) {
                    syncLiveFleetOnly()
                }
            }
        }
    }

    fun onMapReady() {
        viewModelScope.launch {
            syncLiveRoutesAndFleet()
            fetchGeometryForRoute(_uiState.value.selectedRouteId)
        }
    }

    fun refreshLiveNow() {
        viewModelScope.launch {
            _uiState.update { it.copy(isRefreshing = true) }
            syncLiveRoutesAndFleet()
            fetchGeometryForRoute(_uiState.value.selectedRouteId)
            _uiState.update { it.copy(isRefreshing = false) }
        }
    }

    private suspend fun syncLiveRoutesAndFleet() {
        val routesResp = SagarApiClient.fetchRoutes()
        val busResp = SagarApiClient.fetchLiveFleet()

        if (routesResp != null && routesResp.routes.isNotEmpty()) {
            rawRoutesCache = routesResp.routes
            val currentFavs = _uiState.value.routes.filter { it.isFavorite }.map { it.id }.toSet()
                .ifEmpty { setOf("route_01", "route_02", "route_07") }
            val merged = SagarFleetRepository.mergeRoutesAndTelemetry(
                routes = rawRoutesCache,
                fleet = busResp?.fleet.orEmpty(),
                favoriteIds = currentFavs,
                geometries = geometryCache
            )
            _uiState.update { state ->
                state.copy(
                    routes = merged,
                    isLiveConnected = true,
                    lastSyncedLabel = if (busResp != null) "Live · ${timeFormat.format(Date())}" else state.lastSyncedLabel
                )
            }
        } else if (busResp != null && busResp.fleet.isNotEmpty()) {
            _uiState.update { state ->
                state.copy(
                    routes = SagarFleetRepository.applyTelemetry(state.routes, busResp.fleet),
                    isLiveConnected = true,
                    lastSyncedLabel = "Live · ${timeFormat.format(Date())}"
                )
            }
        }
    }

    private suspend fun syncLiveFleetOnly() {
        val busResp = SagarApiClient.fetchLiveFleet() ?: return
        if (busResp.fleet.isEmpty()) return
        _uiState.update { state ->
            state.copy(
                routes = SagarFleetRepository.applyTelemetry(state.routes, busResp.fleet),
                isLiveConnected = true,
                lastSyncedLabel = "Live · ${timeFormat.format(Date())}"
            )
        }
    }

    private fun fetchGeometryForRoute(routeId: String) {
        if (routeId.isBlank()) return
        val cached = geometryCache[routeId]
        if (cached != null) {
            applyGeometryToRoute(routeId, cached)
            return
        }
        geometryJob?.cancel()
        geometryJob = viewModelScope.launch {
            val geom = SagarApiClient.fetchRouteGeometry(routeId) ?: return@launch
            geometryCache[routeId] = geom
            applyGeometryToRoute(routeId, geom)
        }
    }

    private fun applyGeometryToRoute(routeId: String, geom: ApiRouteGeometryResponse) {
        val polyPoints = geom.polyline.mapNotNull { pair ->
            if (pair.size >= 2) LatLngPoint(pair[0], pair[1]) else null
        }
        _uiState.update { state ->
            state.copy(
                routes = state.routes.map { route ->
                    if (route.id == routeId) {
                        route.copy(
                            geometryPolyline = polyPoints,
                            distanceKm = geom.distanceKm,
                            durationMin = geom.durationMin
                        )
                    } else {
                        route
                    }
                }
            )
        }
    }

    fun signIn(identifier: String, rememberMe: Boolean = true) {
        val cleanId = identifier.trim()
        prefs.edit()
            .putBoolean("is_signed_in", rememberMe)
            .putString("user_identifier", if (rememberMe) cleanId else "")
            .apply()
        _uiState.update {
            it.copy(
                isSignedIn = true,
                isGuestMode = false,
                rememberedSession = rememberMe,
                userIdentifier = cleanId,
                activeTab = MainTab.EXPLORE
            )
        }
    }

    fun continueAsGuest() {
        prefs.edit()
            .putBoolean("is_signed_in", false)
            .remove("user_identifier")
            .apply()
        _uiState.update {
            it.copy(
                isSignedIn = true,
                isGuestMode = true,
                rememberedSession = false,
                userIdentifier = "Guest",
                activeTab = MainTab.EXPLORE
            )
        }
    }

    fun signOut() {
        prefs.edit()
            .putBoolean("is_signed_in", false)
            .remove("user_identifier")
            .apply()
        viewModelScope.launch {
            SagarApiClient.logout()
        }
        _uiState.update {
            it.copy(
                isSignedIn = false,
                isGuestMode = false,
                rememberedSession = false,
                userIdentifier = "",
                activeTab = MainTab.EXPLORE,
                inspectingRouteId = null,
                activeTripPreview = null,
                mapPickTarget = null
            )
        }
    }

    fun selectTab(tab: MainTab) {
        _uiState.update {
            it.copy(
                activeTab = tab,
                mapPickTarget = if (tab != MainTab.EXPLORE) null else it.mapPickTarget
            )
        }
    }

    fun toggleThemeMode() {
        _uiState.update { state ->
            val nextTheme = if (state.themeMode == SagarThemeMode.DARK) {
                SagarThemeMode.LIGHT
            } else {
                SagarThemeMode.DARK
            }
            val nextMap = when {
                nextTheme == SagarThemeMode.LIGHT && state.mapStyle == MapStyle.DARK -> MapStyle.STREETS
                nextTheme == SagarThemeMode.DARK && state.mapStyle == MapStyle.STREETS -> MapStyle.DARK
                else -> state.mapStyle
            }
            prefs.edit().putString("theme_mode", nextTheme.name).apply()
            state.copy(themeMode = nextTheme, mapStyle = nextMap)
        }
    }

    fun setThemeMode(mode: SagarThemeMode) {
        _uiState.update { state ->
            val nextMap = when {
                mode == SagarThemeMode.LIGHT && state.mapStyle == MapStyle.DARK -> MapStyle.STREETS
                mode == SagarThemeMode.DARK && state.mapStyle == MapStyle.STREETS -> MapStyle.DARK
                else -> state.mapStyle
            }
            prefs.edit().putString("theme_mode", mode.name).apply()
            state.copy(themeMode = mode, mapStyle = nextMap)
        }
    }

    fun selectExploreSheetTab(tab: ExploreSheetTab) {
        _uiState.update { it.copy(exploreSheetTab = tab, inspectingRouteId = null) }
    }

    fun selectMapRegion(region: MapRegionPreset) {
        _uiState.update { it.copy(mapRegion = region) }
    }

    fun openRouteInspector(routeId: String) {
        _uiState.update {
            it.copy(
                selectedRouteId = routeId,
                inspectingRouteId = routeId,
                selectedStop = null,
                activeTripPreview = null
            )
        }
        fetchGeometryForRoute(routeId)
    }

    fun closeRouteInspector() {
        _uiState.update { it.copy(inspectingRouteId = null) }
    }

    fun selectRouteAndTrack(routeId: String) {
        _uiState.update {
            it.copy(
                selectedRouteId = routeId,
                inspectingRouteId = routeId,
                selectedStop = null,
                activeTripPreview = null,
                activeTab = MainTab.EXPLORE
            )
        }
        fetchGeometryForRoute(routeId)
    }

    fun selectRouteOnMap(routeId: String) {
        _uiState.update {
            it.copy(
                selectedRouteId = routeId,
                inspectingRouteId = routeId,
                selectedStop = null
            )
        }
        fetchGeometryForRoute(routeId)
    }

    fun selectStop(stop: RouteStop) {
        _uiState.update { it.copy(selectedStop = stop) }
    }

    fun cycleMapStyle() {
        _uiState.update { state ->
            val values = MapStyle.entries
            val next = values[(values.indexOf(state.mapStyle) + 1) % values.size]
            state.copy(mapStyle = next)
        }
    }

    fun toggleShowAllBuses() {
        _uiState.update { it.copy(showAllBusesOnMap = !it.showAllBusesOnMap) }
    }

    fun updateRouteSearch(query: String) {
        _uiState.update { it.copy(routeSearchQuery = query) }
    }

    fun selectRouteFilter(filter: RouteFilter) {
        _uiState.update { it.copy(activeRouteFilter = filter) }
    }

    fun toggleFavorite(routeId: String) {
        _uiState.update { state ->
            val updated = state.routes.map { route ->
                if (route.id == routeId) route.copy(isFavorite = !route.isFavorite) else route
            }
            val favIds = updated.filter { it.isFavorite }.map { it.id }.toSet()
            prefs.edit().putStringSet("favorite_route_ids", favIds).apply()
            state.copy(routes = updated)
        }
    }

    fun selectAdvisoryCategory(category: AdvisoryCategory?) {
        _uiState.update { it.copy(selectedAdvisoryCategory = category) }
    }

    fun setBoardingReminder(enabled: Boolean) {
        _uiState.update { it.copy(boardingReminderEnabled = enabled) }
    }

    fun setDelayAlerts(enabled: Boolean) {
        _uiState.update { it.copy(delayAlertsEnabled = enabled) }
    }

    fun updateHelpdeskSearch(query: String) {
        _uiState.update { it.copy(helpdeskSearchQuery = query) }
    }

    // --- Multimodal Trip Planner Actions ---

    fun selectPlannerMode(mode: TripPlannerMode) {
        _uiState.update { it.copy(plannerMode = mode) }
    }

    fun setPlannerOrigin(origin: OriginPoint, note: String? = null) {
        _uiState.update {
            it.copy(
                plannerOrigin = origin,
                isLocatingGps = false,
                locationStatusNote = note
            )
        }
    }

    fun setLocatingGps(locating: Boolean, note: String? = null) {
        _uiState.update { it.copy(isLocatingGps = locating, locationStatusNote = note) }
    }

    fun updateDispersalQuery(query: String) {
        _uiState.update {
            it.copy(
                dispersalQuery = query,
                dispersalDestination = if (query.isBlank()) null else it.dispersalDestination
            )
        }
        geocodeJob?.cancel()
        val clean = query.trim()
        if (clean.length < 3) {
            _uiState.update { it.copy(remotePlaceSuggestions = emptyList()) }
            return
        }
        val localCount = TripPlanner.searchPlaces(clean, _uiState.value.routes).size
        if (localCount >= 3) {
            _uiState.update { it.copy(remotePlaceSuggestions = emptyList()) }
            return
        }
        geocodeJob = viewModelScope.launch {
            delay(350L)
            val remote = SagarApiClient.geocodeBhopalPlace(clean)
            _uiState.update { it.copy(remotePlaceSuggestions = remote) }
        }
    }

    fun selectDispersalDestination(place: PlaceCandidate) {
        _uiState.update {
            it.copy(
                dispersalDestination = place,
                dispersalQuery = place.name,
                remotePlaceSuggestions = emptyList()
            )
        }
    }

    fun clearDispersalDestination() {
        _uiState.update {
            it.copy(
                dispersalDestination = null,
                dispersalQuery = "",
                remotePlaceSuggestions = emptyList(),
                activeTripPreview = null
            )
        }
    }

    fun previewTripOnMap(trip: PlannedTrip) {
        _uiState.update {
            it.copy(
                activeTripPreview = trip,
                selectedRouteId = trip.route.id,
                inspectingRouteId = trip.route.id,
                selectedStop = trip.boardStop ?: trip.dropStop,
                activeTab = MainTab.EXPLORE
            )
        }
        fetchGeometryForRoute(trip.route.id)
    }

    fun clearTripPreview() {
        _uiState.update { it.copy(activeTripPreview = null) }
    }

    fun startMapPick(target: MapPickTarget) {
        _uiState.update {
            it.copy(
                mapPickTarget = target,
                activeTab = MainTab.EXPLORE
            )
        }
    }

    fun cancelMapPick() {
        _uiState.update {
            it.copy(
                mapPickTarget = null,
                activeTab = MainTab.PLAN_TRIP
            )
        }
    }

    fun confirmMapPickedLocation(lat: Double, lng: Double) {
        val target = _uiState.value.mapPickTarget ?: return
        val formattedCoord = String.format(Locale.US, "%.4f, %.4f", lat, lng)
        when (target) {
            MapPickTarget.NEARBY_ORIGIN -> {
                _uiState.update {
                    it.copy(
                        plannerMode = TripPlannerMode.NEARBY,
                        plannerOrigin = OriginPoint(lat, lng, "Picked Point ($formattedCoord)"),
                        locationStatusNote = "Origin pinned from map",
                        mapPickTarget = null,
                        activeTab = MainTab.PLAN_TRIP
                    )
                }
            }
            MapPickTarget.DISPERSAL_DESTINATION -> {
                val place = PlaceCandidate(
                    id = "picked-$formattedCoord",
                    name = "Map Pin ($formattedCoord)",
                    subtitle = "Custom map destination",
                    lat = lat,
                    lng = lng,
                    kind = PlaceKind.CUSTOM
                )
                _uiState.update {
                    it.copy(
                        plannerMode = TripPlannerMode.DISPERSAL,
                        dispersalDestination = place,
                        dispersalQuery = place.name,
                        mapPickTarget = null,
                        activeTab = MainTab.PLAN_TRIP
                    )
                }
            }
        }
    }
}
