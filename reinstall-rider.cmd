@echo off
adb -s AMRF025926051905 push apps\rider-mobile\android\app\build\outputs\apk\release\app-release.apk /data/local/tmp/rider.apk
adb -s AMRF025926051905 shell pm install -r /data/local/tmp/rider.apk
adb -s AMRF025926051905 shell rm /data/local/tmp/rider.apk
adb -s AMRF025926051905 shell am start -n com.ubercole.rider/.MainActivity
echo RIDER_DONE
