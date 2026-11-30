package xyz.sagartracker.app.ui.components

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import org.json.JSONObject
import xyz.sagartracker.app.data.BusRoute
import xyz.sagartracker.app.data.MapRegionPreset
import xyz.sagartracker.app.data.MapStyle
import xyz.sagartracker.app.data.PlannedTrip
import xyz.sagartracker.app.data.RouteStop
import xyz.sagartracker.app.data.SagarApiClient
import xyz.sagartracker.app.data.TripPlannerMode
import xyz.sagartracker.app.ui.theme.LocalSagarColors

@Serializable
private data class JsFleetItem(
    val id: String,
    val numLabel: String,
    val lat: Double,
    val lng: Double,
    val status: String,
    val freshness: String,
    val heading: Float
)

@Serializable
private data class JsStopItem(
    val name: String,
    val lat: Double,
    val lng: Double,
    val isDestination: Boolean
)

@Serializable
private data class JsSelectedRoute(
    val id: String,
    val stops: List<JsStopItem>,
    val polyline: List<List<Double>>
)

@Serializable
private data class JsTripOverlay(
    val mode: String,
    val walkStartLat: Double,
    val walkStartLng: Double,
    val walkStartLabel: String,
    val walkEndLat: Double,
    val walkEndLng: Double,
    val walkEndLabel: String
)

@Serializable
private data class JsMapStatePayload(
    val isDark: Boolean,
    val mapStyle: String,
    val showAllBuses: Boolean,
    val pickMode: Boolean,
    val selectedStopIndex: Int,
    val selectedRoute: JsSelectedRoute?,
    val tripOverlay: JsTripOverlay?,
    val fleet: List<JsFleetItem>
)

@Stable
class SagarMapController {
    internal var webView: WebView? = null

    fun focusBus(lat: Double, lng: Double) {
        webView?.post {
            webView?.evaluateJavascript("window.focusBus($lat, $lng);", null)
        }
    }

    fun focusStop(lat: Double, lng: Double) {
        webView?.post {
            webView?.evaluateJavascript("window.focusStop($lat, $lng);", null)
        }
    }

    fun focusCampus() {
        webView?.post {
            webView?.evaluateJavascript("window.focusCampus();", null)
        }
    }

    fun focusRegion(preset: MapRegionPreset) {
        webView?.post {
            webView?.evaluateJavascript("window.focusRegion('${preset.name}');", null)
        }
    }

    fun zoomIn() {
        webView?.post {
            webView?.evaluateJavascript("window.zoomIn();", null)
        }
    }

    fun zoomOut() {
        webView?.post {
            webView?.evaluateJavascript("window.zoomOut();", null)
        }
    }
}

private object MapHtmlCache {
    @Volatile
    private var cachedHtml: String? = null

    fun getHtml(context: Context): String {
        cachedHtml?.let { return it }
        val template = context.assets.open("map.html").bufferedReader().use { it.readText() }
        val css = context.assets.open("leaflet/leaflet.css").bufferedReader().use { it.readText() }
        val js = context.assets.open("leaflet/leaflet.js").bufferedReader().use { it.readText() }
        val assembled = template
            .replace("<!-- INLINE_LEAFLET_CSS -->", "<style>$css</style>")
            .replace("<!-- INLINE_LEAFLET_JS -->", "<script>$js</script>")
        cachedHtml = assembled
        return assembled
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SagarLiveMap(
    routes: List<BusRoute>,
    selectedRoute: BusRoute?,
    selectedStop: RouteStop?,
    activeTripPreview: PlannedTrip?,
    showAllBuses: Boolean,
    pickModeActive: Boolean,
    mapStyle: MapStyle,
    controller: SagarMapController,
    onMapReady: () -> Unit,
    onSelectRouteById: (String) -> Unit,
    onSelectStopByIndex: (Int) -> Unit,
    onMapPicked: (Double, Double) -> Unit,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    val isPreview = LocalInspectionMode.current

    if (isPreview) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "Leaflet Live Map · Bhopal & MP",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        return
    }

    val context = LocalContext.current
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    var mapReady by remember { mutableStateOf(false) }

    val latestOnMapReady by rememberUpdatedState(onMapReady)
    val latestOnSelectRoute by rememberUpdatedState(onSelectRouteById)
    val latestOnSelectStop by rememberUpdatedState(onSelectStopByIndex)
    val latestOnMapPicked by rememberUpdatedState(onMapPicked)

    val webView = remember(context) {
        if ((context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        WebView(context).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(
                android.graphics.Color.parseColor(if (sagarColors.isDark) "#0A0E17" else "#F6F7FB")
            )
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                useWideViewPort = false
                loadWithOverviewMode = false
            }
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean = true

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean = true
            }

            addJavascriptInterface(
                object {
                    @JavascriptInterface
                    fun onMapReady() {
                        mainHandler.post {
                            mapReady = true
                            latestOnMapReady()
                        }
                    }

                    @JavascriptInterface
                    fun onBusClicked(routeId: String) {
                        mainHandler.post { latestOnSelectRoute(routeId) }
                    }

                    @JavascriptInterface
                    fun onStopClicked(index: Int) {
                        mainHandler.post { latestOnSelectStop(index) }
                    }

                    @JavascriptInterface
                    fun onMapPicked(lat: Double, lng: Double) {
                        mainHandler.post { latestOnMapPicked(lat, lng) }
                    }

                    @JavascriptInterface
                    fun onFetchResult(reqId: Int, status: Int, body: String) {
                        SagarApiClient.onWebFetchResult(reqId, status, body)
                    }
                },
                "AndroidBridge"
            )

            loadDataWithBaseURL(
                "${SagarApiClient.WEB_BASE_URL}/",
                MapHtmlCache.getHtml(context),
                "text/html",
                "UTF-8",
                null
            )
        }
    }

    DisposableEffect(webView) {
        controller.webView = webView
        SagarApiClient.registerWebFetcher { reqId, url ->
            webView.post {
                webView.evaluateJavascript(
                    "window.fetchApiJson($reqId, ${JSONObject.quote(url)});",
                    null
                )
            }
        }
        onDispose {
            SagarApiClient.registerWebFetcher(null)
            controller.webView = null
            webView.destroy()
        }
    }

    val payloadJson = remember(
        routes,
        selectedRoute,
        selectedStop,
        activeTripPreview,
        showAllBuses,
        pickModeActive,
        mapStyle,
        sagarColors.isDark
    ) {
        val stopIdx = if (selectedRoute != null && selectedStop != null) {
            selectedRoute.stops.indexOfFirst { it.id == selectedStop.id }
        } else {
            -1
        }
        val tripOverlay = activeTripPreview?.let { trip ->
            if (trip.mode == TripPlannerMode.NEARBY) {
                JsTripOverlay(
                    mode = "NEARBY",
                    walkStartLat = trip.originLat,
                    walkStartLng = trip.originLng,
                    walkStartLabel = "You (${trip.originLabel})",
                    walkEndLat = trip.boardLat,
                    walkEndLng = trip.boardLng,
                    walkEndLabel = "Board: ${trip.boardLabel}"
                )
            } else {
                JsTripOverlay(
                    mode = "DISPERSAL",
                    walkStartLat = trip.dropLat,
                    walkStartLng = trip.dropLng,
                    walkStartLabel = "Drop: ${trip.dropLabel}",
                    walkEndLat = trip.destinationLat,
                    walkEndLng = trip.destinationLng,
                    walkEndLabel = trip.destinationLabel
                )
            }
        }

        val payload = JsMapStatePayload(
            isDark = sagarColors.isDark,
            mapStyle = mapStyle.name,
            showAllBuses = showAllBuses,
            pickMode = pickModeActive,
            selectedStopIndex = stopIdx,
            selectedRoute = selectedRoute?.let { r ->
                JsSelectedRoute(
                    id = r.id,
                    stops = r.stops.map { s ->
                        JsStopItem(
                            name = s.name,
                            lat = s.lat,
                            lng = s.lng,
                            isDestination = s.isDestination
                        )
                    },
                    polyline = r.geometryPolyline.map { listOf(it.lat, it.lng) }
                )
            },
            tripOverlay = tripOverlay,
            fleet = routes.map { r ->
                JsFleetItem(
                    id = r.id,
                    numLabel = r.formattedNumber,
                    lat = r.liveLat,
                    lng = r.liveLng,
                    status = r.status.label,
                    freshness = r.freshness,
                    heading = r.heading
                )
            }
        )
        SagarApiClient.json.encodeToString(payload)
    }

    LaunchedEffect(mapReady, payloadJson) {
        if (mapReady) {
            webView.evaluateJavascript(
                "window.updateMapState(${JSONObject.quote(payloadJson)});",
                null
            )
        }
    }

    LaunchedEffect(mapReady, selectedStop?.id) {
        if (mapReady && selectedStop != null && activeTripPreview == null) {
            controller.focusStop(selectedStop.lat, selectedStop.lng)
        }
    }

    AndroidView(
        factory = { webView },
        modifier = modifier.fillMaxSize()
    )
}
