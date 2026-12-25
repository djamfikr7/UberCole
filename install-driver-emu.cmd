@echo off
adb -s emulator-5554 push apps\driver-mobile\android\app\build\outputs\apk\release\app-release.apk /data/local/tmp/driver.apk
adb -s emulator-5554 shell pm install -r /data/local/tmp/driver.apk
adb -s emulator-5554 shell rm /data/local/tmp/driver.apk
adb -s emulator-5554 shell am start -n com.ubercole.driver/.MainActivity
