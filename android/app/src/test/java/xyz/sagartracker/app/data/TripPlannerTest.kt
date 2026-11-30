package xyz.sagartracker.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TripPlannerTest {

    private val sampleRoutes = listOf(
        BusRoute(
            id = "route_07",
            routeNumber = 7,
            routeCode = "R07",
            title = "New Market / Polytechnic",
            originLabel = "New Market",
            busPlate = "MP 04 PA 1234",
            driverName = "Ramesh Kumar",
            driverPhone = "+91 98765 43210",
            liveLat = 23.2360,
            liveLng = 77.4020,
            freshness = "Fresh",
            status = BusLiveStatus.MOVING,
            stops = listOf(
                RouteStop("s1", "New Market", "7:40 AM", 1, 23.2356, 77.4017),
                RouteStop("s2", "Polytechnic Square", "7:52 AM", 2, 23.2428, 77.3968),
                RouteStop("s3", "Lalghati Square", "8:15 AM", 3, 23.2747, 77.3679),
                RouteStop("s4", "SISTec GN", "9:15 AM", 4, SagarFleetRepository.CAMPUS_LAT, SagarFleetRepository.CAMPUS_LNG, isDestination = true)
            )
        ),
        BusRoute(
            id = "route_02",
            routeNumber = 2,
            routeCode = "R02",
            title = "Karond / Peoples Mall",
            originLabel = "Karond Square",
            busPlate = "MP 04 PA 5678",
            driverName = "Suresh Yadav",
            driverPhone = "+91 98765 11111",
            liveLat = 23.2923,
            liveLng = 77.4044,
            freshness = "Fresh",
            status = BusLiveStatus.STOPPED,
            stops = listOf(
                RouteStop("k1", "Karond Square", "8:05 AM", 1, 23.2923, 77.4044),
                RouteStop("k2", "Peoples Mall", "8:15 AM", 2, 23.3016, 77.4024),
                RouteStop("k3", "SISTec GN", "9:15 AM", 3, SagarFleetRepository.CAMPUS_LAT, SagarFleetRepository.CAMPUS_LNG, isDestination = true)
            )
        )
    )

    @Test
    fun `searchPlaces finds New Market landmark`() {
        val results = TripPlanner.searchPlaces("new market", sampleRoutes)
        assertTrue(results.isNotEmpty())
        assertEquals("New Market", results.first().name)
    }

    @Test
    fun `findNearbyBuses ranks closest stop first`() {
        val originNearNewMarket = OriginPoint(23.2360, 77.4019, "Near New Market")
        val plans = TripPlanner.findNearbyBuses(originNearNewMarket, sampleRoutes)
        assertEquals(2, plans.size)
        assertEquals("route_07", plans.first().route.id)
        assertEquals("New Market", plans.first().boardLabel)
        assertTrue(plans.first().walkToBoardMin >= 1)
        assertFalse(plans.first().intermediateStops.any { it.isDestination })
    }

    @Test
    fun `planDispersalTrips routes from SISTec GN to New Market drop stop`() {
        val newMarket = TripPlanner.bhopalPlaces.first { it.name == "New Market" }
        val plans = TripPlanner.planDispersalTrips(newMarket, sampleRoutes)
        assertEquals(2, plans.size)
        val best = plans.first()
        assertEquals("route_07", best.route.id)
        assertEquals("SISTec GN", best.boardLabel)
        assertEquals("New Market", best.dropLabel)
        assertEquals(3, best.intermediateStops.size)
        assertTrue(best.walkFromDropKm < 0.1)
    }

    @Test
    fun `formatDistanceKm formats sub-kilometer meters and multi-km properly`() {
        assertEquals("50 m", TripPlanner.formatDistanceKm(0.01))
        assertEquals("320 m", TripPlanner.formatDistanceKm(0.324))
        assertEquals("2.4 km", TripPlanner.formatDistanceKm(2.41))
    }
}
