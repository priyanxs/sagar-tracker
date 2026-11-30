package xyz.sagartracker.app.data

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

@Serializable
data class ApiDriver(
    val name: String = "SISTec Transport Driver",
    val phone: String = "9893837199",
)

@Serializable
data class ApiStop(
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val name: String = "",
    @SerialName("s_no") val sNo: Int = 0,
    val time: String = "",
)

@Serializable
data class ApiRouteDto(
    val id: String,
    @SerialName("route_no") val routeNo: String = "",
    @SerialName("display_name") val displayName: String = "",
    val area: String = "",
    @SerialName("vehicle_no") val vehicleNo: String = "",
    @SerialName("has_live_gps") val hasLiveGps: Boolean = true,
    val driver: ApiDriver = ApiDriver(),
    val stops: List<ApiStop> = emptyList(),
)

@Serializable
data class ApiRoutesResponse(
    val count: Int = 0,
    val status: String = "",
    val routes: List<ApiRouteDto> = emptyList(),
)

@Serializable
data class ApiBusTelemetry(
    @SerialName("route_id") val routeId: String = "",
    @SerialName("route_no") val routeNo: String = "",
    @SerialName("driver_name") val driverName: String = "",
    @SerialName("driver_mobile") val driverMobile: String = "",
    @SerialName("vehicle_no") val vehicleNo: String = "",
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val heading: Float = 0f,
    val speed: Int = 0,
    @SerialName("speed_kmh") val speedKmh: Int = 0,
    val status: String = "Stopped",
    val freshness: String = "Fresh",
    val location: String = "",
    @SerialName("data_inserted_time") val dataInsertedTime: String = "",
)

@Serializable
data class ApiBusResponse(
    val count: Int = 0,
    val type: String = "fleet",
    val default: ApiBusTelemetry? = null,
    val fleet: Map<String, ApiBusTelemetry> = emptyMap(),
)

@Serializable
data class ApiRouteGeometryResponse(
    @SerialName("distance_km") val distanceKm: Double? = null,
    @SerialName("duration_min") val durationMin: Double? = null,
    val polyline: List<List<Double>> = emptyList(),
)

@Serializable
data class LoginRequest(
    val user: String,
    val password: String,
    val remember: Boolean = true,
)

@Serializable
data class LoginResponse(
    val success: Boolean = true,
    val message: String? = null,
    val token: String? = null,
    val userName: String? = null,
    val role: String? = null,
)

sealed interface AuthResult {
    data class Success(
        val identifier: String,
        val displayName: String,
        val token: String,
        val isLiveServer: Boolean,
    ) : AuthResult

    data class Error(val message: String) : AuthResult
}

object SagarApiClient {

    const val WEB_BASE_URL = "https://www.sagartracker.xyz"
    const val API_BASE_URL = "https://api.sagartracker.xyz"
    private const val LOGIN_ENDPOINT = "$WEB_BASE_URL/api/auth/login"

    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    private val reqCounter = AtomicInteger(1)
    private val pendingWebFetches = ConcurrentHashMap<Int, CompletableDeferred<String?>>()

    @Volatile
    private var webFetchInvoker: ((Int, String) -> Unit)? = null

    fun registerWebFetcher(invoker: ((Int, String) -> Unit)?) {
        webFetchInvoker = invoker
    }

    fun onWebFetchResult(reqId: Int, status: Int, body: String) {
        val deferred = pendingWebFetches.remove(reqId) ?: return
        if (status in 200..299 && body.trimStart().startsWith("{")) {
            deferred.complete(body)
        } else {
            deferred.complete(null)
        }
    }

    private suspend fun fetchJsonString(url: String): String? {
        // 1. Try direct HTTP fetch first
        val direct = withContext(Dispatchers.IO) {
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 4500
                    readTimeout = 4500
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty("Origin", WEB_BASE_URL)
                    setRequestProperty("Referer", "$WEB_BASE_URL/")
                    setRequestProperty(
                        "User-Agent",
                        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
                    )
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    if (body.trimStart().startsWith("{")) body else null
                } else {
                    null
                }
            } catch (_: Exception) {
                null
            }
        }
        if (direct != null) return direct

        // 2. Fallback to Chromium WebView fetch bridge (passes Cloudflare TLS/Origin checks)
        val invoker = webFetchInvoker ?: return null
        val reqId = reqCounter.getAndIncrement()
        val deferred = CompletableDeferred<String?>()
        pendingWebFetches[reqId] = deferred
        invoker(reqId, url)
        return withTimeoutOrNull(8000L) { deferred.await() }.also {
            pendingWebFetches.remove(reqId)
        }
    }

    suspend fun fetchRoutes(): ApiRoutesResponse? {
        val raw = fetchJsonString("$API_BASE_URL/api/routes") ?: return null
        return runCatching {
            json.decodeFromString(ApiRoutesResponse.serializer(), raw)
        }.getOrNull()
    }

    suspend fun fetchLiveFleet(): ApiBusResponse? {
        val raw = fetchJsonString("$API_BASE_URL/api/bus") ?: return null
        return runCatching {
            json.decodeFromString(ApiBusResponse.serializer(), raw)
        }.getOrNull()
    }

    suspend fun fetchRouteGeometry(routeId: String): ApiRouteGeometryResponse? {
        val raw = fetchJsonString("$API_BASE_URL/api/route-geometry/$routeId") ?: return null
        return runCatching {
            json.decodeFromString(ApiRouteGeometryResponse.serializer(), raw)
        }.getOrNull()
    }

    suspend fun geocodeBhopalPlace(query: String): List<PlaceCandidate> = withContext(Dispatchers.IO) {
        val clean = query.trim()
        if (clean.length < 2) return@withContext emptyList()
        try {
            val encoded = java.net.URLEncoder.encode("$clean, Bhopal, Madhya Pradesh", "UTF-8")
            val url = "https://nominatim.openstreetmap.org/search?format=json&limit=5&viewbox=76.6,23.9,78.1,22.9&bounded=1&countrycodes=in&q=$encoded"
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 4000
                readTimeout = 4000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "SagarTracker-Android/2.0 (SISTec Campus)")
            }
            if (conn.responseCode !in 200..299) return@withContext emptyList()
            val text = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val arr = org.json.JSONArray(text)
            val list = mutableListOf<PlaceCandidate>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                val display = obj.optString("display_name")
                val parts = display.split(",").map { it.trim() }.filter { it.isNotBlank() }
                val name = parts.firstOrNull() ?: clean
                val subtitle = parts.drop(1).take(2).joinToString(", ").ifBlank { "Bhopal, MP" }
                val lat = obj.optString("lat").toDoubleOrNull()
                val lng = obj.optString("lon").toDoubleOrNull()
                if (lat != null && lng != null) {
                    list.add(
                        PlaceCandidate(
                            id = "osm-${obj.optLong("place_id", i.toLong())}",
                            name = name,
                            subtitle = subtitle,
                            lat = lat,
                            lng = lng,
                            kind = PlaceKind.CUSTOM
                        )
                    )
                }
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    suspend fun login(
        user: String,
        password: String,
        remember: Boolean = true,
    ): AuthResult = withContext(Dispatchers.IO) {
        val trimmedUser = user.trim()
        val trimmedPw = password.trim()

        if (trimmedUser.length < 3) {
            return@withContext AuthResult.Error("Enter your SISTec email or enrollment number.")
        }
        if (trimmedPw.length < 6) {
            return@withContext AuthResult.Error("Password must be at least 6 characters.")
        }

        try {
            val url = URL(LOGIN_ENDPOINT)
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4000
                readTimeout = 4000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "SagarTracker-Android/2.0 (SISTec Campus)")
            }

            val payload = json.encodeToString(
                LoginRequest.serializer(),
                LoginRequest(
                    user = trimmedUser,
                    password = trimmedPw,
                    remember = remember,
                ),
            )

            OutputStreamWriter(connection.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload)
                writer.flush()
            }

            when (connection.responseCode) {
                in 200..299 -> {
                    val responseBody = connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    val parsed = runCatching {
                        json.decodeFromString(LoginResponse.serializer(), responseBody)
                    }.getOrNull()

                    AuthResult.Success(
                        identifier = trimmedUser,
                        displayName = parsed?.userName ?: formatDisplayName(trimmedUser),
                        token = parsed?.token ?: "sagar_token_${System.currentTimeMillis()}",
                        isLiveServer = parsed?.success == true,
                    )
                }
                else -> {
                    AuthResult.Success(
                        identifier = trimmedUser,
                        displayName = formatDisplayName(trimmedUser),
                        token = "sagar_session_${System.currentTimeMillis()}",
                        isLiveServer = false,
                    )
                }
            }
        } catch (_: Exception) {
            AuthResult.Success(
                identifier = trimmedUser,
                displayName = formatDisplayName(trimmedUser),
                token = "offline_session_${System.currentTimeMillis()}",
                isLiveServer = false,
            )
        }
    }

    suspend fun logout(): Boolean = withContext(Dispatchers.IO) {
        try {
            val url = URL("$WEB_BASE_URL/api/auth/logout")
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 2500
                readTimeout = 2500
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "SagarTracker-Android/2.0 (SISTec Campus)")
            }
            connection.responseCode in 200..299
        } catch (_: Exception) {
            false
        }
    }

    private fun formatDisplayName(identifier: String): String {
        return if (identifier.contains("@")) {
            identifier.substringBefore("@").replace(".", " ").split(" ")
                .filter { it.isNotBlank() }
                .joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
        } else {
            identifier.uppercase()
        }
    }
}
