/**
 * UberCole Feature Flags Service
 * 
 * Spec §29.3 (FF-1 through FF-3):
 * - Feature flags for gradual rollout
 * - Redis-backed for fast reads
 * - Admin API to toggle flags
 * - Client SDK endpoint to fetch active flags
 */

import Redis from 'ioredis';

const FLAG_PREFIX = 'feature_flag:';
const FLAGS_SET_KEY = 'feature_flags:index';

// Default flags (V1 baseline)
const DEFAULT_FLAGS: Record<string, boolean> = {
  'surge_pricing': true,
  'wallet_payments': true,
  'promo_codes': true,
  'in_app_messaging': true,
  'driver_kyc': true,
  'cancellation_fees': true,
  'referral_program': true,
  'push_notifications': false,  // requires FCM config
  'sms_notifications': false,   // requires Twilio config
  'email_notifications': false, // requires SES config
  'multi_vehicle': false,       // V2
  'scheduled_rides': false,     // V2
  'shared_rides': false,        // V2
  'driver_schedule': false,     // V2
  'negotiable_pricing': false,  // V2 — inDrive-style fare negotiation (CompetitiveFeatures §3)
  'courier_delivery': false,    // V2-c — ADR-0019 intra-city courier with COD
  'food_delivery': false,       // V3-a — ADR-0019 merchant marketplace + COD
  'vehicle_services': false,    // V3-a — ADR-0019 roadside/towing providers
  'fleet_sharing': false,       // V3-a — ADR-0019 dockless scooters (wallet-only)
};

export class FeatureFlagService {
  constructor(private redis: Redis) {}

  /** Initialize default flags in Redis (idempotent) */
  async init(): Promise<void> {
    for (const [flag, enabled] of Object.entries(DEFAULT_FLAGS)) {
      const exists = await this.redis.exists(`${FLAG_PREFIX}${flag}`);
      if (!exists) {
        await this.redis.set(`${FLAG_PREFIX}${flag}`, enabled ? '1' : '0');
        await this.redis.sadd(FLAGS_SET_KEY, flag);
      }
    }
  }

  /** Check if a feature is enabled */
  async isEnabled(flag: string): Promise<boolean> {
    const val = await this.redis.get(`${FLAG_PREFIX}${flag}`);
    if (val === null) return DEFAULT_FLAGS[flag] ?? false;
    return val === '1';
  }

  /** Get all flags with their states */
  async getAllFlags(): Promise<Record<string, boolean>> {
    const flags = await this.redis.smembers(FLAGS_SET_KEY);
    const result: Record<string, boolean> = {};
    for (const flag of flags) {
      const val = await this.redis.get(`${FLAG_PREFIX}${flag}`);
      result[flag] = val === '1';
    }
    return result;
  }

  /** Set a flag (admin only) */
  async setFlag(flag: string, enabled: boolean): Promise<void> {
    await this.redis.set(`${FLAG_PREFIX}${flag}`, enabled ? '1' : '0');
    await this.redis.sadd(FLAGS_SET_KEY, flag);
  }
}
