package xyz.sagartracker.app.data

import androidx.compose.runtime.Immutable

enum class BusLiveStatus(val label: String) {
    MOVING("Moving"),
    IDLE("Idle"),
    STOPPED("Stopped"),
    INACTIVE("Offline")
}

enum class TransitCorridor(val label: String) {
    PIPLANI("Piplani"),
    KAROND("Karond"),
    KOLAR("Kolar"),
    BAIRAGARH("Bairagarh"),
    SEHORE("Sehore"),
    VIDISHA("Vidisha"),
    BERASIA("Berasia"),
    CITY("Bhopal City")
}

enum class MapStyle(val label: String) {
    STREETS("Google"),
    DARK("Dark"),
    TRAFFIC("Traffic"),
    SATELLITE("Satellite")
}

enum class MapRegionPreset(val label: String) {
    CAMPUS("SISTec"),
    BHOPAL("Bhopal"),
    MP("All MP")
}

enum class ExploreSheetTab(val label: String) {
    ROUTES("Routes"),
    NEARBY("Nearby"),
    LIVE("Live"),
    PINNED("Pinned")
}

enum class TripPlannerMode(val label: String) {
    NEARBY("Nearby Buses"),
    DISPERSAL("Dispersal · Go Home")
}

enum class MapPickTarget {
    NEARBY_ORIGIN,
    DISPERSAL_DESTINATION
}

enum class PlaceKind {
    LANDMARK,
    STOP,
    HUB,
    CUSTOM
}

@Immutable
data class LatLngPoint(
    val lat: Double,
    val lng: Double
)

@Immutable
data class OriginPoint(
    val lat: Double,
    val lng: Double,
    val label: String,
    val isLiveGps: Boolean = false
)

@Immutable
data class PlaceCandidate(
    val id: String,
    val name: String,
    val subtitle: String,
    val lat: Double,
    val lng: Double,
    val kind: PlaceKind = PlaceKind.LANDMARK
)

@Immutable
data class PlannedTrip(
    val id: String,
    val mode: TripPlannerMode,
    val route: BusRoute,
    val originLabel: String,
    val originLat: Double,
    val originLng: Double,
    val boardLabel: String,
    val boardLat: Double,
    val boardLng: Double,
    val boardStop: RouteStop?,
    val dropLabel: String,
    val dropLat: Double,
    val dropLng: Double,
    val dropStop: RouteStop?,
    val destinationLabel: String,
    val destinationLat: Double,
    val destinationLng: Double,
    val walkToBoardKm: Double,
    val walkToBoardMin: Int,
    val walkFromDropKm: Double,
    val walkFromDropMin: Int,
    val busLiveDistKm: Double?,
    val rideMin: Int,
    val totalMin: Int,
    val intermediateStops: List<RouteStop>,
    val scheduledTime: String,
    val useAutoAfterDrop: Boolean,
    val autoFromDropMin: Int
)

@Immutable
data class RouteStop(
    val id: String,
    val name: String,
    val scheduledTime: String,
    val sequence: Int,
    val lat: Double,
    val lng: Double,
    val isDestination: Boolean = false
)

@Immutable
data class BusRoute(
    val id: String,
    val routeNumber: Int,
    val routeCode: String,
    val title: String,
    val originLabel: String,
    val destinationLabel: String = "SISTec GN",
    val arrivalTime: String = "9:15 AM",
    val busPlate: String,
    val driverName: String,
    val driverPhone: String,
    val hasLiveGps: Boolean = true,
    val liveLat: Double,
    val liveLng: Double,
    val heading: Float = 0f,
    val speedKmh: Int = 0,
    val freshness: String = "Fresh",
    val status: BusLiveStatus = BusLiveStatus.STOPPED,
    val liveLocationText: String = "",
    val lastUpdatedTime: String = "",
    val corridor: TransitCorridor = TransitCorridor.CITY,
    val stops: List<RouteStop> = emptyList(),
    val geometryPolyline: List<LatLngPoint> = emptyList(),
    val distanceKm: Double? = null,
    val durationMin: Double? = null,
    val isFavorite: Boolean = false
) {
    val isFresh: Boolean
        get() = freshness.equals("Fresh", ignoreCase = true)

    val isShuttleOnly: Boolean
        get() = stops.isEmpty()

    val formattedNumber: String
        get() = routeNumber.toString().padStart(2, '0')
}

enum class AdvisoryCategory(val label: String) {
    TRAFFIC("Traffic"),
    EXAM_SPECIAL("Exam"),
    SCHEDULE("Schedule")
}

@Immutable
data class TransitAdvisory(
    val id: String,
    val title: String,
    val message: String,
    val timeAgo: String,
    val category: AdvisoryCategory,
    val affectedRouteNumber: Int? = null,
    val isUrgent: Boolean = false
)

@Immutable
data class SupervisionContact(
    val id: String,
    val roleTitle: String,
    val name: String,
    val subtitle: String,
    val phone: String
)
