export const config = {
    baseUrl: __ENV.BASE_URL || 'http://localhost:8080',
    wsUrl: __ENV.WS_URL || 'ws://localhost:8080',
    adminEmail: __ENV.ADMIN_EMAIL || 'admin@uber.local',
    adminPassword: __ENV.ADMIN_PASSWORD || 'admin123',
    driverPhone: __ENV.DRIVER_PHONE || '+27821234000',
    driverPassword: __ENV.DRIVER_PASSWORD || 'driver123',
    riderPhone: __ENV.RIDER_PHONE || '+27821555000',
    riderPassword: __ENV.RIDER_PASSWORD || 'rider123',
};

export const thresholds = {
    httpReqDuration: { 'p(95)<300': 300 },
    wsConnecting: { 'p(95)<500': 500 },
    httpReqFailed: { 'rate<0.01': 0.01 },
    iterations: { 'rate>10': 10 },
};

export const stages = {
    rampUp: [
        { duration: '30s', target: 50 },
        { duration: '1m', target: 50 },
        { duration: '30s', target: 0 },
    ],
    sustain: [
        { duration: '2m', target: 50 },
    ],
    spike: [
        { duration: '10s', target: 0 },
        { duration: '30s', target: 200 },
        { duration: '1m', target: 200 },
        { duration: '30s', target: 0 },
    ],
    wsLoad: [
        { duration: '30s', target: 100 },
        { duration: '2m', target: 500 },
        { duration: '1m', target: 500 },
        { duration: '30s', target: 0 },
    ],
};

export function getAuthHeaders(token) {
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
    };
}

export function parseJsonBody(response) {
    try {
        return JSON.parse(response.body);
    } catch {
        return null;
    }
}

export function generateUniquePhone(prefix) {
    return `${prefix}${Math.floor(Math.random() * 100000000).toString().padStart(8, '0')}`;
}

export function randomCoordinates() {
    const centerLat = -26.2041;
    const centerLng = 28.0473;
    const spread = 0.05;
    return {
        lat: centerLat + (Math.random() - 0.5) * spread * 2,
        lng: centerLng + (Math.random() - 0.5) * spread * 2,
    };
}
