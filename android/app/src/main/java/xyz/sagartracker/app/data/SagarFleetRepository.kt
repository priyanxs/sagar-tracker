package xyz.sagartracker.app.data

import android.content.Context

object SagarFleetRepository {

    const val EMERGENCY_HOTLINE = "+91 78801 31501"
    const val CAMPUS_NAME = "Sagar Group of Institutions — SISTec"
    const val CAMPUS_SHORT = "SISTec GN"
    const val CAMPUS_SUBTITLE = "Gandhi Nagar · Opposite Airport, Bhopal"
    const val CAMPUS_LAT = 23.30408
    const val CAMPUS_LNG = 77.33955

    val supervisionContacts: List<SupervisionContact> = listOf(
        SupervisionContact(
            id = "sup_1",
            roleTitle = "Transport Supervisor",
            name = "Afzal Alam",
            subtitle = "Driver Operations & Live Tracking",
            phone = "+91 78801 31507"
        ),
        SupervisionContact(
            id = "sup_2",
            roleTitle = "Transport Manager",
            name = "Taranjeet Singh",
            subtitle = "Route Administration & Passes",
            phone = "+91 98938 37199"
        ),
        SupervisionContact(
            id = "sup_3",
            roleTitle = "Control Room",
            name = "SISTec Fleet Desk",
            subtitle = "Morning Pickup · 1:45 & 5:15 PM Return",
            phone = "+91 79877 60314"
        )
    )

    val initialAdvisories: List<TransitAdvisory> = listOf(
        TransitAdvisory(
            id = "adv_1",
            title = "Route 02 · Karond Traffic Advisory",
            message = "Congestion near Karond Square due to flyover work. Expect ~5 min delay during peak hours.",
            timeAgo = "10m ago",
            category = AdvisoryCategory.TRAFFIC,
            affectedRouteNumber = 2,
            isUrgent = true
        ),
        TransitAdvisory(
            id = "adv_2",
            title = "Semester Exam Special Transit",
            message = "Morning buses arrive 15 min before exam time. Return departures leave campus at 1:45 PM and 5:15 PM.",
            timeAgo = "1h ago",
            category = AdvisoryCategory.EXAM_SPECIAL,
            isUrgent = false
        ),
        TransitAdvisory(
            id = "adv_3",
            title = "Route 26 · Mata Mandir VIP Rd Clear",
            message = "Morning diversion cleared near Polytechnic Square. Regular pickup timing from Jawahar Chowk.",
            timeAgo = "2h ago",
            category = AdvisoryCategory.SCHEDULE,
            affectedRouteNumber = 26,
            isUrgent = false
        ),
        TransitAdvisory(
            id = "adv_4",
            title = "Gandhi Nagar & Bairagarh Boarding",
            message = "Please arrive 5 minutes early at Bank of Baroda ATM Gandhi Nagar and Bairagarh Bus Stand.",
            timeAgo = "3h ago",
            category = AdvisoryCategory.SCHEDULE,
            affectedRouteNumber = 7,
            isUrgent = false
        )
    )

    fun loadSeedData(context: Context): List<BusRoute> {
        val routesText = runCatching {
            context.assets.open("routes_seed.json").bufferedReader().use { it.readText() }
        }.getOrNull() ?: return emptyList()

        val busText = runCatching {
            context.assets.open("bus_seed.json").bufferedReader().use { it.readText() }
        }.getOrNull()

        val routesResp = runCatching {
            SagarApiClient.json.decodeFromString(ApiRoutesResponse.serializer(), routesText)
        }.getOrNull() ?: return emptyList()

        val busResp = busText?.let {
            runCatching {
                SagarApiClient.json.decodeFromString(ApiBusResponse.serializer(), it)
            }.getOrNull()
        }

        return mergeRoutesAndTelemetry(
            routes = routesResp.routes,
            fleet = busResp?.fleet.orEmpty(),
            favoriteIds = setOf("route_01", "route_02", "route_07"),
            geometries = emptyMap()
        )
    }

    fun mergeRoutesAndTelemetry(
        routes: List<ApiRouteDto>,
        fleet: Map<String, ApiBusTelemetry>,
        favoriteIds: Set<String>,
        geometries: Map<String, ApiRouteGeometryResponse>
    ): List<BusRoute> {
        return routes.map { dto ->
            val num = extractRouteNumber(dto.routeNo, dto.id)
            val telemetry = fleet[dto.id]
            val mappedStops = dto.stops.mapIndexed { idx, s ->
                val isLastCampus = s.name.contains("SISTec", ignoreCase = true) || idx == dto.stops.lastIndex
                RouteStop(
                    id = "${dto.id}_s_${s.sNo}",
                    name = formatStopName(s.name),
                    scheduledTime = formatScheduleTime(s.time),
                    sequence = if (s.sNo > 0) s.sNo else idx + 1,
                    lat = s.lat,
                    lng = s.lng,
                    isDestination = isLastCampus
                )
            }

            val fallbackLat = mappedStops.firstOrNull()?.lat ?: CAMPUS_LAT
            val fallbackLng = mappedStops.firstOrNull()?.lng ?: CAMPUS_LNG
            val rawLat = telemetry?.lat?.takeIf { it != 0.0 } ?: fallbackLat
            val rawLng = telemetry?.lng?.takeIf { it != 0.0 } ?: fallbackLng

            val geom = geometries[dto.id]
            val polyPoints = geom?.polyline?.mapNotNull { pair ->
                if (pair.size >= 2) LatLngPoint(pair[0], pair[1]) else null
            }.orEmpty()

            val cleanTitle = formatAreaTitle(dto.area, num)
            val origin = mappedStops.firstOrNull()?.name ?: cleanTitle
            val arrival = mappedStops.lastOrNull()?.scheduledTime ?: "9:15 AM"

            BusRoute(
                id = dto.id,
                routeNumber = num,
                routeCode = "R${num.toString().padStart(2, '0')}",
                title = cleanTitle,
                originLabel = origin,
                destinationLabel = CAMPUS_SHORT,
                arrivalTime = arrival,
                busPlate = formatPlate(telemetry?.vehicleNo?.takeIf { it.isNotBlank() } ?: dto.vehicleNo),
                driverName = formatPersonName(telemetry?.driverName?.takeIf { it.isNotBlank() } ?: dto.driver.name),
                driverPhone = formatPhone(telemetry?.driverMobile?.takeIf { it.isNotBlank() } ?: dto.driver.phone),
                hasLiveGps = dto.hasLiveGps,
                liveLat = rawLat,
                liveLng = rawLng,
                heading = telemetry?.heading ?: 0f,
                speedKmh = telemetry?.speedKmh ?: telemetry?.speed ?: 0,
                freshness = telemetry?.freshness ?: "Inactive",
                status = parseStatus(telemetry?.status, telemetry?.freshness),
                liveLocationText = shortenLocation(telemetry?.location.orEmpty()),
                lastUpdatedTime = telemetry?.dataInsertedTime.orEmpty(),
                corridor = inferCorridor(dto.area, mappedStops),
                stops = mappedStops,
                geometryPolyline = polyPoints,
                distanceKm = geom?.distanceKm,
                durationMin = geom?.durationMin,
                isFavorite = dto.id in favoriteIds
            )
        }.sortedBy { it.routeNumber }
    }

    fun applyTelemetry(
        currentRoutes: List<BusRoute>,
        fleet: Map<String, ApiBusTelemetry>
    ): List<BusRoute> {
        if (fleet.isEmpty()) return currentRoutes
        return currentRoutes.map { route ->
            val t = fleet[route.id] ?: return@map route
            route.copy(
                liveLat = t.lat.takeIf { it != 0.0 } ?: route.liveLat,
                liveLng = t.lng.takeIf { it != 0.0 } ?: route.liveLng,
                heading = t.heading,
                speedKmh = t.speedKmh.takeIf { it > 0 } ?: t.speed,
                freshness = t.freshness,
                status = parseStatus(t.status, t.freshness),
                liveLocationText = shortenLocation(t.location).ifBlank { route.liveLocationText },
                lastUpdatedTime = t.dataInsertedTime.ifBlank { route.lastUpdatedTime },
                busPlate = t.vehicleNo.takeIf { it.isNotBlank() }?.let(::formatPlate) ?: route.busPlate,
                driverName = t.driverName.takeIf { it.isNotBlank() }?.let(::formatPersonName) ?: route.driverName,
                driverPhone = t.driverMobile.takeIf { it.isNotBlank() }?.let(::formatPhone) ?: route.driverPhone
            )
        }
    }

    private fun parseStatus(status: String?, freshness: String?): BusLiveStatus {
        return when {
            status.equals("Moving", ignoreCase = true) -> BusLiveStatus.MOVING
            status.equals("Idle", ignoreCase = true) -> BusLiveStatus.IDLE
            status.equals("Inactive", ignoreCase = true) || freshness.equals("Inactive", ignoreCase = true) -> BusLiveStatus.INACTIVE
            else -> BusLiveStatus.STOPPED
        }
    }

    private fun extractRouteNumber(routeNo: String, id: String): Int {
        val digits = routeNo.filter { it.isDigit() }.toIntOrNull()
        if (digits != null) return digits
        return id.filter { it.isDigit() }.toIntOrNull() ?: 0
    }

    private fun inferCorridor(area: String, stops: List<RouteStop>): TransitCorridor {
        val text = (area + " " + stops.joinToString(" ") { it.name }).lowercase()
        return when {
            "piplani" in text || "ayodhya" in text || "awadhpuri" in text || "patel nagar" in text -> TransitCorridor.PIPLANI
            "karond" in text || "chhola" in text || "coach" in text || "aadhar" in text || "nariyal" in text -> TransitCorridor.KAROND
            "kolar" in text || "gulmohar" in text || "mata mandir" in text || "shanti niketan" in text || "mandideep" in text -> TransitCorridor.KOLAR
            "bairagarh" in text || "cto" in text || "moti masjid" in text || "neori" in text || "gandhi nagar" in text -> TransitCorridor.BAIRAGARH
            "sehore" in text || "kala peepal" in text || "shujalpur" in text || "charnal" in text || "narsingarh" in text -> TransitCorridor.SEHORE
            "vidisha" in text || "shamshabad" in text -> TransitCorridor.VIDISHA
            "berasia" in text -> TransitCorridor.BERASIA
            else -> TransitCorridor.CITY
        }
    }

    private fun formatAreaTitle(raw: String, routeNumber: Int): String {
        val trimmed = raw.trim()
        if (trimmed.equals("BHOPAL TRANSIT", ignoreCase = true) || trimmed.isBlank()) {
            return "Bhopal Transit · Bus $routeNumber"
        }
        return toCleanTitleCase(trimmed)
    }

    private fun formatStopName(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.equals("SISTec GN", ignoreCase = true)) return "SISTec GN"
        return toCleanTitleCase(trimmed)
    }

    private fun formatPersonName(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.contains("SISTec", ignoreCase = true)) return "SISTec Driver"
        return toCleanTitleCase(trimmed)
    }

    private fun toCleanTitleCase(input: String): String {
        val keepUpper = setOf("ATM", "CTO", "GN", "MP", "BDA", "SPS", "RRL", "MANIT", "BMHRC", "IISER", "HEG", "PNT", "VIP", "RGPV", "DIG", "JP")
        return input.split(Regex("\\s+")).filter { it.isNotBlank() }.joinToString(" ") { token ->
            val parts = token.split("/")
            parts.joinToString("/") { part ->
                val clean = part.uppercase()
                when {
                    clean in keepUpper -> clean
                    clean.equals("SISTEC", ignoreCase = true) -> "SISTec"
                    else -> part.lowercase().replaceFirstChar { it.uppercase() }
                }
            }
        }
    }

    private fun formatScheduleTime(raw: String): String {
        val t = raw.trim()
        if (t.isBlank()) return ""
        if (t.endsWith("AM", ignoreCase = true) || t.endsWith("PM", ignoreCase = true)) return t
        val hour = t.substringBefore(":").toIntOrNull() ?: return t
        val suffix = if (hour in 6..11) "AM" else "PM"
        return "$t $suffix"
    }

    private fun formatPlate(raw: String): String {
        val compact = raw.replace(Regex("\\s+"), "").uppercase()
        return if (compact.length == 10 && compact.startsWith("MP")) {
            "${compact.substring(0, 4)} ${compact.substring(4, 6)} ${compact.substring(6)}"
        } else {
            raw.trim().uppercase()
        }
    }

    private fun formatPhone(raw: String): String {
        val digits = raw.filter { it.isDigit() }
        return if (digits.length == 10) {
            "+91 ${digits.substring(0, 5)} ${digits.substring(5)}"
        } else if (digits.length == 12 && digits.startsWith("91")) {
            "+91 ${digits.substring(2, 7)} ${digits.substring(7)}"
        } else {
            raw.trim()
        }
    }

    private fun shortenLocation(raw: String): String {
        if (raw.isBlank()) return ""
        // Strip verbose state/country suffix and compass tag for crisp one-line display
        val noDir = raw.replace(Regex("\\s*\\([NESW]{1,2}\\)$"), "").trim()
        val parts = noDir.split(",").map { it.trim() }.filter {
            it.isNotBlank() &&
                !it.equals("Madhya Pradesh", ignoreCase = true) &&
                !it.equals("Bhopal", ignoreCase = true)
        }
        return parts.take(2).joinToString(", ").ifBlank { noDir }
    }
}
