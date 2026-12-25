@echo off
adb -s AMRF025926051905 push apps\driver-mobile\android\app\build\outputs\apk\release\app-release.apk /data/local/tmp/driver.apk
adb -s AMRF025926051905 shell pm install -r /data/local/tmp/driver.apk
adb -s AMRF025926051905 shell rm /data/local/tmp/driver.apk
adb -s AMRF025926051905 push apps\rider-mobile\android\app\build\outputs\apk\release\app-release.apk /data/local/tmp/rider.apk
adb -s AMRF025926051905 shell pm install -r /data/local/tmp/rider.apk
adb -s AMRF025926051905 shell rm /data/local/tmp/rider.apk
adb -s emulator-5554 push apps\driver-mobile\android\app\build\outputs\apk\release\app-release.apk /data/local/tmp/driver.apk
adb -s emulator-5554 shell pm install -r /data/local/tmp/driver.apk
adb -s emulator-5554 shell rm /data/local/tmp/driver.apk
adb -s AMRF025926051905 shell am start -n com.ubercole.rider/.MainActivity
adb -s AMRF025926051905 shell am start -n com.ubercole.driver/.MainActivity
adb -s emulator-5554 shell am start -n com.ubercole.driver/.MainActivity
echo ALL_DONE
