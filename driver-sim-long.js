const { io } = require('socket.io-client');
const token = process.env.DRV_TOKEN;
console.log('Driver Socket.IO sim starting...');
const socket = io('http://localhost:3002', { transports: ['websocket'], auth: { token } });
let step = 0;
// Simulate driver approaching from 500m away to pickup at (36.7538, 3.0588)
const startLat = 36.7580, startLng = 3.0620;
const endLat = 36.7538, endLng = 3.0588;
socket.on('connect', () => {
  console.log('CONNECTED - broadcasting every 3s');
  const interval = setInterval(() => {
    const t = Math.min(step / 60, 1.0); // 60 steps = ~3 minutes
    const lat = startLat + (endLat - startLat) * t;
    const lng = startLng + (endLng - startLng) * t;
    socket.emit('driver:location', { lat, lng, heading: 200 });
    if (step % 10 === 0) console.log('Broadcast', step, ':', lat.toFixed(6), lng.toFixed(6));
    step++;
  }, 3000);
});
socket.on('connect_error', (err) => { console.error('ERROR:', err.message); process.exit(1); });
process.on('SIGINT', () => { socket.disconnect(); process.exit(0); });
