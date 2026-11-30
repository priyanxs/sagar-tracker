package xyz.sagartracker.app.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

enum class SagarThemeMode {
    LIGHT,
    DARK,
    SYSTEM
}

@Immutable
data class SagarSemanticColors(
    val isDark: Boolean,
    val liveGreen: Color,
    val liveGreenSoft: Color,
    val delayedRose: Color,
    val delayedRoseSoft: Color,
    val warningAmber: Color,
    val warningAmberSoft: Color,
    val skyBlue: Color,
    val skyBlueSoft: Color,
    val glassSurface: Color,
    val glassBorder: Color
)

private val AppleLightSemanticColors = SagarSemanticColors(
    isDark = false,
    liveGreen = AppleLightGreen,
    liveGreenSoft = AppleLightGreenSoft,
    delayedRose = AppleLightRed,
    delayedRoseSoft = AppleLightRedSoft,
    warningAmber = AppleLightAmber,
    warningAmberSoft = AppleLightAmberSoft,
    skyBlue = AppleLightTeal,
    skyBlueSoft = AppleLightTealSoft,
    glassSurface = Color(0xEBFFFFFF),
    glassBorder = AppleLightOutline
)

private val AppleDarkSemanticColors = SagarSemanticColors(
    isDark = true,
    liveGreen = AppleDarkGreen,
    liveGreenSoft = AppleDarkGreenSoft,
    delayedRose = AppleDarkRed,
    delayedRoseSoft = AppleDarkRedSoft,
    warningAmber = AppleDarkAmber,
    warningAmberSoft = AppleDarkAmberSoft,
    skyBlue = AppleDarkTeal,
    skyBlueSoft = AppleDarkTealSoft,
    glassSurface = Color(0xE61D1D1F),
    glassBorder = AppleDarkOutline
)

val LocalSagarColors = staticCompositionLocalOf { AppleLightSemanticColors }

private val AppleLightColorScheme = lightColorScheme(
    primary = AppleBlue,
    onPrimary = Color.White,
    primaryContainer = AppleBlueContainer,
    onPrimaryContainer = AppleBlueDeep,
    secondary = AppleBlueDeep,
    onSecondary = Color.White,
    secondaryContainer = AppleBlueContainer,
    onSecondaryContainer = AppleBlue,
    tertiary = AppleLightGreen,
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFE6F7EA),
    onTertiaryContainer = Color(0xFF0A3D17),
    background = AppleLightCanvas,
    onBackground = AppleLightInk,
    surface = AppleLightCanvas,
    onSurface = AppleLightInk,
    surfaceVariant = AppleLightSurfaceSecondary,
    onSurfaceVariant = AppleLightSecondaryInk,
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = AppleLightSurface,
    surfaceContainer = AppleLightSurface,
    surfaceContainerHigh = AppleLightSurfaceSecondary,
    surfaceContainerHighest = AppleLightSurfaceHigh,
    outline = AppleLightOutlineStrong,
    outlineVariant = AppleLightOutline,
    error = AppleLightRed,
    onError = Color.White,
    errorContainer = Color(0xFFFFE5E5),
    onErrorContainer = Color(0xFF4D0008)
)

private val AppleDarkColorScheme = darkColorScheme(
    primary = AppleDarkBlue,
    onPrimary = Color.White,
    primaryContainer = AppleDarkBlueContainer,
    onPrimaryContainer = AppleDarkBlue,
    secondary = AppleDarkTeal,
    onSecondary = OnAppleDarkBlue,
    secondaryContainer = AppleDarkBlueContainer,
    onSecondaryContainer = AppleDarkBlue,
    tertiary = AppleDarkGreen,
    onTertiary = Color(0xFF041C0A),
    tertiaryContainer = Color(0xFF0D2E16),
    onTertiaryContainer = AppleDarkGreen,
    background = AppleDarkCanvas,
    onBackground = AppleDarkInk,
    surface = AppleDarkCanvas,
    onSurface = AppleDarkInk,
    surfaceVariant = AppleDarkSurface,
    onSurfaceVariant = AppleDarkSecondaryInk,
    surfaceContainerLowest = AppleDarkCanvas,
    surfaceContainerLow = AppleDarkSurface,
    surfaceContainer = AppleDarkSurfaceElevated,
    surfaceContainerHigh = AppleDarkSurfaceHigh,
    surfaceContainerHighest = Color(0xFF3A3A3C),
    outline = AppleDarkOutlineStrong,
    outlineVariant = AppleDarkOutline,
    error = AppleDarkRed,
    onError = Color.White,
    errorContainer = Color(0xFF3B0E0C),
    onErrorContainer = Color(0xFFFFDAD6)
)

val SagarShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun SagarTrackerTheme(
    themeMode: SagarThemeMode = SagarThemeMode.LIGHT,
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit
) {
    val systemDark = isSystemInDarkTheme()
    val useDark = when (themeMode) {
        SagarThemeMode.LIGHT -> false
        SagarThemeMode.DARK -> true
        SagarThemeMode.SYSTEM -> systemDark
    }

    val context = LocalContext.current
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (useDark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        useDark -> AppleDarkColorScheme
        else -> AppleLightColorScheme
    }

    val semanticColors = if (useDark) AppleDarkSemanticColors else AppleLightSemanticColors

    CompositionLocalProvider(LocalSagarColors provides semanticColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = SagarTypography,
            shapes = SagarShapes,
            content = content
        )
    }
}
