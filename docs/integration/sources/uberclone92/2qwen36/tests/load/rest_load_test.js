import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';
import { config, stages } from './config.js';

const failureRate = new Rate('http_req_failed_custom');
const tripCreationDuration = new Trend('trip_creation_duration', true);
const driverQueryDuration = new Trend('driver_query_duration', true);
const loginDuration = new Trend('login_duration', true);

export const options = {
    stages: stages.rampUp,
    thresholds: {
        http_req_duration: ['p(95)<300'],
        http_req_failed_custom: ['rate<0.01'],
        trip_creation_duration: ['p(95)<500'],
        driver_query_duration: ['p(95)<300'],
        login_duration: ['p(95)<200'],
        iterations: ['rate>10'],
    },
};

export function setup() {
    const registerUrl = `${config.baseUrl}/auth/register`;
    const results = [];

    for (let i = 0; i < 60; i++) {
        const phone = `+2782${String(i).padStart(8, '0')}`;
        const role = i < 20 ? 'driver' : 'rider';

        const payload = JSON.stringify({
            phone: phone,
            password: 'LoadTest123!',
            full_name: `Load Test ${role} ${i}`,
            role: role,
        });

        const params = {
            headers: { 'Content-Type': 'application/json' },
            tags: { name: 'setup_register' },
        };

        const res = http.post(registerUrl, payload, params);
        if (res.status === 201 || res.status === 409) {
            results.push({ phone, role });
        }
    }

    return { users: results };
}

export default function (data) {
    const userIndex = __VU % data.users.length;
    const user = data.users[userIndex];
    const authHeaders = { 'Content-Type': 'application/json' };

    group('Login', function () {
        const start = Date.now();
        const loginRes = http.post(
            `${config.baseUrl}/auth/login`,
            JSON.stringify({ phone: user.phone, password: 'LoadTest123!' }),
            { headers: authHeaders, tags: { name: 'login' } }
        );
        loginDuration.add(Date.now() - start);

        const loginOk = check(loginRes, {
            'login status 200': (r) => r.status === 200,
            'login has access_token': (r) => {
                try {
                    const body = JSON.parse(r.body);
                    return body.access_token !== undefined;
                } catch { return false; }
            },
            'login has refresh_token': (r) => {
                try {
                    const body = JSON.parse(r.body);
                    return body.refresh_token !== undefined;
                } catch { return false; }
            },
        });

        if (!loginOk) {
            failureRate.add(true);
            return;
        }

        failureRate.add(false);
        const token = JSON.parse(loginRes.body).access_token;
        const authedHeaders = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        };

        if (user.role === 'driver') {
            group('Driver - Toggle Online', function () {
                const toggleRes = http.post(
                    `${config.baseUrl}/drivers/status`,
                    JSON.stringify({
                        is_online: true,
                        lat: -26.2041 + (Math.random() - 0.5) * 0.1,
                        lng: 28.0473 + (Math.random() - 0.5) * 0.1,
                    }),
                    { headers: authedHeaders, tags: { name: 'driver_toggle' } }
                );

                check(toggleRes, {
                    'toggle status 200': (r) => r.status === 200,
                    'toggle returns online': (r) => {
                        try {
                            return JSON.parse(r.body).is_online === true;
                        } catch { return false; }
                    },
                });
                failureRate.add(toggleRes.status > 299);
            });

            group('Driver - Get Earnings', function () {
                const earnRes = http.get(
                    `${config.baseUrl}/drivers/me/earnings`,
                    { headers: authedHeaders, tags: { name: 'driver_earnings' } }
                );

                check(earnRes, {
                    'earnings status 200': (r) => r.status === 200,
                });
                failureRate.add(earnRes.status > 299);
            });
        }

        if (user.role === 'rider') {
            group('Rider - Query Available Drivers', function () {
                const start = Date.now();
                const driversRes = http.get(
                    `${config.baseUrl}/drivers/available?lat=-26.2041&lng=28.0473&radius=5`,
                    { headers: authedHeaders, tags: { name: 'driver_query' } }
                );
                driverQueryDuration.add(Date.now() - start);

                check(driversRes, {
                    'drivers status 200': (r) => r.status === 200,
                    'drivers returns array': (r) => {
                        try {
                            return Array.isArray(JSON.parse(r.body));
                        } catch { return false; }
                    },
                });
                failureRate.add(driversRes.status > 299);
            });

            group('Rider - Create Trip', function () {
                const pickupLat = -26.2041 + (Math.random() - 0.5) * 0.05;
                const pickupLng = 28.0473 + (Math.random() - 0.5) * 0.05;
                const dropoffLat = pickupLat + (Math.random() - 0.5) * 0.03;
                const dropoffLng = pickupLng + (Math.random() - 0.5) * 0.03;

                const start = Date.now();
                const tripRes = http.post(
                    `${config.baseUrl}/trips`,
                    JSON.stringify({
                        pickup_lat: pickupLat,
                        pickup_lng: pickupLng,
                        pickup_address: `Load Test Pickup ${__ITER}`,
                        dropoff_lat: dropoffLat,
                        dropoff_lng: dropoffLng,
                        dropoff_address: `Load Test Dropoff ${__ITER}`,
                        vehicle_type: 'standard',
                    }),
                    { headers: authedHeaders, tags: { name: 'trip_create' } }
                );
                tripCreationDuration.add(Date.now() - start);

                check(tripRes, {
                    'trip create status 201': (r) => r.status === 201,
                    'trip has REQUESTED status': (r) => {
                        try {
                            return JSON.parse(r.body).status === 'REQUESTED';
                        } catch { return false; }
                    },
                    'trip has id': (r) => {
                        try {
                            return JSON.parse(r.body).id !== undefined;
                        } catch { return false; }
                    },
                });
                failureRate.add(tripRes.status > 299);
            });

            group('Rider - Get Trip History', function () {
                const historyRes = http.get(
                    `${config.baseUrl}/trips/history?page=1&limit=10`,
                    { headers: authedHeaders, tags: { name: 'trip_history' } }
                );

                check(historyRes, {
                    'history status 200': (r) => r.status === 200,
                    'history has data array': (r) => {
                        try {
                            return Array.isArray(JSON.parse(r.body).data);
                        } catch { return false; }
                    },
                });
                failureRate.add(historyRes.status > 299);
            });
        }
    });

    sleep(1);
}

export function teardown(data) {
    // Cleanup handled by database reset in CI
}
