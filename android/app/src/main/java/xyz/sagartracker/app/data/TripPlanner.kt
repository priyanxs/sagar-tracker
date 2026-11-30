package xyz.sagartracker.app.data

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

object TripPlanner {

    private const val ROAD_DETOUR_FACTOR = 1.24
    private const val WALK_KM_PER_HOUR = 4.8
    private const val AUTO_KM_PER_HOUR = 24.0
    private const val BUS_KM_PER_HOUR = 26.0

    val bhopalPlaces: List<PlaceCandidate> = listOf(
        PlaceCandidate("place-new-market", "New Market", "TT Nagar · Major shopping hub", 23.2356, 77.4017),
        PlaceCandidate("place-db-mall", "DB City Mall", "MP Nagar Zone 1 · Arera Hills", 23.2332, 77.4344),
        PlaceCandidate("place-mp-nagar-1", "MP Nagar Zone 1", "Maharana Pratap Nagar", 23.2334, 77.4316),
        PlaceCandidate("place-mp-nagar-2", "MP Nagar Zone 2", "Coaching & Commercial Hub", 23.2303, 77.4368),
        PlaceCandidate("place-rkmp", "Rani Kamlapati Station", "Habibganj Railway Station", 23.2297, 77.4388),
        PlaceCandidate("place-bhopal-jn", "Bhopal Junction", "Main Railway Station · Platform 1–6", 23.2683, 77.4133),
        PlaceCandidate("place-isbt", "ISBT Bhopal", "Inter-State Bus Terminal · Habibganj Naka", 23.2266, 77.4426),
        PlaceCandidate("place-nadra", "Nadra Bus Stand", "Old Bhopal · Hamidia Road", 23.2669, 77.4063),
        PlaceCandidate("place-bittan", "Bittan Market", "Arera Colony · Haat Bazar", 23.2186, 77.4307),
        PlaceCandidate("place-10-no", "10 No. Market", "Arera Colony E-4", 23.2165, 77.4375),
        PlaceCandidate("place-aiims", "AIIMS Bhopal", "Saket Nagar · Medical Institute", 23.2069, 77.4609),
        PlaceCandidate("place-manit", "MANIT Square", "Mata Mandir · Maulana Azad NIT", 23.2186, 77.4061),
        PlaceCandidate("place-tt-nagar", "TT Nagar Stadium", "Tatya Tope Nagar", 23.2367, 77.3992),
        PlaceCandidate("place-polytechnic", "Polytechnic Square", "Smart City · Shyamla Hills", 23.2428, 77.3968),
        PlaceCandidate("place-roshanpura", "Roshanpura Square", "Near New Market & Raj Bhavan", 23.2425, 77.4015),
        PlaceCandidate("place-board-office", "Board Office Square", "MP Nagar Metro Hub", 23.2356, 77.4302),
        PlaceCandidate("place-boat-club", "Boat Club / Upper Lake", "Bada Talab · Van Vihar Road", 23.2464, 77.3908),
        PlaceCandidate("place-vip-road", "VIP Road", "Raja Bhoj Statue · Kohefiza", 23.2572, 77.3863),
        PlaceCandidate("place-lalghati", "Lalghati Square", "Airport Road Junction", 23.2747, 77.3679),
        PlaceCandidate("place-bairagarh", "Bairagarh / Sant Hirdaram Nagar", "West Bhopal Commercial Strip", 23.2712, 77.3389),
        PlaceCandidate("place-gandhi-nagar", "Gandhi Nagar / Airport", "Near SISTec GN Campus", 23.2932, 77.3435),
        PlaceCandidate("place-rgpv", "RGPV Campus", "Airport Bypass · Karond Kalan", 23.3105, 77.3616),
        PlaceCandidate("place-peoples-mall", "Peoples Mall", "Karond Bypass · Bhanpur", 23.3016, 77.4024),
        PlaceCandidate("place-karond", "Karond Square", "North Bhopal Transit Hub", 23.2923, 77.4044),
        PlaceCandidate("place-ashoka-garden", "Ashoka Garden", "80 Feet Road · Govindpura", 23.2564, 77.4357),
        PlaceCandidate("place-indrapuri", "Indrapuri", "BHEL · Sector A–C", 23.2454, 77.4607),
        PlaceCandidate("place-piplani", "BHEL Piplani", "Piplani Petrol Pump · Kalpana Nagar", 23.2371, 77.4706),
        PlaceCandidate("place-anand-nagar", "Anand Nagar", "Raisen Road East", 23.2455, 77.4926),
        PlaceCandidate("place-awadhpuri", "Awadhpuri", "BHEL East Residential Hub", 23.2279, 77.4847),
        PlaceCandidate("place-ayodhya", "Ayodhya Nagar", "Ayodhya Bypass Road", 23.2722, 77.4628),
        PlaceCandidate("place-minal", "Minal Residency", "JK Road · Ayodhya Bypass", 23.2683, 77.4547),
        PlaceCandidate("place-kolar", "Kolar Road", "Kolar Tiraha · Chuna Bhatti", 23.1892, 77.4192),
        PlaceCandidate("place-shahpura", "Shahpura / Aura Mall", "Trilanga · Bansal Hospital", 23.2044, 77.4309),
        PlaceCandidate("place-ashima", "Ashima Mall", "Hoshangabad Road", 23.1951, 77.4547),
        PlaceCandidate("place-bagsewania", "Bagsewania", "Narmadapuram Road", 23.2007, 77.4535),
        PlaceCandidate("place-misrod", "Misrod", "South Bhopal · NH-46", 23.1731, 77.4685),
        PlaceCandidate("place-katara", "Katara Hills", "Laharpur · South-East Bhopal", 23.1958, 77.4952),
        PlaceCandidate("place-arera", "Arera Colony", "E-1 to E-8 Sectors", 23.2185, 77.4328),
        PlaceCandidate("place-jahangirabad", "Jahangirabad / Lily Talkies", "Central Old Bhopal", 23.2496, 77.4152),
        PlaceCandidate("place-hamidia", "Hamidia Hospital / Kamla Park", "Royal Market · Peer Gate", 23.2579, 77.3977),
        PlaceCandidate("place-kohefiza", "Kohefiza", "Collectorate · VIP Guest House", 23.2663, 77.3812),
        PlaceCandidate("place-mandideep", "Mandideep", "Industrial Estate · NH-46", 23.0977, 77.5159),
        PlaceCandidate("place-raisen", "Raisen", "Raisen District Corridor", 23.3316, 77.7824),
        PlaceCandidate("place-sehore", "Sehore", "Route 33 Corridor", 23.2032, 77.0844, PlaceKind.HUB),
        PlaceCandidate("place-vidisha", "Vidisha", "Route 32 Corridor", 23.5251, 77.8081, PlaceKind.HUB),
        PlaceCandidate("place-berasia", "Berasia", "North Bhopal Corridor", 23.6341, 77.4348, PlaceKind.HUB)
    )

    val popularPlaces: List<PlaceCandidate> = bhopalPlaces.take(8)

    val quickOriginPresets: List<OriginPoint> = listOf(
        OriginPoint(23.2356, 77.4017, "New Market"),
        OriginPoint(23.2334, 77.4316, "MP Nagar"),
        OriginPoint(23.2923, 77.4044, "Karond Square"),
        OriginPoint(23.2712, 77.3389, "Bairagarh"),
        OriginPoint(23.2371, 77.4706, "Piplani"),
        OriginPoint(23.1892, 77.4192, "Kolar Road"),
        OriginPoint(23.2266, 77.4426, "ISBT Bhopal"),
        OriginPoint(23.2683, 77.4133, "Bhopal Jn")
    )

    fun haversineKm(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val earthRadiusKm = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLng = Math.toRadians(lng2 - lng1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLng / 2) * sin(dLng / 2)
        val c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return earthRadiusKm * c
    }

    fun formatDistanceKm(km: Double): String {
        if (!km.isFinite() || km < 0) return "0 m"
        if (km < 1.0) {
            val meters = max(50, ((km * 1000.0) / 10.0).roundToInt() * 10)
            return "$meters m"
        }
        val rounded = (km * 10.0).roundToInt() / 10.0
        return "$rounded km"
    }

    fun estimateWalkMinutes(km: Double): Int {
        return max(1, ((km / WALK_KM_PER_HOUR) * 60.0).roundToInt())
    }

    fun estimateAutoMinutes(km: Double): Int {
        return max(3, ((km / AUTO_KM_PER_HOUR) * 60.0).roundToInt())
    }

    private fun isCampusStop(stop: RouteStop): Boolean {
        if (stop.isDestination || stop.name.contains("SISTec", ignoreCase = true)) return true
        return haversineKm(stop.lat, stop.lng, SagarFleetRepository.CAMPUS_LAT, SagarFleetRepository.CAMPUS_LNG) < 0.25
    }

    fun searchPlaces(query: String, routes: List<BusRoute>): List<PlaceCandidate> {
        val q = query.trim().lowercase()
        if (q.isEmpty()) return popularPlaces

        val seen = HashSet<String>()
        val results = mutableListOf<PlaceCandidate>()

        fun push(candidate: PlaceCandidate) {
            val key = candidate.name.trim().lowercase()
            if (seen.add(key)) results.add(candidate)
        }

        for (place in bhopalPlaces) {
            if (place.name.lowercase().contains(q) || place.subtitle.lowercase().contains(q)) {
                push(place)
            }
        }

        for (route in routes) {
            for (stop in route.stops) {
                if (isCampusStop(stop)) continue
                if (stop.name.lowercase().contains(q)) {
                    push(
                        PlaceCandidate(
                            id = "stop-${route.id}-${stop.sequence}",
                            name = stop.name,
                            subtitle = "Bus stop · ${route.routeCode} (${route.title})",
                            lat = stop.lat,
                            lng = stop.lng,
                            kind = PlaceKind.STOP
                        )
                    )
                }
            }
        }

        results.sortWith(
            compareBy<PlaceCandidate>(
                { if (it.name.lowercase().startsWith(q)) 0 else 1 },
                {
                    when (it.kind) {
                        PlaceKind.LANDMARK -> 0
                        PlaceKind.STOP -> 1
                        PlaceKind.HUB -> 2
                        PlaceKind.CUSTOM -> 3
                    }
                }
            )
        )

        return results.take(10)
    }

    fun findNearbyBuses(
        origin: OriginPoint,
        routes: List<BusRoute>,
        limit: Int = 15
    ): List<PlannedTrip> {
        val plans = mutableListOf<PlannedTrip>()

        for (route in routes) {
            val validStops = route.stops.filter { !isCampusStop(it) }

            var bestStopIdx = -1
            var bestStopChordKm = Double.POSITIVE_INFINITY

            validStops.forEachIndexed { idx, stop ->
                val d = haversineKm(origin.lat, origin.lng, stop.lat, stop.lng)
                if (d < bestStopChordKm) {
                    bestStopChordKm = d
                    bestStopIdx = idx
                }
            }

            val bestStop = if (bestStopIdx >= 0) validStops[bestStopIdx] else null
            val busLat = route.liveLat.takeIf { it != 0.0 } ?: bestStop?.lat
            val busLng = route.liveLng.takeIf { it != 0.0 } ?: bestStop?.lng
            val busChordKm = if (busLat != null && busLng != null) {
                haversineKm(origin.lat, origin.lng, busLat, busLng)
            } else {
                null
            }

            if (bestStop == null && busChordKm == null) continue

            val walkRoadKm = if (bestStop != null) {
                bestStopChordKm * ROAD_DETOUR_FACTOR
            } else {
                (busChordKm ?: 0.0) * ROAD_DETOUR_FACTOR
            }

            val boardLat = bestStop?.lat ?: busLat!!
            val boardLng = bestStop?.lng ?: busLng!!
            val boardLabel = bestStop?.name ?: route.liveLocationText.ifBlank { "${route.title} Corridor" }

            val remainingStops = if (bestStopIdx >= 0) validStops.drop(bestStopIdx) else validStops
            var rideDistKm = 0.0
            if (remainingStops.isNotEmpty()) {
                for (i in 1 until remainingStops.size) {
                    rideDistKm += haversineKm(
                        remainingStops[i - 1].lat,
                        remainingStops[i - 1].lng,
                        remainingStops[i].lat,
                        remainingStops[i].lng
                    )
                }
                val last = remainingStops.last()
                rideDistKm += haversineKm(
                    last.lat,
                    last.lng,
                    SagarFleetRepository.CAMPUS_LAT,
                    SagarFleetRepository.CAMPUS_LNG
                )
                rideDistKm *= ROAD_DETOUR_FACTOR
            } else {
                rideDistKm = haversineKm(
                    boardLat,
                    boardLng,
                    SagarFleetRepository.CAMPUS_LAT,
                    SagarFleetRepository.CAMPUS_LNG
                ) * ROAD_DETOUR_FACTOR
            }

            val walkMin = estimateWalkMinutes(walkRoadKm)
            val rideMin = max(8, ((rideDistKm / BUS_KM_PER_HOUR) * 60.0 + remainingStops.size * 0.6).roundToInt())

            plans.add(
                PlannedTrip(
                    id = "nearby-${route.id}",
                    mode = TripPlannerMode.NEARBY,
                    route = route,
                    originLabel = origin.label,
                    originLat = origin.lat,
                    originLng = origin.lng,
                    boardLabel = boardLabel,
                    boardLat = boardLat,
                    boardLng = boardLng,
                    boardStop = bestStop,
                    dropLabel = SagarFleetRepository.CAMPUS_SHORT,
                    dropLat = SagarFleetRepository.CAMPUS_LAT,
                    dropLng = SagarFleetRepository.CAMPUS_LNG,
                    dropStop = null,
                    destinationLabel = SagarFleetRepository.CAMPUS_NAME,
                    destinationLat = SagarFleetRepository.CAMPUS_LAT,
                    destinationLng = SagarFleetRepository.CAMPUS_LNG,
                    walkToBoardKm = walkRoadKm,
                    walkToBoardMin = walkMin,
                    walkFromDropKm = 0.0,
                    walkFromDropMin = 0,
                    busLiveDistKm = busChordKm?.let { it * ROAD_DETOUR_FACTOR },
                    rideMin = rideMin,
                    totalMin = walkMin + rideMin,
                    intermediateStops = remainingStops,
                    scheduledTime = bestStop?.scheduledTime?.ifBlank { "07:45 AM" } ?: "07:45 AM",
                    useAutoAfterDrop = false,
                    autoFromDropMin = 0
                )
            )
        }

        plans.sortWith { a, b ->
            if (kotlin.math.abs(a.walkToBoardKm - b.walkToBoardKm) > 0.15) {
                a.walkToBoardKm.compareTo(b.walkToBoardKm)
            } else {
                val liveDiff = (if (b.route.isFresh) 1 else 0) - (if (a.route.isFresh) 1 else 0)
                if (liveDiff != 0) liveDiff else a.totalMin.compareTo(b.totalMin)
            }
        }

        return plans.take(limit)
    }

    fun planDispersalTrips(
        destination: PlaceCandidate,
        routes: List<BusRoute>,
        limit: Int = 12
    ): List<PlannedTrip> {
        val plans = mutableListOf<PlannedTrip>()

        for (route in routes) {
            val dispersalStops = route.stops.reversed().filter { !isCampusStop(it) }
            if (dispersalStops.isEmpty()) continue

            var bestDrop: RouteStop? = null
            var bestDropIdx = -1
            var bestDropChordKm = Double.POSITIVE_INFINITY

            dispersalStops.forEachIndexed { idx, stop ->
                val d = haversineKm(destination.lat, destination.lng, stop.lat, stop.lng)
                if (d < bestDropChordKm) {
                    bestDropChordKm = d
                    bestDrop = stop
                    bestDropIdx = idx
                }
            }

            val dropStop = bestDrop ?: continue
            if (bestDropIdx < 0) continue

            val walkFromDropKm = bestDropChordKm * ROAD_DETOUR_FACTOR
            val corridorSlice = dispersalStops.take(bestDropIdx + 1)

            var rideDistKm = haversineKm(
                SagarFleetRepository.CAMPUS_LAT,
                SagarFleetRepository.CAMPUS_LNG,
                corridorSlice[0].lat,
                corridorSlice[0].lng
            )
            for (i in 1 until corridorSlice.size) {
                rideDistKm += haversineKm(
                    corridorSlice[i - 1].lat,
                    corridorSlice[i - 1].lng,
                    corridorSlice[i].lat,
                    corridorSlice[i].lng
                )
            }
            rideDistKm *= ROAD_DETOUR_FACTOR

            val rideMin = max(8, ((rideDistKm / BUS_KM_PER_HOUR) * 60.0 + corridorSlice.size * 0.55).roundToInt())
            val walkFromDropMin = estimateWalkMinutes(walkFromDropKm)
            val autoFromDropMin = estimateAutoMinutes(walkFromDropKm)
            val useAutoAfterDrop = walkFromDropKm > 1.8
            val lastLegMin = if (useAutoAfterDrop) autoFromDropMin else walkFromDropMin

            val liveDistKm = if (route.liveLat != 0.0 && route.liveLng != 0.0) {
                haversineKm(
                    SagarFleetRepository.CAMPUS_LAT,
                    SagarFleetRepository.CAMPUS_LNG,
                    route.liveLat,
                    route.liveLng
                ) * ROAD_DETOUR_FACTOR
            } else {
                null
            }

            plans.add(
                PlannedTrip(
                    id = "dispersal-${route.id}-${dropStop.sequence}",
                    mode = TripPlannerMode.DISPERSAL,
                    route = route,
                    originLabel = SagarFleetRepository.CAMPUS_SHORT,
                    originLat = SagarFleetRepository.CAMPUS_LAT,
                    originLng = SagarFleetRepository.CAMPUS_LNG,
                    boardLabel = SagarFleetRepository.CAMPUS_SHORT,
                    boardLat = SagarFleetRepository.CAMPUS_LAT,
                    boardLng = SagarFleetRepository.CAMPUS_LNG,
                    boardStop = null,
                    dropLabel = dropStop.name,
                    dropLat = dropStop.lat,
                    dropLng = dropStop.lng,
                    dropStop = dropStop,
                    destinationLabel = destination.name,
                    destinationLat = destination.lat,
                    destinationLng = destination.lng,
                    walkToBoardKm = 0.0,
                    walkToBoardMin = 0,
                    walkFromDropKm = walkFromDropKm,
                    walkFromDropMin = walkFromDropMin,
                    busLiveDistKm = liveDistKm,
                    rideMin = rideMin,
                    totalMin = rideMin + lastLegMin,
                    intermediateStops = corridorSlice,
                    scheduledTime = "01:45 PM / 05:15 PM",
                    useAutoAfterDrop = useAutoAfterDrop,
                    autoFromDropMin = autoFromDropMin
                )
            )
        }

        plans.sortWith { a, b ->
            if (kotlin.math.abs(a.walkFromDropKm - b.walkFromDropKm) > 0.2) {
                a.walkFromDropKm.compareTo(b.walkFromDropKm)
            } else {
                a.totalMin.compareTo(b.totalMin)
            }
        }

        return plans.take(limit)
    }
}
