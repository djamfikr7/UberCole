.
├── ai-models
│   ├── face-rec
│   │   └── rec_service.py
│   ├── ocr
│   │   └── ocr_service.py
│   ├── requirements.txt
│   └── translation
│       └── translate_service.py
├── apps
│   ├── admin_dashboard
│   │   ├── admin_dashboard.iml
│   │   ├── analysis_options.yaml
│   │   ├── lib
│   │   │   ├── main.dart
│   │   │   └── src
│   │   │       ├── core
│   │   │       │   ├── layout
│   │   │       │   │   └── admin_layout.dart
│   │   │       │   ├── router.dart
│   │   │       │   └── theme.dart
│   │   │       └── features
│   │   │           ├── admin_operations_provider.dart
│   │   │           ├── bookings
│   │   │           │   └── screens
│   │   │           │       └── booking_history_screen.dart
│   │   │           ├── dashboard
│   │   │           │   ├── providers
│   │   │           │   │   └── dashboard_provider.dart
│   │   │           │   └── screens
│   │   │           │       └── dashboard_screen.dart
│   │   │           ├── fraud
│   │   │           │   └── screens
│   │   │           │       └── fraud_alerts_screen.dart
│   │   │           ├── monitoring
│   │   │           │   ├── providers
│   │   │           │   │   └── monitoring_provider.dart
│   │   │           │   └── screens
│   │   │           │       └── monitoring_screen.dart
│   │   │           ├── payments
│   │   │           │   ├── providers
│   │   │           │   │   └── payout_provider.dart
│   │   │           │   └── screens
│   │   │           │       └── payouts_screen.dart
│   │   │           └── users
│   │   │               ├── providers
│   │   │               │   └── user_provider.dart
│   │   │               └── screens
│   │   │                   └── user_management_screen.dart
│   │   ├── pubspec.lock
│   │   ├── pubspec.yaml
│   │   ├── README.md
│   │   ├── test
│   │   │   └── widget_test.dart
│   │   └── web
│   │       ├── favicon.png
│   │       ├── icons
│   │       │   ├── Icon-192.png
│   │       │   ├── Icon-512.png
│   │       │   ├── Icon-maskable-192.png
│   │       │   └── Icon-maskable-512.png
│   │       ├── index.html
│   │       └── manifest.json
│   ├── driver_app
│   │   ├── analysis_options.yaml
│   │   ├── android
│   │   │   ├── app
│   │   │   │   ├── build.gradle.kts
│   │   │   │   └── src
│   │   │   │       ├── debug
│   │   │   │       │   └── AndroidManifest.xml
│   │   │   │       ├── main
│   │   │   │       │   ├── AndroidManifest.xml
│   │   │   │       │   ├── java
│   │   │   │       │   │   └── io
│   │   │   │       │   │       └── flutter
│   │   │   │       │   │           └── plugins
│   │   │   │       │   │               └── GeneratedPluginRegistrant.java
│   │   │   │       │   ├── kotlin
│   │   │   │       │   │   └── com
│   │   │   │       │   │       └── trippo
│   │   │   │       │   │           └── driver_app
│   │   │   │       │   │               └── MainActivity.kt
│   │   │   │       │   └── res
│   │   │   │       │       ├── drawable
│   │   │   │       │       │   └── launch_background.xml
│   │   │   │       │       ├── drawable-v21
│   │   │   │       │       │   └── launch_background.xml
│   │   │   │       │       ├── mipmap-hdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-mdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-xhdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-xxhdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-xxxhdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── values
│   │   │   │       │       │   └── styles.xml
│   │   │   │       │       └── values-night
│   │   │   │       │           └── styles.xml
│   │   │   │       └── profile
│   │   │   │           └── AndroidManifest.xml
│   │   │   ├── build.gradle.kts
│   │   │   ├── driver_app_android.iml
│   │   │   ├── gradle
│   │   │   │   └── wrapper
│   │   │   │       ├── gradle-wrapper.jar
│   │   │   │       └── gradle-wrapper.properties
│   │   │   ├── gradle.properties
│   │   │   ├── gradlew
│   │   │   ├── gradlew.bat
│   │   │   ├── local.properties
│   │   │   └── settings.gradle.kts
│   │   ├── driver_app.iml
│   │   ├── ios
│   │   │   ├── Flutter
│   │   │   │   ├── AppFrameworkInfo.plist
│   │   │   │   ├── Debug.xcconfig
│   │   │   │   ├── ephemeral
│   │   │   │   │   ├── flutter_lldb_helper.py
│   │   │   │   │   └── flutter_lldbinit
│   │   │   │   ├── flutter_export_environment.sh
│   │   │   │   ├── Generated.xcconfig
│   │   │   │   └── Release.xcconfig
│   │   │   ├── Runner
│   │   │   │   ├── AppDelegate.swift
│   │   │   │   ├── Assets.xcassets
│   │   │   │   │   ├── AppIcon.appiconset
│   │   │   │   │   │   ├── Contents.json
│   │   │   │   │   │   ├── Icon-App-1024x1024@1x.png
│   │   │   │   │   │   ├── Icon-App-20x20@1x.png
│   │   │   │   │   │   ├── Icon-App-20x20@2x.png
│   │   │   │   │   │   ├── Icon-App-20x20@3x.png
│   │   │   │   │   │   ├── Icon-App-29x29@1x.png
│   │   │   │   │   │   ├── Icon-App-29x29@2x.png
│   │   │   │   │   │   ├── Icon-App-29x29@3x.png
│   │   │   │   │   │   ├── Icon-App-40x40@1x.png
│   │   │   │   │   │   ├── Icon-App-40x40@2x.png
│   │   │   │   │   │   ├── Icon-App-40x40@3x.png
│   │   │   │   │   │   ├── Icon-App-60x60@2x.png
│   │   │   │   │   │   ├── Icon-App-60x60@3x.png
│   │   │   │   │   │   ├── Icon-App-76x76@1x.png
│   │   │   │   │   │   ├── Icon-App-76x76@2x.png
│   │   │   │   │   │   └── Icon-App-83.5x83.5@2x.png
│   │   │   │   │   └── LaunchImage.imageset
│   │   │   │   │       ├── Contents.json
│   │   │   │   │       ├── LaunchImage@2x.png
│   │   │   │   │       ├── LaunchImage@3x.png
│   │   │   │   │       ├── LaunchImage.png
│   │   │   │   │       └── README.md
│   │   │   │   ├── Base.lproj
│   │   │   │   │   ├── LaunchScreen.storyboard
│   │   │   │   │   └── Main.storyboard
│   │   │   │   ├── GeneratedPluginRegistrant.h
│   │   │   │   ├── GeneratedPluginRegistrant.m
│   │   │   │   ├── Info.plist
│   │   │   │   └── Runner-Bridging-Header.h
│   │   │   ├── RunnerTests
│   │   │   │   └── RunnerTests.swift
│   │   │   ├── Runner.xcodeproj
│   │   │   │   ├── project.pbxproj
│   │   │   │   ├── project.xcworkspace
│   │   │   │   │   ├── contents.xcworkspacedata
│   │   │   │   │   └── xcshareddata
│   │   │   │   │       ├── IDEWorkspaceChecks.plist
│   │   │   │   │       └── WorkspaceSettings.xcsettings
│   │   │   │   └── xcshareddata
│   │   │   │       └── xcschemes
│   │   │   │           └── Runner.xcscheme
│   │   │   └── Runner.xcworkspace
│   │   │       ├── contents.xcworkspacedata
│   │   │       └── xcshareddata
│   │   │           ├── IDEWorkspaceChecks.plist
│   │   │           └── WorkspaceSettings.xcsettings
│   │   ├── lib
│   │   │   ├── main.dart
│   │   │   └── src
│   │   │       └── features
│   │   │           ├── auth
│   │   │           │   ├── login_screen.dart
│   │   │           │   ├── otp_screen.dart
│   │   │           │   └── register_screen.dart
│   │   │           ├── booking
│   │   │           │   ├── active_trip_screen.dart
│   │   │           │   └── ride_request_screen.dart
│   │   │           ├── home
│   │   │           │   └── driver_home_screen.dart
│   │   │           └── trips
│   │   │               └── active_trip_screen.dart
│   │   ├── linux
│   │   │   ├── CMakeLists.txt
│   │   │   ├── flutter
│   │   │   │   ├── CMakeLists.txt
│   │   │   │   ├── ephemeral
│   │   │   │   ├── generated_plugin_registrant.cc
│   │   │   │   ├── generated_plugin_registrant.h
│   │   │   │   └── generated_plugins.cmake
│   │   │   └── runner
│   │   │       ├── CMakeLists.txt
│   │   │       ├── main.cc
│   │   │       ├── my_application.cc
│   │   │       └── my_application.h
│   │   ├── macos
│   │   │   ├── Flutter
│   │   │   │   ├── ephemeral
│   │   │   │   │   ├── flutter_export_environment.sh
│   │   │   │   │   └── Flutter-Generated.xcconfig
│   │   │   │   ├── Flutter-Debug.xcconfig
│   │   │   │   ├── Flutter-Release.xcconfig
│   │   │   │   └── GeneratedPluginRegistrant.swift
│   │   │   ├── Runner
│   │   │   │   ├── AppDelegate.swift
│   │   │   │   ├── Assets.xcassets
│   │   │   │   │   └── AppIcon.appiconset
│   │   │   │   │       ├── app_icon_1024.png
│   │   │   │   │       ├── app_icon_128.png
│   │   │   │   │       ├── app_icon_16.png
│   │   │   │   │       ├── app_icon_256.png
│   │   │   │   │       ├── app_icon_32.png
│   │   │   │   │       ├── app_icon_512.png
│   │   │   │   │       ├── app_icon_64.png
│   │   │   │   │       └── Contents.json
│   │   │   │   ├── Base.lproj
│   │   │   │   │   └── MainMenu.xib
│   │   │   │   ├── Configs
│   │   │   │   │   ├── AppInfo.xcconfig
│   │   │   │   │   ├── Debug.xcconfig
│   │   │   │   │   ├── Release.xcconfig
│   │   │   │   │   └── Warnings.xcconfig
│   │   │   │   ├── DebugProfile.entitlements
│   │   │   │   ├── Info.plist
│   │   │   │   ├── MainFlutterWindow.swift
│   │   │   │   └── Release.entitlements
│   │   │   ├── RunnerTests
│   │   │   │   └── RunnerTests.swift
│   │   │   ├── Runner.xcodeproj
│   │   │   │   ├── project.pbxproj
│   │   │   │   ├── project.xcworkspace
│   │   │   │   │   └── xcshareddata
│   │   │   │   │       └── IDEWorkspaceChecks.plist
│   │   │   │   └── xcshareddata
│   │   │   │       └── xcschemes
│   │   │   │           └── Runner.xcscheme
│   │   │   └── Runner.xcworkspace
│   │   │       ├── contents.xcworkspacedata
│   │   │       └── xcshareddata
│   │   │           └── IDEWorkspaceChecks.plist
│   │   ├── pubspec.lock
│   │   ├── pubspec.yaml
│   │   ├── README.md
│   │   ├── test
│   │   │   └── widget_test.dart
│   │   ├── web
│   │   │   ├── favicon.png
│   │   │   ├── icons
│   │   │   │   ├── Icon-192.png
│   │   │   │   ├── Icon-512.png
│   │   │   │   ├── Icon-maskable-192.png
│   │   │   │   └── Icon-maskable-512.png
│   │   │   ├── index.html
│   │   │   └── manifest.json
│   │   └── windows
│   │       ├── CMakeLists.txt
│   │       ├── flutter
│   │       │   ├── CMakeLists.txt
│   │       │   ├── ephemeral
│   │       │   ├── generated_plugin_registrant.cc
│   │       │   ├── generated_plugin_registrant.h
│   │       │   └── generated_plugins.cmake
│   │       └── runner
│   │           ├── CMakeLists.txt
│   │           ├── flutter_window.cpp
│   │           ├── flutter_window.h
│   │           ├── main.cpp
│   │           ├── resource.h
│   │           ├── resources
│   │           │   └── app_icon.ico
│   │           ├── runner.exe.manifest
│   │           ├── Runner.rc
│   │           ├── utils.cpp
│   │           ├── utils.h
│   │           ├── win32_window.cpp
│   │           └── win32_window.h
│   ├── rider_app
│   │   ├── analysis_options.yaml
│   │   ├── android
│   │   │   ├── app
│   │   │   │   ├── build.gradle.kts
│   │   │   │   └── src
│   │   │   │       ├── debug
│   │   │   │       │   └── AndroidManifest.xml
│   │   │   │       ├── main
│   │   │   │       │   ├── AndroidManifest.xml
│   │   │   │       │   ├── java
│   │   │   │       │   │   └── io
│   │   │   │       │   │       └── flutter
│   │   │   │       │   │           └── plugins
│   │   │   │       │   │               └── GeneratedPluginRegistrant.java
│   │   │   │       │   ├── kotlin
│   │   │   │       │   │   └── com
│   │   │   │       │   │       └── trippo
│   │   │   │       │   │           └── rider_app
│   │   │   │       │   │               └── MainActivity.kt
│   │   │   │       │   └── res
│   │   │   │       │       ├── drawable
│   │   │   │       │       │   └── launch_background.xml
│   │   │   │       │       ├── drawable-v21
│   │   │   │       │       │   └── launch_background.xml
│   │   │   │       │       ├── mipmap-hdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-mdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-xhdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-xxhdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── mipmap-xxxhdpi
│   │   │   │       │       │   └── ic_launcher.png
│   │   │   │       │       ├── values
│   │   │   │       │       │   └── styles.xml
│   │   │   │       │       └── values-night
│   │   │   │       │           └── styles.xml
│   │   │   │       └── profile
│   │   │   │           └── AndroidManifest.xml
│   │   │   ├── build.gradle.kts
│   │   │   ├── gradle
│   │   │   │   └── wrapper
│   │   │   │       ├── gradle-wrapper.jar
│   │   │   │       └── gradle-wrapper.properties
│   │   │   ├── gradle.properties
│   │   │   ├── gradlew
│   │   │   ├── gradlew.bat
│   │   │   ├── local.properties
│   │   │   ├── rider_app_android.iml
│   │   │   └── settings.gradle.kts
│   │   ├── ios
│   │   │   ├── Flutter
│   │   │   │   ├── AppFrameworkInfo.plist
│   │   │   │   ├── Debug.xcconfig
│   │   │   │   ├── ephemeral
│   │   │   │   │   ├── flutter_lldb_helper.py
│   │   │   │   │   └── flutter_lldbinit
│   │   │   │   ├── flutter_export_environment.sh
│   │   │   │   ├── Generated.xcconfig
│   │   │   │   └── Release.xcconfig
│   │   │   ├── Runner
│   │   │   │   ├── AppDelegate.swift
│   │   │   │   ├── Assets.xcassets
│   │   │   │   │   ├── AppIcon.appiconset
│   │   │   │   │   │   ├── Contents.json
│   │   │   │   │   │   ├── Icon-App-1024x1024@1x.png
│   │   │   │   │   │   ├── Icon-App-20x20@1x.png
│   │   │   │   │   │   ├── Icon-App-20x20@2x.png
│   │   │   │   │   │   ├── Icon-App-20x20@3x.png
│   │   │   │   │   │   ├── Icon-App-29x29@1x.png
│   │   │   │   │   │   ├── Icon-App-29x29@2x.png
│   │   │   │   │   │   ├── Icon-App-29x29@3x.png
│   │   │   │   │   │   ├── Icon-App-40x40@1x.png
│   │   │   │   │   │   ├── Icon-App-40x40@2x.png
│   │   │   │   │   │   ├── Icon-App-40x40@3x.png
│   │   │   │   │   │   ├── Icon-App-60x60@2x.png
│   │   │   │   │   │   ├── Icon-App-60x60@3x.png
│   │   │   │   │   │   ├── Icon-App-76x76@1x.png
│   │   │   │   │   │   ├── Icon-App-76x76@2x.png
│   │   │   │   │   │   └── Icon-App-83.5x83.5@2x.png
│   │   │   │   │   └── LaunchImage.imageset
│   │   │   │   │       ├── Contents.json
│   │   │   │   │       ├── LaunchImage@2x.png
│   │   │   │   │       ├── LaunchImage@3x.png
│   │   │   │   │       ├── LaunchImage.png
│   │   │   │   │       └── README.md
│   │   │   │   ├── Base.lproj
│   │   │   │   │   ├── LaunchScreen.storyboard
│   │   │   │   │   └── Main.storyboard
│   │   │   │   ├── GeneratedPluginRegistrant.h
│   │   │   │   ├── GeneratedPluginRegistrant.m
│   │   │   │   ├── Info.plist
│   │   │   │   └── Runner-Bridging-Header.h
│   │   │   ├── RunnerTests
│   │   │   │   └── RunnerTests.swift
│   │   │   ├── Runner.xcodeproj
│   │   │   │   ├── project.pbxproj
│   │   │   │   ├── project.xcworkspace
│   │   │   │   │   ├── contents.xcworkspacedata
│   │   │   │   │   └── xcshareddata
│   │   │   │   │       ├── IDEWorkspaceChecks.plist
│   │   │   │   │       └── WorkspaceSettings.xcsettings
│   │   │   │   └── xcshareddata
│   │   │   │       └── xcschemes
│   │   │   │           └── Runner.xcscheme
│   │   │   └── Runner.xcworkspace
│   │   │       ├── contents.xcworkspacedata
│   │   │       └── xcshareddata
│   │   │           ├── IDEWorkspaceChecks.plist
│   │   │           └── WorkspaceSettings.xcsettings
│   │   ├── lib
│   │   │   ├── main.dart
│   │   │   └── src
│   │   │       └── features
│   │   │           ├── auth
│   │   │           │   ├── login_screen.dart
│   │   │           │   ├── otp_screen.dart
│   │   │           │   └── register_screen.dart
│   │   │           ├── booking
│   │   │           │   └── booking_screen.dart
│   │   │           ├── courier
│   │   │           │   ├── courier_history_screen.dart
│   │   │           │   ├── courier_home_screen.dart
│   │   │           │   ├── courier_quote_screen.dart
│   │   │           │   ├── courier_send_screen.dart
│   │   │           │   └── courier_tracking_screen.dart
│   │   │           ├── fix
│   │   │           │   ├── active_fix_screen.dart
│   │   │           │   ├── fix_details_screen.dart
│   │   │           │   ├── fix_history_screen.dart
│   │   │           │   ├── fix_home_screen.dart
│   │   │           │   └── fix_provider_selection_screen.dart
│   │   │           ├── food
│   │   │           │   └── food_list_screen.dart
│   │   │           ├── freight
│   │   │           │   ├── freight_active_screen.dart
│   │   │           │   ├── freight_details_screen.dart
│   │   │           │   ├── freight_history_screen.dart
│   │   │           │   ├── freight_home_screen.dart
│   │   │           │   ├── freight_quote_screen.dart
│   │   │           │   └── freight_request_screen.dart
│   │   │           ├── home
│   │   │           │   └── home_screen.dart
│   │   │           ├── money
│   │   │           │   ├── money_history_screen.dart
│   │   │           │   ├── money_history_screen_placeholder.dart
│   │   │           │   ├── money_home_screen.dart
│   │   │           │   ├── money_request_screen.dart
│   │   │           │   ├── money_request_screen_placeholder.dart
│   │   │           │   ├── money_tracking_screen.dart
│   │   │           │   └── money_tracking_screen_placeholder.dart
│   │   │           └── rescue
│   │   │               ├── active_rescue_screen.dart
│   │   │               ├── rescue_details_screen.dart
│   │   │               ├── rescue_history_screen.dart
│   │   │               ├── rescue_home_screen.dart
│   │   │               └── service_type_selection_screen.dart
│   │   ├── linux
│   │   │   ├── CMakeLists.txt
│   │   │   ├── flutter
│   │   │   │   ├── CMakeLists.txt
│   │   │   │   ├── ephemeral
│   │   │   │   │   └── generated_config.cmake
│   │   │   │   ├── generated_plugin_registrant.cc
│   │   │   │   ├── generated_plugin_registrant.h
│   │   │   │   └── generated_plugins.cmake
│   │   │   └── runner
│   │   │       ├── CMakeLists.txt
│   │   │       ├── main.cc
│   │   │       ├── my_application.cc
│   │   │       └── my_application.h
│   │   ├── macos
│   │   │   ├── Flutter
│   │   │   │   ├── ephemeral
│   │   │   │   │   ├── flutter_export_environment.sh
│   │   │   │   │   └── Flutter-Generated.xcconfig
│   │   │   │   ├── Flutter-Debug.xcconfig
│   │   │   │   ├── Flutter-Release.xcconfig
│   │   │   │   └── GeneratedPluginRegistrant.swift
│   │   │   ├── Runner
│   │   │   │   ├── AppDelegate.swift
│   │   │   │   ├── Assets.xcassets
│   │   │   │   │   └── AppIcon.appiconset
│   │   │   │   │       ├── app_icon_1024.png
│   │   │   │   │       ├── app_icon_128.png
│   │   │   │   │       ├── app_icon_16.png
│   │   │   │   │       ├── app_icon_256.png
│   │   │   │   │       ├── app_icon_32.png
│   │   │   │   │       ├── app_icon_512.png
│   │   │   │   │       ├── app_icon_64.png
│   │   │   │   │       └── Contents.json
│   │   │   │   ├── Base.lproj
│   │   │   │   │   └── MainMenu.xib
│   │   │   │   ├── Configs
│   │   │   │   │   ├── AppInfo.xcconfig
│   │   │   │   │   ├── Debug.xcconfig
│   │   │   │   │   ├── Release.xcconfig
│   │   │   │   │   └── Warnings.xcconfig
│   │   │   │   ├── DebugProfile.entitlements
│   │   │   │   ├── Info.plist
│   │   │   │   ├── MainFlutterWindow.swift
│   │   │   │   └── Release.entitlements
│   │   │   ├── RunnerTests
│   │   │   │   └── RunnerTests.swift
│   │   │   ├── Runner.xcodeproj
│   │   │   │   ├── project.pbxproj
│   │   │   │   ├── project.xcworkspace
│   │   │   │   │   └── xcshareddata
│   │   │   │   │       └── IDEWorkspaceChecks.plist
│   │   │   │   └── xcshareddata
│   │   │   │       └── xcschemes
│   │   │   │           └── Runner.xcscheme
│   │   │   └── Runner.xcworkspace
│   │   │       ├── contents.xcworkspacedata
│   │   │       └── xcshareddata
│   │   │           └── IDEWorkspaceChecks.plist
│   │   ├── pubspec.lock
│   │   ├── pubspec.yaml
│   │   ├── README.md
│   │   ├── rider_app.iml
│   │   ├── test
│   │   │   └── widget_test.dart
│   │   ├── web
│   │   │   ├── favicon.png
│   │   │   ├── icons
│   │   │   │   ├── Icon-192.png
│   │   │   │   ├── Icon-512.png
│   │   │   │   ├── Icon-maskable-192.png
│   │   │   │   └── Icon-maskable-512.png
│   │   │   ├── index.html
│   │   │   └── manifest.json
│   │   └── windows
│   │       ├── CMakeLists.txt
│   │       ├── flutter
│   │       │   ├── CMakeLists.txt
│   │       │   ├── ephemeral
│   │       │   ├── generated_plugin_registrant.cc
│   │       │   ├── generated_plugin_registrant.h
│   │       │   └── generated_plugins.cmake
│   │       └── runner
│   │           ├── CMakeLists.txt
│   │           ├── flutter_window.cpp
│   │           ├── flutter_window.h
│   │           ├── main.cpp
│   │           ├── resource.h
│   │           ├── resources
│   │           │   └── app_icon.ico
│   │           ├── runner.exe.manifest
│   │           ├── Runner.rc
│   │           ├── utils.cpp
│   │           ├── utils.h
│   │           ├── win32_window.cpp
│   │           └── win32_window.h
│   └── shared_core
│       ├── analysis_options.yaml
│       ├── CHANGELOG.md
│       ├── l10n.yaml
│       ├── lib
│       │   ├── l10n
│       │   │   ├── app_ar.arb
│       │   │   ├── app_en.arb
│       │   │   └── app_fr.arb
│       │   ├── shared_core.dart
│       │   └── src
│       │       ├── providers
│       │       │   ├── auth_provider.dart
│       │       │   ├── booking_provider.dart
│       │       │   ├── chat_provider.dart
│       │       │   ├── notification_provider.dart
│       │       │   ├── tracking_provider.dart
│       │       │   └── voice_provider.dart
│       │       ├── services
│       │       │   ├── api_service.dart
│       │       │   ├── local_storage_service.dart
│       │       │   └── voice_command_service.dart
│       │       ├── theme
│       │       │   └── trippo_theme.dart
│       │       └── widgets
│       │           ├── neumorphic_button.dart
│       │           ├── neumorphic_card.dart
│       │           ├── neumorphic_text_field.dart
│       │           └── voice_command_button.dart
│       ├── LICENSE
│       ├── pubspec.lock
│       ├── pubspec.yaml
│       ├── README.md
│       └── shared_core.iml
├── backend
│   ├── ad-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   └── ad.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── routes
│   │   │   │   └── ad.routes.ts
│   │   │   └── services
│   │   │       └── ad.service.ts
│   │   └── tsconfig.json
│   ├── ai-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   └── ai.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── routes
│   │   │   │   └── ai.routes.ts
│   │   │   ├── services
│   │   │   │   ├── ai.service.ts
│   │   │   │   ├── deepface.service.ts
│   │   │   │   ├── ocr.service.ts
│   │   │   │   └── translation.service.ts
│   │   │   └── utils
│   │   │       └── logger.ts
│   │   └── tsconfig.json
│   ├── api-gateway
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   └── index.ts
│   │   └── tsconfig.json
│   ├── auth-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   ├── admin.controller.ts
│   │   │   │   ├── auth.controller.ts
│   │   │   │   └── user_profile.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── middleware
│   │   │   │   └── index.ts
│   │   │   ├── routes
│   │   │   │   ├── admin.routes.ts
│   │   │   │   ├── auth.routes.ts
│   │   │   │   └── user.routes.ts
│   │   │   ├── services
│   │   │   │   ├── admin.service.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── database.service.ts
│   │   │   │   ├── redis.service.ts
│   │   │   │   ├── sms.service.ts
│   │   │   │   └── user_profile.service.ts
│   │   │   └── utils
│   │   │       └── logger.ts
│   │   └── tsconfig.json
│   ├── booking-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── scripts
│   │   │   ├── inspect-schema.ts
│   │   │   ├── test-all-verticals.ts
│   │   │   └── test-food-order.ts
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   ├── admin.controller.ts
│   │   │   │   ├── booking.controller.ts
│   │   │   │   ├── courier.controller.ts
│   │   │   │   ├── fix.controller.ts
│   │   │   │   ├── food-order.controller.ts
│   │   │   │   ├── freight.controller.ts
│   │   │   │   ├── mechanic.controller.ts
│   │   │   │   ├── money-delivery.controller.ts
│   │   │   │   ├── negotiation.controller.ts
│   │   │   │   ├── promo.controller.ts
│   │   │   │   ├── rating.controller.ts
│   │   │   │   ├── rescue.controller.ts
│   │   │   │   ├── restaurant.controller.ts
│   │   │   │   └── verification.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── middleware
│   │   │   │   └── index.ts
│   │   │   ├── routes
│   │   │   │   ├── admin.routes.ts
│   │   │   │   ├── booking.routes.ts
│   │   │   │   ├── courier.routes.ts
│   │   │   │   ├── fix.routes.ts
│   │   │   │   ├── food-order.routes.ts
│   │   │   │   ├── freight.routes.ts
│   │   │   │   ├── mechanic.routes.ts
│   │   │   │   ├── money-delivery.routes.ts
│   │   │   │   ├── negotiation.routes.ts
│   │   │   │   ├── promo.routes.ts
│   │   │   │   ├── rating.routes.ts
│   │   │   │   ├── rescue.routes.ts
│   │   │   │   ├── restaurant.routes.ts
│   │   │   │   └── verification.routes.ts
│   │   │   ├── services
│   │   │   │   ├── admin.service.ts
│   │   │   │   ├── booking.service.ts
│   │   │   │   ├── courier.service.ts
│   │   │   │   ├── database.service.ts
│   │   │   │   ├── digital-signature.service.ts
│   │   │   │   ├── fix.service.ts
│   │   │   │   ├── food-order.service.ts
│   │   │   │   ├── freight.service.ts
│   │   │   │   ├── group-order.service.ts
│   │   │   │   ├── mechanic.service.ts
│   │   │   │   ├── message-broker.service.ts
│   │   │   │   ├── money-delivery.service.ts
│   │   │   │   ├── money_verification.service.ts
│   │   │   │   ├── negotiation.service.ts
│   │   │   │   ├── promo.service.ts
│   │   │   │   ├── rating.service.ts
│   │   │   │   ├── redis.service.ts
│   │   │   │   ├── rescue.service.ts
│   │   │   │   ├── restaurant.service.ts
│   │   │   │   └── routing.service.ts
│   │   │   └── utils
│   │   │       ├── logger.ts
│   │   │       ├── metrics.ts
│   │   │       └── rate-limiter.ts
│   │   └── tsconfig.json
│   ├── chat-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── src
│   │       ├── controllers
│   │       │   └── chat.controller.ts
│   │       ├── index.ts
│   │       ├── routes
│   │       │   └── chat.routes.ts
│   │       ├── services
│   │       │   ├── chat.service.ts
│   │       │   └── message-broker.service.ts
│   │       └── sockets
│   │           └── chat.socket.ts
│   ├── fraud-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   ├── admin.controller.ts
│   │   │   │   └── fraud.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── routes
│   │   │   │   ├── admin.routes.ts
│   │   │   │   └── fraud.routes.ts
│   │   │   ├── services
│   │   │   │   ├── admin.service.ts
│   │   │   │   ├── anomaly.service.ts
│   │   │   │   ├── behavioral.service.ts
│   │   │   │   ├── enhanced-fraud.service.ts
│   │   │   │   └── fraud_detection.service.ts
│   │   │   └── workers
│   │   │       └── fraud.worker.ts
│   │   └── tsconfig.json
│   ├── loyalty-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   ├── affiliate.controller.ts
│   │   │   │   └── loyalty.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── middleware
│   │   │   │   └── index.ts
│   │   │   ├── routes
│   │   │   │   └── loyalty.routes.ts
│   │   │   ├── services
│   │   │   │   ├── affiliate.service.ts
│   │   │   │   ├── database.service.ts
│   │   │   │   └── loyalty.service.ts
│   │   │   ├── utils
│   │   │   │   └── logger.ts
│   │   │   └── workers
│   │   │       └── loyalty.worker.ts
│   │   └── tsconfig.json
│   ├── matching-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── scripts
│   │   │   ├── test-driver-location.ts
│   │   │   └── test-matching-flow.ts
│   │   ├── src
│   │   │   ├── index.ts
│   │   │   └── utils
│   │   │       └── logger.ts
│   │   └── tsconfig.json
│   ├── notification-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── index.ts
│   │   │   ├── services
│   │   │   │   ├── email.service.ts
│   │   │   │   ├── push.service.ts
│   │   │   │   └── sms.service.ts
│   │   │   └── workers
│   │   │       └── notification.worker.ts
│   │   └── tsconfig.json
│   ├── payment-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── scripts
│   │   │   └── test-payment-flow.ts
│   │   ├── src
│   │   │   ├── controllers
│   │   │   │   ├── admin.controller.ts
│   │   │   │   ├── payment.controller.ts
│   │   │   │   ├── stripe.controller.ts
│   │   │   │   └── subscription.controller.ts
│   │   │   ├── index.ts
│   │   │   ├── middleware
│   │   │   │   └── index.ts
│   │   │   ├── routes
│   │   │   │   ├── admin.routes.ts
│   │   │   │   ├── payment.routes.ts
│   │   │   │   ├── refund.routes.ts
│   │   │   │   ├── stripe.routes.ts
│   │   │   │   └── subscription.routes.ts
│   │   │   └── services
│   │   │       ├── admin.service.ts
│   │   │       ├── payment.service.ts
│   │   │       ├── refund.service.ts
│   │   │       └── subscription.service.ts
│   │   └── tsconfig.json
│   ├── PRODUCTION_AUDIT_REPORT.md
│   ├── PRODUCTION_FIXES_SUMMARY.md
│   ├── shared
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── index.ts
│   │   │   ├── middleware
│   │   │   │   ├── index.js
│   │   │   │   ├── index.ts
│   │   │   │   ├── rate-limit.middleware.js
│   │   │   │   └── rate-limit.middleware.ts
│   │   │   ├── services
│   │   │   │   ├── database.ts
│   │   │   │   ├── message-broker.ts
│   │   │   │   ├── redis.js
│   │   │   │   ├── redis.ts
│   │   │   │   └── routing.ts
│   │   │   ├── types
│   │   │   │   ├── index.ts
│   │   │   │   └── schemas.ts
│   │   │   └── utils
│   │   │       ├── circuit-breaker.ts
│   │   │       ├── crypto.js
│   │   │       ├── crypto.ts
│   │   │       ├── encryption.ts
│   │   │       ├── geo.ts
│   │   │       ├── logger.js
│   │   │       ├── logger.ts
│   │   │       └── test-helpers.ts
│   │   └── tsconfig.json
│   ├── tracking-service
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── src
│   │   │   ├── index.ts
│   │   │   └── utils
│   │   │       └── logger.ts
│   │   └── tsconfig.json
│   └── user-service
│       ├── Dockerfile
│       ├── package.json
│       ├── package-lock.json
│       └── src
│           ├── controllers
│           │   ├── business.controller.ts
│           │   └── subscription.controller.ts
│           ├── index.ts
│           ├── routes
│           │   ├── business.routes.ts
│           │   └── subscription.routes.ts
│           └── services
│               ├── advertisement.service.ts
│               ├── loyalty.service.ts
│               └── subscription.service.ts
├── CODEBASE_MAP.md
├── CODEBASE_REPORT.md
├── COMPREHENSIVE_TESTING_GAP_ANALYSIS.md
├── CRITICAL_BLOCKERS_IMPLEMENTATION_STATUS.md
├── docker-compose.yml
├── gap_analysis.md
├── IMPLEMENTATION_GUIDE.md
├── implementation_plan.md
├── IMPLEMENTATION_SUMMARY.md
├── infrastructure
│   ├── docker
│   │   └── Dockerfile.template
│   ├── monitoring
│   │   └── prometheus.yml
│   ├── postgres
│   │   ├── init.sql
│   │   ├── migrations
│   │   │   ├── 001_add_stripe_customer_id.sql
│   │   │   ├── 002_add_refunds.sql
│   │   │   ├── 002_add_unique_constraints.sql
│   │   │   └── 003_add_subscriptions.sql
│   │   ├── schema_additions.sql
│   │   ├── seed.sql
│   │   └── subscription_schema.sql
│   └── scripts
│       └── backup.sh
├── README.md
├── REFACTOR_PLAN.md
├── scripts
│   └── backup.sh
├── task_plan.md
├── Tripo.OS03.md
└── walkthrough.md

285 directories, 620 files
