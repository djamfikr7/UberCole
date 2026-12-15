# Android Client Guide

**Last Updated:** 2026-04-14  
**Platform:** Android 8.0+ (API 26+)  
**Language:** Kotlin 1.9.22  
**UI Framework:** Jetpack Compose

---

## Overview

The Android client is a native Kotlin application using modern Android architecture components. It supports both passenger and driver roles with real-time location tracking and map visualization.

---

## Technology Stack

| Component | Technology | Version | Purpose |
|-----------|-----------|---------|---------|
| **Language** | Kotlin | 1.9.22 | Type-safe, coroutine-based |
| **UI** | Jetpack Compose | 1.5.8 | Declarative UI |
| **Maps** | MapLibre SDK | 10.0.0 | Open-source map rendering |
| **Networking** | Retrofit + OkHttp | 2.9.0 | REST API client |
| **WebSocket** | Ktor Client | 2.3.7 | Real-time communication |
| **DI** | Hilt | 2.50 | Dependency injection |
| **Location** | FusedLocationProvider | latest | GPS tracking |
| **Min SDK** | Android 8.0 | API 26 | Oreo+ |
| **Target SDK** | Android 14 | API 34 | Latest features |

---

## Project Structure

```
android/
├── build.gradle.kts              # Dependencies and build config
├── src/
│   ├── main/
│   │   ├── kotlin/com/uberclone92/
│   │   │   ├── MainActivity.kt                    # App entry point
│   │   │   ├── service/
│   │   │   │   └── DriverLocationService.kt       # GPS foreground service
│   │   │   ├── ui/                                # Compose screens (planned)
│   │   │   │   ├── passenger/
│   │   │   │   │   ├── HomeScreen.kt
│   │   │   │   │   ├── TripRequestScreen.kt
│   │   │   │   │   └── TripTrackingScreen.kt
│   │   │   │   └── driver/
│   │   │   │       ├── DriverHomeScreen.kt
│   │   │   │       └── ActiveTripScreen.kt
│   │   │   ├── data/                              # Data layer (planned)
│   │   │   │   ├── api/
│   │   │   │   │   ├── ApiService.kt              # Retrofit interface
│   │   │   │   │   └── WebSocketManager.kt        # WS connection
│   │   │   │   ├── model/
│   │   │   │   │   ├── Trip.kt
│   │   │   │   │   ├── Driver.kt
│   │   │   │   │   └── Location.kt
│   │   │   │   └── repository/
│   │   │   │       ├── TripRepository.kt
│   │   │   │       └── LocationRepository.kt
│   │   │   └── di/                                # Hilt modules (planned)
│   │   │       ├── NetworkModule.kt
│   │   │       └── RepositoryModule.kt
│   │   ├── res/
│   │   │   ├── values/
│   │   │   │   ├── strings.xml
│   │   │   │   └── themes.xml
│   │   │   └── drawable/
│   │   └── AndroidManifest.xml
│   └── test/                                      # Unit tests (planned)
└── proguard-rules.pro
```

---

## Key Components

### MainActivity.kt

Entry point for the application. Uses Jetpack Compose for UI.

```kotlin
@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    Greeting("UberClone92 Passenger")
                }
            }
        }
    }
}
```

**Status:** 🟡 Skeleton (needs navigation and screens)

**Planned Features:**
- Navigation graph (Compose Navigation)
- Role selection (Passenger vs Driver)
- Authentication flow
- Map integration

---

### DriverLocationService.kt

Foreground service for continuous GPS tracking (drivers only).

```kotlin
class DriverLocationService : Service() {
    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    private val serviceScope = CoroutineScope(Dispatchers.IO + Job())

    override fun onCreate() {
        super.onCreate()
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)
        
        locationCallback = object : LocationCallback() {
            override fun onLocationResult(locationResult: LocationResult) {
                locationResult.lastLocation?.let {
                    sendLocationToBackend(it)
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(1, createNotification())
        requestLocationUpdates()
        return START_STICKY
    }

    private fun requestLocationUpdates() {
        val locationRequest = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000)
            .setMinUpdateIntervalMillis(2000)
            .build()
        
        try {
            fusedLocationClient.requestLocationUpdates(locationRequest, locationCallback, null)
        } catch (unlikely: SecurityException) {
            // Handle permission denial
        }
    }

    private fun sendLocationToBackend(location: Location) {
        serviceScope.launch {
            // WebSocket message to backend
        }
    }
}
```

**Update Intervals:**
- **Active Trip:** 2-5 seconds
- **Idle:** 10 seconds
- **Accuracy:** `PRIORITY_HIGH_ACCURACY`

**Status:** ✅ Complete (needs WebSocket integration)

---

## Dependencies

From `build.gradle.kts`:

```kotlin
dependencies {
    // Core
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.7.0")
    
    // Compose
    implementation("androidx.activity:activity-compose:1.8.2")
    implementation(platform("androidx.compose:compose-bom:2023.10.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    
    // Maps
    implementation("org.maplibre.gl:android-sdk:10.0.0")
    
    // Networking
    implementation("com.squareup.retrofit2:retrofit:2.9.0")
    implementation("com.squareup.retrofit2:converter-gson:2.9.0")
    implementation("io.ktor:ktor-client-okhttp:2.3.7")
    
    // Hilt
    implementation("com.google.dagger:hilt-android:2.50")
    kapt("com.google.dagger:hilt-compiler:2.50")
}
```

---

## Permissions

Required in `AndroidManifest.xml`:

```xml
<!-- Location -->
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

<!-- Foreground Service -->
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />

<!-- Network -->
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

<!-- Notifications -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

**Runtime Permissions:**
- Location (fine + coarse) — Requested on first launch
- Background location — Requested when driver goes online
- Notifications — Requested for trip updates

---

## MapLibre Integration (Planned)

### Setup

```kotlin
@Composable
fun MapScreen() {
    val context = LocalContext.current
    
    AndroidView(
        factory = { ctx ->
            MapView(ctx).apply {
                getMapAsync { mapLibreMap ->
                    mapLibreMap.setStyle("https://localhost:3000/styles/basic.json") {
                        // Style loaded, add markers
                    }
                }
            }
        },
        modifier = Modifier.fillMaxSize()
    )
}
```

### Tile Source

Points to local Martin server:

```json
{
  "version": 8,
  "sources": {
    "uber_tiles": {
      "type": "vector",
      "tiles": ["https://localhost:3000/tiles/{z}/{x}/{y}.pbf"]
    }
  }
}
```

---

## API Client (Planned)

### Retrofit Interface

```kotlin
interface ApiService {
    @POST("api/v1/auth/login")
    suspend fun login(@Body credentials: LoginRequest): LoginResponse
    
    @GET("api/v1/drivers/nearby")
    suspend fun getNearbyDrivers(
        @Query("lat") lat: Double,
        @Query("lng") lng: Double
    ): List<NearbyDriver>
    
    @POST("api/v1/trips/request")
    suspend fun requestTrip(@Body request: TripRequest): TripResponse
    
    @PATCH("api/v1/trips/{id}/state")
    suspend fun updateTripState(
        @Path("id") tripId: String,
        @Body state: StateUpdate
    ): TripResponse
}
```

### Hilt Module

```kotlin
@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {
    @Provides
    @Singleton
    fun provideRetrofit(): Retrofit {
        return Retrofit.Builder()
            .baseUrl("https://localhost/")
            .addConverterFactory(GsonConverterFactory.create())
            .build()
    }
    
    @Provides
    @Singleton
    fun provideApiService(retrofit: Retrofit): ApiService {
        return retrofit.create(ApiService::class.java)
    }
}
```

---

## WebSocket Manager (Planned)

```kotlin
class WebSocketManager @Inject constructor() {
    private var webSocket: WebSocket? = null
    private val client = OkHttpClient()
    
    fun connect(userId: String, token: String) {
        val request = Request.Builder()
            .url("wss://localhost/ws/$userId?token=$token")
            .build()
        
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                handleMessage(text)
            }
            
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                // Reconnect with exponential backoff
            }
        })
    }
    
    fun sendLocation(lat: Double, lng: Double, bearing: Float, speed: Float) {
        val message = """
            {
              "type": "LOCATION_UPDATE",
              "payload": {
                "lat": $lat,
                "lng": $lng,
                "bearing": $bearing,
                "speed": $speed,
                "timestamp": "${Instant.now()}"
              }
            }
        """.trimIndent()
        
        webSocket?.send(message)
    }
    
    private fun handleMessage(json: String) {
        // Parse and emit to StateFlow
    }
}
```

---

## Architecture Pattern

### MVVM with Clean Architecture

```
UI Layer (Compose)
    ↓
ViewModel (StateFlow)
    ↓
Repository (Data abstraction)
    ↓
Data Sources (API, WebSocket, Local DB)
```

### Example ViewModel

```kotlin
@HiltViewModel
class TripViewModel @Inject constructor(
    private val tripRepository: TripRepository,
    private val locationRepository: LocationRepository
) : ViewModel() {
    
    private val _tripState = MutableStateFlow<TripState>(TripState.Idle)
    val tripState: StateFlow<TripState> = _tripState.asStateFlow()
    
    fun requestTrip(pickup: LatLng, destination: LatLng) {
        viewModelScope.launch {
            _tripState.value = TripState.Loading
            try {
                val trip = tripRepository.requestTrip(pickup, destination)
                _tripState.value = TripState.Success(trip)
            } catch (e: Exception) {
                _tripState.value = TripState.Error(e.message)
            }
        }
    }
}
```

---

## Offline Support (Planned)

### Local Database (Room)

```kotlin
@Entity(tableName = "cached_trips")
data class CachedTrip(
    @PrimaryKey val id: String,
    val state: String,
    val pickupLat: Double,
    val pickupLng: Double,
    val destinationLat: Double,
    val destinationLng: Double,
    val syncStatus: SyncStatus
)
```

### WorkManager for Sync

```kotlin
class LocationSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        // Upload cached GPS points when network available
        return Result.success()
    }
}
```

---

## Testing Strategy

### Unit Tests (Planned)
- ViewModel logic
- Repository layer
- Data transformations

### Instrumentation Tests (Planned)
- Compose UI tests
- Location service tests
- API integration tests

### Example Test

```kotlin
@Test
fun `requestTrip updates state to Success`() = runTest {
    val viewModel = TripViewModel(mockRepository, mockLocationRepository)
    
    viewModel.requestTrip(LatLng(-1.2833, 36.8167), LatLng(-1.2921, 36.8219))
    
    val state = viewModel.tripState.value
    assertTrue(state is TripState.Success)
}
```

---

## Build Configuration

### Gradle Properties

```kotlin
android {
    namespace = "com.uberclone92"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.uberclone92"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    
    buildFeatures {
        compose = true
    }
    
    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.8"
    }
}
```

---

## Development Workflow

### Running the App

```bash
# Connect device or start emulator
adb devices

# Install and run
./gradlew installDebug
adb shell am start -n com.uberclone92/.MainActivity

# View logs
adb logcat | grep UberClone92
```

### Debugging Location

```bash
# Simulate GPS coordinates (emulator)
adb emu geo fix 36.8167 -1.2833

# Check location permissions
adb shell dumpsys package com.uberclone92 | grep permission
```

---

## Security Considerations

### JWT Storage

```kotlin
// Use EncryptedSharedPreferences
val masterKey = MasterKey.Builder(context)
    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
    .build()

val encryptedPrefs = EncryptedSharedPreferences.create(
    context,
    "secure_prefs",
    masterKey,
    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
)

encryptedPrefs.edit().putString("jwt_token", token).apply()
```

### SSL Pinning (Planned)

```kotlin
val certificatePinner = CertificatePinner.Builder()
    .add("localhost", "sha256/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
    .build()

val client = OkHttpClient.Builder()
    .certificatePinner(certificatePinner)
    .build()
```

---

## Next Steps

1. **Implement Navigation** — Compose Navigation with role-based routing
2. **MapLibre Integration** — Display map with driver markers
3. **API Client** — Complete Retrofit + WebSocket implementation
4. **Authentication Flow** — Login screen with JWT storage
5. **Trip Request UI** — Pickup/destination selection with autocomplete
6. **Real-Time Tracking** — Driver location updates on map
7. **Testing** — Unit and instrumentation tests

---

## Related Documentation

- [Backend API Reference](./backend-api.md)
- [Real-Time Communication](./realtime-communication.md)
- [Authentication & Security](./auth-security.md)

---

## Implementation Files

- [MainActivity.kt](../../android/src/main/kotlin/com/uberclone92/MainActivity.kt)
- [DriverLocationService.kt](../../android/src/main/kotlin/com/uberclone92/service/DriverLocationService.kt)
- [build.gradle.kts](../../android/build.gradle.kts)
