/**
 * driver-sim-live.js — Socket.IO driver location simulator for on-device testing.
 *
 * Usage:  DRIVER_TOKEN=<token> node driver-sim-live.js <tripId>
 *    or:  source /tmp/ubercole-tokens.txt && DRIVER_TOKEN=$DRIVER_TOKEN node driver-sim-live.js <tripId>
 */
const { io } = require('socket.io-client');

const driverToken = process.env.DRIVER_TOKEN;
const tripId = process.argv[2];

if (!driverToken) { console.error('Set DRIVER_TOKEN env var'); process.exit(1); }
if (!tripId)      { console.error('Usage: node driver-sim-live.js <tripId>'); process.exit(1); }

console.log('Driver token:', driverToken.substring(0, 20) + '...');
console.log('Trip ID:', tripId);

const socket = io('http://localhost:3002', {
  auth: { token: driverToken },
  transports: ['websocket'],
});

// Start near pickup (Didouche Mourad, Algiers)
let lat = 36.7650;
let lng = 3.0580;
// Destination: Bab Ezzouar
const destLat = 36.7200;
const destLng = 3.0800;

socket.on('connect', () => {
  console.log('Connected as', socket.id, '— joining trip room', tripId);
  socket.emit('trip:join', tripId);

  let step = 0;
  setInterval(() => {
    step++;
    const progress = Math.min(step / 50, 1);
    const cLat = lat + (destLat - lat) * progress;
    const cLng = lng + (destLng - lng) * progress;
    socket.emit('driver:location', { tripId, lat: cLat, lng: cLng, heading: 45, speed: 30 });
    if (step % 5 === 0) console.log(`Step ${step}: lat=${cLat.toFixed(5)} lng=${cLng.toFixed(5)}`);
  }, 2000);
});

socket.on('connect_error', (err) => console.error('Socket error:', err.message));
process.on('SIGINT', () => { socket.disconnect(); process.exit(0); });
