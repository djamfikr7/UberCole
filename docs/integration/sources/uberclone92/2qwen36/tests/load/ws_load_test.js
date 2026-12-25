import ws from 'k6/ws';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { config, thresholds, stages } from './config.js';

const wsConnectDuration = new Trend('ws_connecting', true);
const wsMsgLatency = new Trend('ws_message_latency', true);
const wsErrors = new Counter('ws_errors');
const wsMessagesReceived = new Counter('ws_messages_received');
const wsPingsSent = new Counter('ws_pings_sent');

export const options = {
    stages: stages.wsLoad,
    thresholds: {
        ws_connecting: ['p(95)<500'],
        ws_message_latency: ['p(95)<300'],
        ws_errors: ['count<100'],
        ws_messages_received: ['count>0'],
    },
};

export default function () {
    const userId = `load-user-${__VU}-${__ITER}`;
    const url = `${config.wsUrl}/ws?userId=${userId}`;
    const params = { tags: { name: 'ws_session' } };

    const connectStart = Date.now();
    let connectDuration;

    const res = ws.connect(url, params, function (socket) {
        connectDuration = Date.now() - connectStart;
        wsConnectDuration.add(connectDuration);

        socket.on('open', function () {
            socket.send(JSON.stringify({
                type: 'subscribe',
                payload: { tripId: `trip-load-${__VU}` },
            }));

            const pingInterval = socket.setInterval(function () {
                const pingTime = Date.now();
                wsPingsSent.add(1);
                socket.send(JSON.stringify({ type: 'ping', ts: pingTime }));
            }, 5000);

            const locInterval = socket.setInterval(function () {
                const coords = {
                    lat: -26.2041 + (Math.random() - 0.5) * 0.05,
                    lng: 28.0473 + (Math.random() - 0.5) * 0.05,
                    heading: Math.random() * 360,
                    speed: 20 + Math.random() * 80,
                    accuracy: 5 + Math.random() * 15,
                    ts: Date.now(),
                };
                socket.send(JSON.stringify({ type: 'loc_update', payload: coords }));
            }, 3000);
        });

        socket.on('message', function (msg) {
            const receiveTime = Date.now();
            wsMessagesReceived.add(1);

            try {
                const parsed = JSON.parse(msg);
                if (parsed.ts) {
                    const latency = receiveTime - parsed.ts;
                    wsMsgLatency.add(latency);
                }

                check(parsed, {
                    'message has type': (m) => m.type !== undefined,
                    'message is valid JSON': () => true,
                });

                if (parsed.type === 'pong') {
                    check(parsed, {
                        'pong received': (m) => m.type === 'pong',
                    });
                }
            } catch (e) {
                wsErrors.add(1);
            }
        });

        socket.on('error', function (e) {
            wsErrors.add(1);
        });

        socket.setTimeout(function () {
            socket.close();
        }, 60000);
    });

    check(res, {
        'WS connection established': (r) => r && r.status === 101,
    });

    if (connectDuration) {
        check(connectDuration, {
            'WS connect < 500ms': (d) => d < 500,
        });
    }
}

export function handleSummary(data) {
    return {
        stdout: textSummary(data, { indent: ' ' }),
        'tests/load/results/ws_load_results.json': JSON.stringify(data, null, 2),
    };
}

function textSummary(data, opts) {
    return JSON.stringify(data.metrics, null, 2);
}
