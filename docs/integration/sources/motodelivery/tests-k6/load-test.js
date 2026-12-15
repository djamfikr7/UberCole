import http from 'k6/http';
import { check, sleep, group } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // Ramp up
    { duration: '1m', target: 50 },   // Steady load
    { duration: '30s', target: 0 },   // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests <500ms
    http_req_failed: ['rate<0.01'],    // <1% failure rate
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:3000';

export default function () {
  let token;
  const phone = `+213555${Math.floor(100000 + Math.random() * 900000)}`;

  group('Auth Flow', () => {
    // Register
    const regRes = http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify({
      phone, password: 'password123', full_name: `Tester ${phone}`, role: 'customer',
    }), { headers: { 'Content-Type': 'application/json' } });

    check(regRes, {
      'register 201': (r) => r.status === 201,
      'has accessToken': (r) => r.json('accessToken') !== undefined,
    });

    token = regRes.json('accessToken');

    if (token) {
      // Login
      const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
        phone, password: 'password123',
      }), { headers: { 'Content-Type': 'application/json' } });

      check(loginRes, { 'login 200': (r) => r.status === 200 });

      // Get me
      const meRes = http.get(`${BASE_URL}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      check(meRes, { 'me 200': (r) => r.status === 200 });
    }
  });

  if (!token) { sleep(1); return; }

  group('Orders Flow', () => {
    // Create order
    const orderRes = http.post(`${BASE_URL}/api/v1/orders`, JSON.stringify({
      merchant_id: 'mer-1',
      items: [{ product_id: 'p1', product_name: 'Test Item', quantity: 1, unit_price: 500 }],
      delivery_address: '123 Test St',
      delivery_lat: 36.7538,
      delivery_lng: 3.0588,
      payment_method: 'cod',
    }), {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });

    check(orderRes, { 'order created': (r) => r.status === 201 || r.status === 200 });

    // List orders
    const listRes = http.get(`${BASE_URL}/api/v1/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    check(listRes, { 'list orders 200': (r) => r.status === 200 });
  });

  group('Read APIs', () => {
    const endpoints = [
      `${BASE_URL}/api/v1/maps/route?from=36.7538,3.0588&to=36.7700,3.0800`,
      `${BASE_URL}/api/v1/subscriptions/plans`,
      `${BASE_URL}/api/v1/incentives/challenges`,
      `${BASE_URL}/api/v1/fraud/my-score`,
      `${BASE_URL}/api/v1/payments/wallet`,
      `${BASE_URL}/api/v1/health`,
    ];

    for (const url of endpoints) {
      const res = http.get(url, {
        headers: url.includes('health') ? {} : { Authorization: `Bearer ${token}` },
      });
      check(res, { [`${url.split('/').pop()} 200`]: (r) => r.status === 200 });
    }
  });

  sleep(1);
}
