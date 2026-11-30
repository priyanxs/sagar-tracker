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

private val SagarLightSemanticColors = SagarSemanticColors(
    isDark = false,
    liveGreen = SagarLightGreen,
    liveGreenSoft = SagarLightGreenSoft,
    delayedRose = SagarLightRed,
    delayedRoseSoft = SagarLightRedSoft,
    warningAmber = SagarLightAmber,
    warningAmberSoft = SagarLightAmberSoft,
    skyBlue = SagarCobalt,
    skyBlueSoft = SagarCobaltSoft,
    glassSurface = Color(0xFFFFFFFF), // 100% solid crisp card surface (zero map text bleed)
    glassBorder = SagarLightOutline
)

private val SagarDarkSemanticColors = SagarSemanticColors(
    isDark = true,
    liveGreen = SagarDarkGreen,
    liveGreenSoft = SagarDarkGreenSoft,
    delayedRose = SagarDarkRed,
    delayedRoseSoft = SagarDarkRedSoft,
    warningAmber = SagarDarkAmber,
    warningAmberSoft = SagarDarkAmberSoft,
    skyBlue = SagarDarkCobalt,
    skyBlueSoft = SagarDarkCobaltSoft,
    glassSurface = Color(0xFF111827), // 100% solid obsidian card surface (zero map text bleed)
    glassBorder = SagarDarkOutline
)

val LocalSagarColors = staticCompositionLocalOf { SagarLightSemanticColors }

private val SagarLightColorScheme = lightColorScheme(
    primary = SagarEmerald,
    onPrimary = Color.White,
    primaryContainer = SagarEmeraldContainer,
    onPrimaryContainer = SagarEmeraldDeep,
    secondary = SagarCobalt,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE0EBFF),
    onSecondaryContainer = Color(0xFF1E3A8A),
    tertiary = SagarEmeraldBright,
    onTertiary = Color.White,
    tertiaryContainer = SagarEmeraldContainer,
    onTertiaryContainer = SagarEmeraldDeep,
    background = SagarLightCanvas,
    onBackground = SagarLightInk,
    surface = SagarLightCanvas,
    onSurface = SagarLightInk,
    surfaceVariant = SagarLightSurfaceSecondary,
    onSurfaceVariant = SagarLightSecondaryInk,
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = SagarLightSurface,
    surfaceContainer = SagarLightSurface,
    surfaceContainerHigh = SagarLightSurfaceSecondary,
    surfaceContainerHighest = SagarLightSurfaceHigh,
    outline = SagarLightOutlineStrong,
    outlineVariant = SagarLightOutline,
    error = SagarLightRed,
    onError = Color.White,
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Color(0xFF7F1D1D)
)

private val SagarDarkColorScheme = darkColorScheme(
    primary = SagarDarkEmerald,
    onPrimary = OnSagarDarkEmerald,
    primaryContainer = SagarDarkEmeraldContainer,
    onPrimaryContainer = SagarDarkEmerald,
    secondary = SagarDarkCobalt,
    onSecondary = Color(0xFF0B1F44),
    secondaryContainer = Color(0xFF15294A),
    onSecondaryContainer = SagarDarkCobalt,
    tertiary = SagarDarkEmerald,
    onTertiary = OnSagarDarkEmerald,
    tertiaryContainer = SagarDarkEmeraldContainer,
    onTertiaryContainer = SagarDarkEmerald,
    background = SagarDarkCanvas,
    onBackground = SagarDarkInk,
    surface = SagarDarkCanvas,
    onSurface = SagarDarkInk,
    surfaceVariant = SagarDarkSurface,
    onSurfaceVariant = SagarDarkSecondaryInk,
    surfaceContainerLowest = SagarDarkCanvas,
    surfaceContainerLow = SagarDarkSurface,
    surfaceContainer = SagarDarkSurfaceElevated,
    surfaceContainerHigh = SagarDarkSurfaceHigh,
    surfaceContainerHighest = Color(0xFF2D3A54),
    outline = SagarDarkOutlineStrong,
    outlineVariant = SagarDarkOutline,
    error = SagarDarkRed,
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF451218),
    onErrorContainer = Color(0xFFFECACA)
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
    themeMode: SagarThemeMode = SagarThemeMode.DARK,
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
        useDark -> SagarDarkColorScheme
        else -> SagarLightColorScheme
    }

    val semanticColors = if (useDark) SagarDarkSemanticColors else SagarLightSemanticColors

    CompositionLocalProvider(LocalSagarColors provides semanticColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = SagarTypography,
            shapes = SagarShapes,
            content = content
        )
    }
}
