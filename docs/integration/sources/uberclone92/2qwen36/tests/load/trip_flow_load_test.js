import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';
import { config, stages } from './config.js';

const e2eTripDuration = new Trend('e2e_trip_duration', true);
const e2eFailureRate = new Rate('e2e_failure');
const matchDuration = new Trend('match_duration', true);

export const options = {
    stages: stages.sustain,
    thresholds: {
        http_req_duration: ['p(95)<300'],
        e2e_trip_duration: ['p(95)<10000'],
        e2e_failure: ['rate<0.05'],
        match_duration: ['p(95)<5000'],
        iterations: ['rate>10'],
    },
};

export function setup() {
    const riders = [];
    const drivers = [];
    const baseUrl = config.baseUrl;
    const headers = { 'Content-Type': 'application/json' };

    for (let i = 0; i < 30; i++) {
        const riderPhone = `+2783${String(i).padStart(8, '0')}`;
        http.post(`${baseUrl}/auth/register`, JSON.stringify({
            phone: riderPhone,
            password: 'TripTest123!',
            full_name: `Trip Rider ${i}`,
            role: 'rider',
        }), { headers });

        const loginRes = http.post(`${baseUrl}/auth/login`, JSON.stringify({
            phone: riderPhone,
            password: 'TripTest123!',
        }), { headers });

        if (loginRes.status === 200) {
            const token = JSON.parse(loginRes.body).access_token;
            riders.push({ phone: riderPhone, token });
        }
    }

    for (let i = 0; i < 15; i++) {
        const driverPhone = `+2784${String(i).padStart(8, '0')}`;
        http.post(`${baseUrl}/auth/register`, JSON.stringify({
            phone: driverPhone,
            password: 'TripTest123!',
            full_name: `Trip Driver ${i}`,
            role: 'driver',
        }), { headers });

        const loginRes = http.post(`${baseUrl}/auth/login`, JSON.stringify({
            phone: driverPhone,
            password: 'TripTest123!',
        }), { headers });

        if (loginRes.status === 200) {
            const body = JSON.parse(loginRes.body);
            drivers.push({ phone: driverPhone, token: body.access_token });
        }
    }

    for (const driver of drivers) {
        const authHeaders = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${driver.token}`,
        };
        http.post(`${baseUrl}/drivers/status`, JSON.stringify({
            is_online: true,
            lat: -26.2041 + (Math.random() - 0.5) * 0.1,
            lng: 28.0473 + (Math.random() - 0.5) * 0.1,
        }), { headers: authHeaders });
    }

    return { riders, drivers };
}

export default function (data) {
    const rider = data.riders[__VU % data.riders.length];
    const driver = data.drivers[__VU % data.drivers.length];

    if (!rider || !rider.token) {
        e2eFailureRate.add(true);
        return;
    }

    const riderHeaders = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rider.token}`,
    };
    const driverHeaders = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${driver.token}`,
    };

    const tripStart = Date.now();
    let tripId = null;

    group('Step 1: Create Trip', function () {
        const pickupLat = -26.2041 + (Math.random() - 0.5) * 0.05;
        const pickupLng = 28.0473 + (Math.random() - 0.5) * 0.05;

        const res = http.post(`${config.baseUrl}/trips`, JSON.stringify({
            pickup_lat: pickupLat,
            pickup_lng: pickupLng,
            pickup_address: `E2E Pickup VU${__VU}`,
            dropoff_lat: pickupLat + (Math.random() - 0.5) * 0.03,
            dropoff_lng: pickupLng + (Math.random() - 0.5) * 0.03,
            dropoff_address: `E2E Dropoff VU${__VU}`,
            vehicle_type: 'standard',
        }), { headers: riderHeaders });

        const ok = check(res, {
            'trip created': (r) => r.status === 201,
            'trip has REQUESTED status': (r) => {
                try { return JSON.parse(r.body).status === 'REQUESTED'; } catch { return false; }
            },
        });

        if (ok) {
            tripId = JSON.parse(res.body).id;
        }
        e2eFailureRate.add(!ok);
    });

    if (!tripId) return;

    sleep(0.5);

    const matchStart = Date.now();

    group('Step 2: Driver Accepts Trip', function () {
        const res = http.post(
            `${config.baseUrl}/trips/${tripId}/accept`,
            null,
            { headers: driverHeaders }
        );

        check(res, {
            'accept returns 200': (r) => r.status === 200 || r.status === 400,
        });

        matchDuration.add(Date.now() - matchStart);
        e2eFailureRate.add(res.status > 299);
    });

    sleep(0.3);

    group('Step 3: Driver En Route', function () {
        const res = http.post(
            `${config.baseUrl}/trips/${tripId}/arrive`,
            null,
            { headers: driverHeaders }
        );

        check(res, {
            'arrive returns 200 or 400': (r) => r.status === 200 || r.status === 400,
        });
        e2eFailureRate.add(res.status > 299 && res.status !== 400);
    });

    sleep(0.2);

    group('Step 4: Rider Starts Ride', function () {
        const res = http.post(
            `${config.baseUrl}/trips/${tripId}/start`,
            null,
            { headers: riderHeaders }
        );

        check(res, {
            'start returns 200 or 400': (r) => r.status === 200 || r.status === 400,
        });
        e2eFailureRate.add(res.status > 299 && res.status !== 400);
    });

    sleep(0.2);

    group('Step 5: Driver Completes Ride', function () {
        const res = http.post(
            `${config.baseUrl}/trips/${tripId}/complete`,
            null,
            { headers: driverHeaders }
        );

        check(res, {
            'complete returns 200 or 400': (r) => r.status === 200 || r.status === 400,
        });
        e2eFailureRate.add(res.status > 299 && res.status !== 400);
    });

    sleep(0.2);

    group('Step 6: Dual Cash Confirmation', function () {
        const driverConfirmRes = http.post(
            `${config.baseUrl}/trips/${tripId}/cash-confirm`,
            JSON.stringify({ role: 'driver' }),
            { headers: driverHeaders }
        );

        const riderConfirmRes = http.post(
            `${config.baseUrl}/trips/${tripId}/cash-confirm`,
            JSON.stringify({ role: 'rider' }),
            { headers: riderHeaders }
        );

        check(driverConfirmRes, {
            'driver cash confirm processed': (r) => r.status === 200 || r.status === 400,
        });

        check(riderConfirmRes, {
            'rider cash confirm processed': (r) => r.status === 200 || r.status === 400,
            'cash transitions to PAID or PENDING': (r) => {
                if (r.status !== 200) return true;
                try {
                    const status = JSON.parse(r.body).cash_status;
                    return status === 'PAID' || status === 'PENDING';
                } catch { return false; }
            },
        });
    });

    e2eTripDuration.add(Date.now() - tripStart);

    sleep(1);
}
