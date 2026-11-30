package xyz.sagartracker.app.ui.screens.auth

import android.content.Intent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Route
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import kotlinx.coroutines.launch
import xyz.sagartracker.app.data.AuthResult
import xyz.sagartracker.app.data.SagarApiClient
import xyz.sagartracker.app.data.SagarFleetRepository
import xyz.sagartracker.app.ui.components.LivePulseBadge
import xyz.sagartracker.app.ui.components.SagarBrandLogoBadge
import xyz.sagartracker.app.ui.components.ThemeTogglePill
import xyz.sagartracker.app.ui.theme.LocalSagarColors
import xyz.sagartracker.app.ui.theme.SagarThemeMode
import xyz.sagartracker.app.ui.theme.tabular

@Composable
fun LoginScreen(
    themeMode: SagarThemeMode,
    routeCount: Int,
    onToggleTheme: () -> Unit,
    onSignInSuccess: (String, Boolean) -> Unit,
    onContinueAsGuest: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val sagarColors = LocalSagarColors.current
    val focusManager = LocalFocusManager.current
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    var emailOrEnrollment by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var passwordVisible by rememberSaveable { mutableStateOf(false) }
    var rememberMe by rememberSaveable { mutableStateOf(true) }
    var isAuthenticating by rememberSaveable { mutableStateOf(false) }
    var emailError by rememberSaveable { mutableStateOf<String?>(null) }
    var passwordError by rememberSaveable { mutableStateOf<String?>(null) }

    val cardOffsetX = remember { Animatable(0f) }
    val cardOffsetY = remember { Animatable(24f) }
    val cardRotationZ = remember { Animatable(-2.2f) }
    val cardSquash = remember { Animatable(-0.04f) }

    fun triggerCardJiggle(kickX: Float = 16f, kickY: Float = -6f, kickRot: Float = 2.4f, kickSquash: Float = 0.035f) {
        scope.launch {
            launch {
                cardOffsetX.snapTo(kickX)
                cardOffsetX.animateTo(
                    0f,
                    spring(dampingRatio = 0.34f, stiffness = Spring.StiffnessMediumLow)
                )
            }
            launch {
                cardOffsetY.snapTo(kickY)
                cardOffsetY.animateTo(
                    0f,
                    spring(dampingRatio = 0.38f, stiffness = Spring.StiffnessMediumLow)
                )
            }
            launch {
                cardRotationZ.snapTo(kickRot)
                cardRotationZ.animateTo(
                    0f,
                    spring(dampingRatio = 0.32f, stiffness = Spring.StiffnessMedium)
                )
            }
            launch {
                cardSquash.snapTo(kickSquash)
                cardSquash.animateTo(
                    0f,
                    spring(dampingRatio = 0.35f, stiffness = Spring.StiffnessMedium)
                )
            }
        }
    }

    LaunchedEffect(Unit) {
        triggerCardJiggle(kickX = 0f, kickY = 22f, kickRot = -1.8f, kickSquash = -0.03f)
    }

    fun executeSignIn() {
        focusManager.clearFocus()
        val trimmedId = emailOrEnrollment.trim()
        val trimmedPw = password.trim()

        val idOk = trimmedId.length >= 3
        val pwOk = trimmedPw.length >= 6

        emailError = if (idOk) null else "Enter your SISTec email or enrollment number."
        passwordError = if (pwOk) null else "Password must be at least 6 characters."

        if (!idOk || !pwOk) {
            triggerCardJiggle(kickX = -26f, kickY = 4f, kickRot = -2.8f, kickSquash = 0.032f)
            return
        }

        isAuthenticating = true
        scope.launch {
            val result = SagarApiClient.login(
                user = trimmedId,
                password = trimmedPw,
                remember = rememberMe
            )
            isAuthenticating = false
            when (result) {
                is AuthResult.Success -> onSignInSuccess(result.displayName, rememberMe)
                is AuthResult.Error -> {
                    passwordError = result.message
                    triggerCardJiggle(kickX = 26f, kickY = 4f, kickRot = 2.8f, kickSquash = 0.032f)
                    snackbarHostState.showSnackbar(result.message)
                }
            }
        }
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            val primaryColor = MaterialTheme.colorScheme.primary
            val skyColor = sagarColors.skyBlue

            Canvas(modifier = Modifier.fillMaxSize()) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(primaryColor.copy(alpha = if (sagarColors.isDark) 0.16f else 0.09f), Color.Transparent),
                        center = Offset(size.width * 0.85f, size.height * 0.10f),
                        radius = size.width * 0.78f,
                    ),
                    center = Offset(size.width * 0.85f, size.height * 0.10f),
                    radius = size.width * 0.78f,
                )

                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(skyColor.copy(alpha = if (sagarColors.isDark) 0.12f else 0.07f), Color.Transparent),
                        center = Offset(size.width * 0.12f, size.height * 0.90f),
                        radius = size.width * 0.68f,
                    ),
                    center = Offset(size.width * 0.12f, size.height * 0.90f),
                    radius = size.width * 0.68f,
                )
            }

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .navigationBarsPadding()
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 22.dp, vertical = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    LivePulseBadge(
                        label = "$routeCount Campus Corridors",
                        isLive = true
                    )

                    ThemeTogglePill(themeMode = themeMode, onToggle = onToggleTheme)
                }

                Spacer(modifier = Modifier.weight(1f, fill = true))
                Spacer(modifier = Modifier.height(20.dp))

                // Centered Hero Logo Crest
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.padding(bottom = 18.dp)
                ) {
                    SagarBrandLogoBadge(size = 64.dp)
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = "Sagar Tracker",
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Text(
                        text = "SISTec Gandhi Nagar · Bhopal & MP Transit",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 420.dp)
                        .graphicsLayer {
                            translationX = cardOffsetX.value
                            translationY = cardOffsetY.value
                            rotationZ = cardRotationZ.value
                            scaleX = 1f + cardSquash.value
                            scaleY = 1f - cardSquash.value
                        }
                        .pointerInput(Unit) {
                            detectDragGestures(
                                onDrag = { change, dragAmount ->
                                    change.consume()
                                    scope.launch {
                                        val nextX = (cardOffsetX.value + dragAmount.x * 0.45f).coerceIn(-68f, 68f)
                                        val nextY = (cardOffsetY.value + dragAmount.y * 0.45f).coerceIn(-48f, 48f)
                                        cardOffsetX.snapTo(nextX)
                                        cardOffsetY.snapTo(nextY)
                                        cardRotationZ.snapTo((nextX * 0.045f).coerceIn(-3f, 3f))
                                    }
                                },
                                onDragEnd = {
                                    triggerCardJiggle(
                                        kickX = cardOffsetX.value,
                                        kickY = cardOffsetY.value,
                                        kickRot = cardRotationZ.value,
                                        kickSquash = 0.028f
                                    )
                                },
                                onDragCancel = {
                                    triggerCardJiggle(
                                        kickX = cardOffsetX.value,
                                        kickY = cardOffsetY.value,
                                        kickRot = cardRotationZ.value,
                                        kickSquash = 0.024f
                                    )
                                }
                            )
                        },
                    shape = RoundedCornerShape(26.dp),
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(0.9.dp, MaterialTheme.colorScheme.outlineVariant),
                    shadowElevation = 6.dp
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 22.dp, vertical = 24.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Route,
                                contentDescription = null,
                                tint = primaryColor,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Student & Faculty Access",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "Track live campus buses, stops & Bhopal fleet corridors.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )

                        Spacer(modifier = Modifier.height(18.dp))

                        OutlinedTextField(
                            value = emailOrEnrollment,
                            onValueChange = {
                                emailOrEnrollment = it
                                if (emailError != null) emailError = null
                            },
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Email or enrollment") },
                            placeholder = { Text("you@sistec.ac.in") },
                            singleLine = true,
                            isError = emailError != null,
                            shape = RoundedCornerShape(14.dp),
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Email,
                                imeAction = ImeAction.Next,
                            ),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.45f),
                                unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.35f),
                                focusedBorderColor = primaryColor,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
                            ),
                        )

                        AnimatedVisibility(
                            visible = emailError != null,
                            enter = fadeIn(),
                            exit = fadeOut(),
                        ) {
                            Text(
                                text = emailError.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                                modifier = Modifier.padding(start = 4.dp, top = 4.dp),
                            )
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        OutlinedTextField(
                            value = password,
                            onValueChange = {
                                password = it
                                if (passwordError != null) passwordError = null
                            },
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Password") },
                            placeholder = { Text("••••••••") },
                            trailingIcon = {
                                IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                    Icon(
                                        imageVector = if (passwordVisible) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                        contentDescription = if (passwordVisible) "Hide password" else "Show password",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.size(20.dp),
                                    )
                                }
                            },
                            singleLine = true,
                            isError = passwordError != null,
                            visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                            shape = RoundedCornerShape(14.dp),
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Password,
                                imeAction = ImeAction.Done,
                            ),
                            keyboardActions = KeyboardActions(onDone = { executeSignIn() }),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.45f),
                                unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.35f),
                                focusedBorderColor = primaryColor,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
                            ),
                        )

                        AnimatedVisibility(
                            visible = passwordError != null,
                            enter = fadeIn(),
                            exit = fadeOut(),
                        ) {
                            Text(
                                text = passwordError.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                                modifier = Modifier.padding(start = 4.dp, top = 4.dp),
                            )
                        }

                        Spacer(modifier = Modifier.height(6.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.clickable { rememberMe = !rememberMe },
                            ) {
                                Checkbox(
                                    checked = rememberMe,
                                    onCheckedChange = { rememberMe = it },
                                    colors = CheckboxDefaults.colors(
                                        checkedColor = primaryColor,
                                        checkmarkColor = MaterialTheme.colorScheme.onPrimary,
                                    ),
                                )
                                Text(
                                    text = "Keep signed in",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }

                            TextButton(
                                onClick = {
                                    scope.launch {
                                        snackbarHostState.showSnackbar("Contact SISTec Transport Desk at ${SagarFleetRepository.EMERGENCY_HOTLINE}")
                                    }
                                },
                            ) {
                                Text(
                                    text = "Need help?",
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = primaryColor,
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Button(
                            onClick = { executeSignIn() },
                            enabled = !isAuthenticating,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp),
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = primaryColor,
                                contentColor = MaterialTheme.colorScheme.onPrimary,
                            ),
                        ) {
                            if (isAuthenticating) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    color = MaterialTheme.colorScheme.onPrimary,
                                    strokeWidth = 2.dp,
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Text(
                                    text = "Signing in…",
                                    style = MaterialTheme.typography.labelLarge,
                                )
                            } else {
                                Text(
                                    text = "Sign in",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                )
                            }
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            HorizontalDivider(
                                modifier = Modifier.weight(1f),
                                thickness = 0.6.dp,
                                color = MaterialTheme.colorScheme.outlineVariant,
                            )
                            Text(
                                text = "or",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            HorizontalDivider(
                                modifier = Modifier.weight(1f),
                                thickness = 0.6.dp,
                                color = MaterialTheme.colorScheme.outlineVariant,
                            )
                        }

                        OutlinedButton(
                            onClick = onContinueAsGuest,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp),
                            shape = CircleShape,
                            border = BorderStroke(0.9.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Explore,
                                contentDescription = null,
                                tint = primaryColor,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Continue as guest",
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.weight(1f, fill = true))
                Spacer(modifier = Modifier.height(18.dp))

                Surface(
                    modifier = Modifier.clickable {
                        val intent = Intent(Intent.ACTION_DIAL, "tel:${SagarFleetRepository.EMERGENCY_HOTLINE}".toUri())
                        context.startActivity(intent)
                    },
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(0.8.dp, MaterialTheme.colorScheme.outlineVariant),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 13.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Phone,
                            contentDescription = null,
                            tint = primaryColor,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            text = "24×7 Transport Desk · ${SagarFleetRepository.EMERGENCY_HOTLINE}",
                            style = MaterialTheme.typography.bodySmall.tabular(),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                        )
                    }
                }
            }
        }
    }
}
