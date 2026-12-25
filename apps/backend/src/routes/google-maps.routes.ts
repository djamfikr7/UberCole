/**
 * google-maps.routes.ts — Google Maps Platform endpoints.
 *
 * GET /api/v1/google/maps/config             → public (browser-safe) config
 * GET /api/v1/google/places/autocomplete     → Places Autocomplete (server-key proxy)
 * GET /api/v1/google/places/details          → Places Details (server-key proxy)
 * GET /api/v1/google/geocode                 → forward geocode (server-key proxy)
 *
 * These are *authenticated* endpoints: the server key never leaves the backend,
 * and clients must present a valid JWT to call the Places proxy.
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import {
  googlePublicConfig,
  googlePlacesAutocomplete,
  googlePlacesDetails,
  googleForwardGeocode,
  GoogleMapsError,
} from '../services/google-maps.service.js';

const autocompleteSchema = {
  type: 'object',
  properties: {
    input: { type: 'string', minLength: 1, maxLength: 1024 },
    location: { type: 'string' }, // "lat,lng"
    radius: { type: 'integer', minimum: 1, maximum: 50000 },
    sessiontoken: { type: 'string' },
  },
  required: ['input'],
};

const detailsSchema = {
  type: 'object',
  properties: {
    place_id: { type: 'string', minLength: 1, maxLength: 1024 },
  },
  required: ['place_id'],
};

const geocodeSchema = {
  type: 'object',
  properties: {
    q: { type: 'string', minLength: 1, maxLength: 1024 },
  },
  required: ['q'],
};

function googleErrorStatus(code: string): number {
  switch (code) {
    case 'NOT_CONFIGURED': return 503;
    case 'GOOGLE_REJECTED': return 502;
    case 'INVALID_RESPONSE': return 502;
    default: return 502;
  }
}

export const googleMapsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // Public config — safe for browser: exposes only the web key (never the server key).
  fastify.get('/maps/config', async () => {
    return googlePublicConfig();
  });

  // Places Autocomplete proxy (authenticated)
  fastify.get(
    '/places/autocomplete',
    { preHandler: [(fastify as any).authenticate], schema: { querystring: autocompleteSchema } },
    async (request, reply) => {
      const { input, location, radius, sessiontoken } = request.query as {
        input: string; location?: string; radius?: number; sessiontoken?: string;
      };
      try {
        return await googlePlacesAutocomplete(input, { location, radius, sessiontoken });
      } catch (err) {
        if (err instanceof GoogleMapsError) {
          fastify.log.warn({ code: err.code, requestId: request.id }, 'Google Places autocomplete failure');
          return reply.status(googleErrorStatus(err.code)).send({
            error: { code: err.code, message: err.message },
          });
        }
        throw err;
      }
    },
  );

  // Places Details proxy (authenticated)
  fastify.get(
    '/places/details',
    { preHandler: [(fastify as any).authenticate], schema: { querystring: detailsSchema } },
    async (request, reply) => {
      const { place_id } = request.query as { place_id: string };
      try {
        return await googlePlacesDetails(place_id);
      } catch (err) {
        if (err instanceof GoogleMapsError) {
          fastify.log.warn({ code: err.code, requestId: request.id }, 'Google Places details failure');
          return reply.status(googleErrorStatus(err.code)).send({
            error: { code: err.code, message: err.message },
          });
        }
        throw err;
      }
    },
  );

  // Forward geocode proxy (authenticated)
  fastify.get(
    '/geocode',
    { preHandler: [(fastify as any).authenticate], schema: { querystring: geocodeSchema } },
    async (request, reply) => {
      const { q } = request.query as { q: string };
      try {
        return await googleForwardGeocode(q);
      } catch (err) {
        if (err instanceof GoogleMapsError) {
          fastify.log.warn({ code: err.code, requestId: request.id }, 'Google geocode failure');
          return reply.status(googleErrorStatus(err.code)).send({
            error: { code: err.code, message: err.message },
          });
        }
        throw err;
      }
    },
  );
};
