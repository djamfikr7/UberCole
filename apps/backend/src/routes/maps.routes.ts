/**
 * maps.routes.ts — Geocoding and routing endpoints.
 *
 * GET  /api/v1/maps/geocode?q=...&limit=5&reverse=0&lat=&lon=
 *       q + reverse=0  → forward geocode (address → lat/lng)
 *       lat + lon + reverse=1 → reverse geocode (lat/lng → address)
 * POST /api/v1/maps/route   → { fromLat, fromLon, toLat, toLon, via? } → { distanceMeters, durationSeconds, geometry }
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import {
  forwardGeocode,
  reverseGeocode,
  getRoute,
  getRouteViaLatLngs,
  MapsServiceError,
} from '../services/maps.service.js';

const geocodeQuerySchema = {
  type: 'object',
  properties: {
    q: { type: 'string', description: 'Search query for forward geocoding' },
    lat: { type: 'number', description: 'Latitude for reverse geocoding' },
    lon: { type: 'number', description: 'Longitude for reverse geocoding' },
    limit: { type: 'integer', minimum: 1, maximum: 20, default: 5 },
    lang: { type: 'string', default: 'en' },
    countrycode: { type: 'string', maxLength: 10, description: 'ISO country filter (default dz — Algeria-first)' },
    reverse: { type: 'string', enum: ['0', '1', 'false', 'true'], default: '0' },
  },
};

const routeBodySchema = {
  type: 'object',
  required: ['fromLat', 'fromLon', 'toLat', 'toLon'],
  properties: {
    fromLat: { type: 'number' },
    fromLon: { type: 'number' },
    toLat: { type: 'number' },
    toLon: { type: 'number' },
    via: {
      type: 'array',
      description: 'Optional intermediate waypoints (multi-stop trips)',
      maxItems: 2,
      items: {
        type: 'object',
        required: ['lat', 'lon'],
        properties: {
          lat: { type: 'number' },
          lon: { type: 'number' },
        },
      },
    },
  },
};

export const mapsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /maps/geocode — forward or reverse geocode
  fastify.get(
    '/geocode',
    {
      schema: {
        querystring: geocodeQuerySchema,
      },
    },
    async (request, reply) => {
      const { q, lat, lon, limit, lang, countrycode, reverse } = request.query as {
        q?: string;
        lat?: number;
        lon?: number;
        limit?: number;
        lang?: string;
        countrycode?: string;
        reverse?: string;
      };

      const isReverse = reverse === '1' || reverse === 'true';

      try {
        if (isReverse) {
          if (lat === undefined || lon === undefined) {
            return reply.status(400).send({ error: 'lat and lon required for reverse geocoding' });
          }
          const result = await reverseGeocode(lat, lon);
          return reply.send({ reverse: result });
        }

        if (!q || q.trim().length < 2) {
          return reply.status(400).send({ error: 'q (search query) is required for forward geocoding' });
        }

        const result = await forwardGeocode(q, { limit, lang, countrycode });
        return reply.send({
          query: result.query,
          hits: result.hits,
          ...(result.degraded ? { degraded: true } : {}),
        });
      } catch (err) {
        if (err instanceof MapsServiceError) {
          // Never leak upstream internals to clients (ResilienceAudit #8) —
          // log the raw cause server-side and return a stable safe envelope.
          fastify.log.error({ err, requestId: request.id }, 'Geocoding upstream failure');
          return reply.status(502).send({
            error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Geocoding/routing temporarily unavailable' },
          });
        }
        throw err;
      }
    },
  );

  // POST /maps/route — OSRM route between two points (or via waypoints)
  fastify.post('/route', async (request, reply) => {
      const { fromLat, fromLon, toLat, toLon, via } = request.body as {
        fromLat: number;
        fromLon: number;
        toLat: number;
        toLon: number;
        via?: Array<{ lat: number; lon: number }>;
      };

      try {
        const waypoints = Array.isArray(via) ? via.slice(0, 2) : [];
        const route = waypoints.length > 0
          ? await getRouteViaLatLngs([
            { lat: fromLat, lng: fromLon },
            ...waypoints.map((w) => ({ lat: w.lat, lng: w.lon })),
            { lat: toLat, lng: toLon },
          ])
          : await getRoute(fromLat, fromLon, toLat, toLon);
        return reply.send({
          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
          geometry: route.geometry, // Google-encoded polyline of the drivable route
          // Pass through the degraded/approximate signal when OSRM was
          // unavailable so clients can price/estimate accordingly.
          ...(route.approximate
            ? { approximate: true, distanceKm: route.distanceKm, durationMin: route.durationMin }
            : {}),
        });
      } catch (err) {
        if (err instanceof MapsServiceError) {
          // Never leak upstream internals to clients (ResilienceAudit #8) —
          // log the raw cause server-side and return a stable safe envelope.
          fastify.log.error({ err, requestId: request.id }, 'Routing upstream failure');
          return reply.status(502).send({
            error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Geocoding/routing temporarily unavailable' },
          });
        }
        throw err;
      }
    },
  );
};