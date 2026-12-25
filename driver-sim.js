const { io } = require('socket.io-client');
const token = process.env.DRV_TOKEN;
console.log('Token:', token ? token.substring(0,20)+'...' : 'MISSING');
const socket = io('http://localhost:3002', { transports: ['websocket'], auth: { token } });
let step = 0;
const startLat = 36.7548, startLng = 3.0598;
const endLat = 36.7538, endLng = 3.0588;
socket.on('connect', () => {
  console.log('Driver connected! Socket ID:', socket.id);
  const interval = setInterval(() => {
    const t = step / 20;
    const lat = startLat + (endLat - startLat) * t;
    const lng = startLng + (endLng - startLng) * t;
    socket.emit('driver:location', { lat, lng, heading: 180 });
    console.log('Broadcast ' + (step+1) + '/20: (' + lat.toFixed(6) + ', ' + lng.toFixed(6) + ')');
    step++;
    if (step > 20) { clearInterval(interval); console.log('Simulation complete'); setTimeout(()=>{socket.disconnect(); process.exit(0);}, 2000); }
  }, 3000);
});
socket.on('connect_error', (err) => { console.error('Auth error:', err.message); process.exit(1); });
