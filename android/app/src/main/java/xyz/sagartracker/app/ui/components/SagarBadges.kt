package xyz.sagartracker.app.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import xyz.sagartracker.app.data.BusLiveStatus
import xyz.sagartracker.app.ui.theme.LocalSagarColors
import xyz.sagartracker.app.ui.theme.SagarThemeMode
import xyz.sagartracker.app.ui.theme.tabular

@Composable
fun LivePulseBadge(
    label: String = "Live",
    isLive: Boolean = true,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    val infiniteTransition = rememberInfiniteTransition(label = "live_pulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.28f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1000),
            repeatMode = RepeatMode.Reverse
        ),
        label = "dot_alpha"
    )

    val dotColor = if (isLive) sagarColors.liveGreen else MaterialTheme.colorScheme.onSurfaceVariant
    val bgColor = if (isLive) sagarColors.glassSurface else MaterialTheme.colorScheme.surfaceContainerHigh

    Surface(
        modifier = modifier.semantics(mergeDescendants = true) {},
        shape = CircleShape,
        color = bgColor,
        border = BorderStroke(
            0.8.dp,
            if (isLive) dotColor.copy(alpha = 0.35f) else sagarColors.glassBorder
        )
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(6.dp)
                    .alpha(if (isLive) pulseAlpha else 0.7f)
                    .clip(CircleShape)
                    .background(dotColor)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall.tabular(),
                color = dotColor,
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

@Composable
fun BusStatusBadge(
    status: BusLiveStatus,
    speedKmh: Int = 0,
    isFresh: Boolean = true,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    val bg: Color
    val fg: Color
    val text: String
    val showDot: Boolean

    when (status) {
        BusLiveStatus.MOVING -> {
            bg = sagarColors.liveGreenSoft
            fg = sagarColors.liveGreen
            text = if (speedKmh > 0) "$speedKmh km/h" else "Moving"
            showDot = true
        }
        BusLiveStatus.IDLE -> {
            bg = sagarColors.warningAmberSoft
            fg = sagarColors.warningAmber
            text = "Idle"
            showDot = true
        }
        BusLiveStatus.STOPPED -> {
            if (isFresh) {
                bg = sagarColors.skyBlueSoft
                fg = sagarColors.skyBlue
                text = "Parked · GPS"
                showDot = true
            } else {
                bg = MaterialTheme.colorScheme.surfaceContainerHigh
                fg = MaterialTheme.colorScheme.onSurfaceVariant
                text = "Stopped"
                showDot = false
            }
        }
        BusLiveStatus.INACTIVE -> {
            bg = MaterialTheme.colorScheme.surfaceContainerHigh
            fg = MaterialTheme.colorScheme.onSurfaceVariant
            text = "Offline"
            showDot = false
        }
    }

    Surface(
        modifier = modifier,
        shape = CircleShape,
        color = bg
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (showDot) {
                Box(
                    modifier = Modifier
                        .size(5.5.dp)
                        .clip(CircleShape)
                        .background(fg)
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelSmall.tabular(),
                color = fg
            )
        }
    }
}

@Composable
fun RouteNumberPill(
    routeNumber: Int,
    isSelected: Boolean = false,
    modifier: Modifier = Modifier
) {
    val container by animateColorAsState(
        targetValue = if (isSelected) {
            MaterialTheme.colorScheme.primary
        } else {
            MaterialTheme.colorScheme.surfaceContainerHigh
        },
        label = "route_pill_bg"
    )
    val content by animateColorAsState(
        targetValue = if (isSelected) {
            MaterialTheme.colorScheme.onPrimary
        } else {
            MaterialTheme.colorScheme.onSurface
        },
        label = "route_pill_fg"
    )

    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(11.dp),
        color = container
    ) {
        Text(
            text = routeNumber.toString().padStart(2, '0'),
            style = MaterialTheme.typography.labelMedium.tabular().copy(fontWeight = FontWeight.Bold),
            color = content,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
        )
    }
}

@Composable
fun SagarBrandLogoBadge(
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.size(40.dp),
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.primary
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                imageVector = Icons.Rounded.DirectionsBus,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}

@Composable
fun ThemeTogglePill(
    themeMode: SagarThemeMode,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sagarColors = LocalSagarColors.current
    val isDark = sagarColors.isDark
    Surface(
        onClick = onToggle,
        modifier = modifier,
        shape = CircleShape,
        color = sagarColors.glassSurface,
        border = BorderStroke(0.8.dp, sagarColors.glassBorder)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Icon(
                imageVector = if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                contentDescription = if (isDark) "Switch to Light mode" else "Switch to Dark mode",
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(14.dp)
            )
            Text(
                text = if (isDark) "Light" else "Dark",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
        }
    }
}
