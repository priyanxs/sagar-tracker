# Keep Kotlin Serialization & WebView JavascriptInterface metadata
-keepattributes *Annotation*, InnerClasses, JavascriptInterface
-dontnote kotlinx.serialization.AnnotationsKt

# Preserve AndroidBridge methods called from Leaflet WebView JS
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Kotlin Serialization companions & generated serializers
-keepclassmembers class xyz.sagartracker.app.navigation.** {
    *** Companion;
}
-keepclassmembers class xyz.sagartracker.app.data.** {
    *** Companion;
}
-keepclassmembers class xyz.sagartracker.app.ui.components.** {
    *** Companion;
}
-keep,includedescriptorclasses class xyz.sagartracker.app.navigation.**$$serializer { *; }
-keep,includedescriptorclasses class xyz.sagartracker.app.data.**$$serializer { *; }
-keep,includedescriptorclasses class xyz.sagartracker.app.ui.components.**$$serializer { *; }
