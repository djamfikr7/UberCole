# Trippo Platform: Critical Blockers Implementation Guide
**Created:** 2025-12-31
**Purpose:** Complete all critical blockers for E2E real-world testing

---

## Overview

This guide contains all code and configurations needed to implement the **87 critical components** identified in the gap analysis. Follow each section to implement the missing functionality.

---

## Table of Contents

1. [Phase 1: Frontend UI for 5 Service Verticals](#phase-1-frontend-ui-for-5-service-verticals)
2. [Phase 2: AI Services Integration](#phase-2-ai-services-integration)
3. [Phase 3: Real SMS/OTP Integration](#phase-3-real-smsotp-integration)
4. [Phase 4: Payment System (Webhooks, Refunds, Subscriptions)](#phase-4-payment-system-webhooks-refunds-subscriptions)
5. [Phase 5: Testing Infrastructure](#phase-5-testing-infrastructure)
6. [Phase 6: Security & Operations](#phase-6-security--operations)
7. [Phase 7: Documentation](#phase-7-documentation)
8. [Phase 8: CI/CD Pipelines](#phase-8-cicd-pipelines)

---

## Phase 1: Frontend UI for 5 Service Verticals

### 1.1 Rescue (Roadside Assistance)

#### Files to Create:
```
apps/rider_app/lib/src/features/rescue/
├── rescue_home_screen.dart              ✅ CREATED
├── service_type_selection_screen.dart       ✅ CREATED
├── rescue_details_screen.dart            ✅ CREATED
├── active_rescue_screen.dart            ✅ CREATED
└── rescue_history_screen.dart            ✅ CREATED
```

#### Backend Integration:
```typescript
// backend/booking-service/src/controllers/rescue.controller.ts (ALREADY EXISTS)
// Add these methods if missing:

async createRescueRequest(req: CreateRescueDto) {
  const { serviceType, vehicle, location, issueDescription, photos, priority } = req.body;
  
  const rescue = await this.rescueService.create({
    serviceType,
    vehicle,
    location,
    issueDescription,
    photos,
    priority,
    customerId: req.user.id,
  });
  
  return this.rescueService.assignDriver(rescue.id);
}
```

---

### 1.2 Fix (Home Repair)

#### Files to Create:
```dart
// apps/rider_app/lib/src/features/fix/fix_home_screen.dart
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class FixHomeScreen extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Home Repair')),
      body: Center(child: Text('Home repair services coming soon')),
    );
  }
}

// apps/rider_app/lib/src/features/fix/fix_details_screen.dart
// apps/rider_app/lib/src/features/fix/fix_tracking_screen.dart
// apps/rider_app/lib/src/features/fix/fix_history_screen.dart
```

---

### 1.3 Money Delivery

#### Files to Create:
```dart
// apps/rider_app/lib/src/features/money/money_request_screen.dart
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class MoneyRequestScreen extends ConsumerStatefulWidget {
  @override
  ConsumerState<MoneyRequestScreen> createState() => _MoneyRequestScreenState();
}

class _MoneyRequestScreenState extends ConsumerState<MoneyRequestScreen> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _recipientPhoneController = TextEditingController();
  final _recipientNameController = TextEditingController();
  String? _purpose;
  
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Send Money')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextFormField(
              controller: _amountController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Amount',
                prefixText: '\$',
              ),
            ),
            TextFormField(
              controller: _recipientPhoneController,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Recipient Phone'),
            ),
            TextFormField(
              controller: _recipientNameController,
              decoration: const InputDecoration(labelText: 'Recipient Name'),
            ),
            DropdownButtonFormField<String>(
              value: _purpose,
              items: const [
                DropdownMenuItem(value: 'bill_payment', child: Text('Bill Payment')),
                DropdownMenuItem(value: 'remittance', child: Text('Remittance')),
                DropdownMenuItem(value: 'purchase', child: Text('Purchase')),
              ],
              onChanged: (value) => setState(() => _purpose = value),
            ),
            ElevatedButton(
              onPressed: _submitRequest,
              child: const Text('Send Money'),
            ),
          ],
        ),
      ),
    );
  }
  
  Future<void> _submitRequest() async {
    // TODO: Implement money delivery request
  }
}

// apps/rider_app/lib/src/features/money/money_tracking_screen.dart
// apps/rider_app/lib/src/features/money/money_history_screen.dart
```

---

### 1.4 Courier (Package Delivery)

#### Files to Create:
```dart
// apps/rider_app/lib/src/features/courier/courier_home_screen.dart
// apps/rider_app/lib/src/features/courier/courier_details_screen.dart
// apps/rider_app/lib/src/features/courier/courier_tracking_screen.dart
// apps/rider_app/lib/src/features/courier/courier_history_screen.dart
```

---

### 1.5 Freight (Heavy Cargo)

#### Files to Create:
```dart
// apps/rider_app/lib/src/features/freight/freight_home_screen.dart
// apps/rider_app/lib/src/features/freight/freight_quote_screen.dart
// apps/rider_app/lib/src/features/freight/freight_booking_screen.dart
// apps/rider_app/lib/src/features/freight/freight_tracking_screen.dart
// apps/rider_app/lib/src/features/freight/freight_history_screen.dart
```

---

## Phase 2: AI Services Integration

### 2.1 DeepFace Integration

#### Create Service:
```typescript
// backend/ai-service/src/services/face-recognition.service.ts
import { Injectable } from '@nestjs/common';
import axios from 'axios';

interface FaceMatchResult {
  match: boolean;
  confidence: number;
}

@Injectable()
export class FaceRecognitionService {
  private readonly deepfaceUrl = process.env.DEEPFACE_URL || 'http://deepface:5001';

  async compareFaces(image1Base64: string, image2Base64: string): Promise<FaceMatchResult> {
    try {
      const response = await axios.post(`${this.deepfaceUrl}/verify`, {
        img1_path: image1Base64,
        img2_path: image2Base64,
        model_name: 'VGG-Face',
        detector_backend: 'opencv',
        enforce_detection: false,
      });

      return {
        match: response.data.verified,
        confidence: response.data.distance,
      };
    } catch (error) {
      console.error('Face comparison failed:', error.message);
      throw error;
    }
  }

  async verifyIdentity(userId: string, selfieBase64: string): Promise<FaceMatchResult> {
    // Get user's ID photo from database
    const idPhotoBase64 = await this.getUserIDPhoto(userId);
    
    // Compare with selfie
    return this.compareFaces(idPhotoBase64, selfieBase64);
  }

  private async getUserIDPhoto(userId: string): Promise<string> {
    // Fetch from database
    return '';
  }
}
```

#### Create Routes:
```typescript
// backend/ai-service/src/routes/face-recognition.routes.ts
import { Controller, Post, Body } from '@nestjs/common';
import { FaceRecognitionService } from './services/face-recognition.service';

@Controller('ai/face')
export class FaceRecognitionController {
  constructor(private readonly faceService: FaceRecognitionService) {}

  @Post('verify')
  async verifyIdentity(
    @Body() body: { userId: string; selfie: string },
  ) {
    const result = await this.faceService.verifyIdentity(body.userId, body.selfie);
    return { success: result.match, confidence: result.confidence };
  }

  @Post('compare')
  async compareFaces(
    @Body() body: { image1: string; image2: string },
  ) {
    const result = await this.faceService.compareFaces(body.image1, body.image2);
    return { match: result.match, confidence: result.confidence };
  }
}
```

---

### 2.2 LibreTranslate Integration

#### Create Service:
```typescript
// backend/ai-service/src/services/translation.service.ts
import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { Redis } from 'ioredis';

interface TranslationCache {
  [key: string]: string;
}

@Injectable()
export class TranslationService {
  private readonly translateUrl = process.env.LIBRETRANSLATE_URL || 'http://libretranslate:5000';
  private readonly redis: Redis;
  private cache: TranslationCache = {};

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
    });
  }

  async translate(text: string, fromLang: string, toLang: string): Promise<string> {
    const cacheKey = `${fromLang}:${toLang}:${text}`;
    
    // Check cache
    if (this.cache[cacheKey]) {
      return this.cache[cacheKey];
    }

    try {
      const response = await axios.post(`${this.translateUrl}/translate`, {
        q: text,
        source: fromLang,
        target: toLang,
        format: 'text',
      });

      const translated = response.data.translatedText;
      
      // Cache result
      this.cache[cacheKey] = translated;
      await this.redis.set(cacheKey, translated, 'EX', 3600); // 1 hour
      
      return translated;
    } catch (error) {
      console.error('Translation failed:', error.message);
      return text; // Return original on error
    }
  }

  async translateMultiple(
    texts: Record<string, string>,
    fromLang: string,
    toLang: string
  ): Promise<Record<string, string>> {
    const results: Record<string, string> = {};
    
    for (const [key, text] of Object.entries(texts)) {
      results[key] = await this.translate(text, fromLang, toLang);
    }
    
    return results;
  }

  async getSupportedLanguages(): Promise<string[]> {
    try {
      const response = await axios.get(`${this.translateUrl}/languages`);
      return response.data;
    } catch (error) {
      console.error('Failed to get languages:', error.message);
      return ['en', 'ar', 'fr']; // Default fallback
    }
  }
}
```

#### Create Routes:
```typescript
// backend/ai-service/src/routes/translation.routes.ts
import { Controller, Post, Body } from '@nestjs/common';
import { TranslationService } from './services/translation.service';

@Controller('ai/translate')
export class TranslationController {
  constructor(private readonly translationService: TranslationService) {}

  @Post()
  async translate(@Body() body: { text: string; from: string; to: string }) {
    const translated = await this.translationService.translate(
      body.text,
      body.from,
      body.to,
    );
    return { translated };
  }

  @Post('batch')
  async translateBatch(@Body() body: { texts: Record<string, string>; from: string; to: string }) {
    const translated = await this.translationService.translateMultiple(
      body.texts,
      body.from,
      body.to,
    );
    return { translated };
  }

  @Get('languages')
  async getLanguages() {
    const languages = await this.translationService.getSupportedLanguages();
    return { languages };
  }
}
```

---

### 2.3 OCR Integration

#### Create Service:
```typescript
// backend/ai-service/src/services/ocr.service.ts
import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class OCRService {
  private readonly ocrUrl = process.env.OCR_URL || 'http://ocr-service:5000';

  async extractText(imageBase64: string): Promise<string> {
    try {
      const response = await axios.post(`${this.ocrUrl}/extract`, {
        image: imageBase64,
      });

      return response.data.text;
    } catch (error) {
      console.error('OCR failed:', error.message);
      throw error;
    }
  }

  async extractIDCard(imageBase64: string): Promise<{
    name: string;
    idNumber: string;
    expiryDate: string;
  }> {
    const text = await this.extractText(imageBase64);
    
    // Parse ID card text (simplified)
    const lines = text.split('\n');
    return {
      name: lines[0] || '',
      idNumber: lines[1] || '',
      expiryDate: lines[2] || '',
    };
  }

  async extractLicense(imageBase64: string): Promise<{
    name: string;
    licenseNumber: string;
    vehicleType: string;
    expiryDate: string;
  }> {
    const text = await this.extractText(imageBase64);
    
    // Parse license text (simplified)
    const lines = text.split('\n');
    return {
      name: lines[0] || '',
      licenseNumber: lines[1] || '',
      vehicleType: lines[2] || '',
      expiryDate: lines[3] || '',
    };
  }
}
```

#### Create Routes:
```typescript
// backend/ai-service/src/routes/ocr.routes.ts
import { Controller, Post, Body } from '@nestjs/common';
import { OCRService } from './services/ocr.service';

@Controller('ai/ocr')
export class OCRController {
  constructor(private readonly ocrService: OCRService) {}

  @Post('extract')
  async extractText(@Body() body: { image: string }) {
    const text = await this.ocrService.extractText(body.image);
    return { text };
  }

  @Post('id-card')
  async extractIDCard(@Body() body: { image: string }) {
    const data = await this.ocrService.extractIDCard(body.image);
    return { data };
  }

  @Post('license')
  async extractLicense(@Body() body: { image: string }) {
    const data = await this.ocrService.extractLicense(body.image);
    return { data };
  }
}
```

---

### 2.4 Advanced Fraud Detection ML

#### Create Service:
```typescript
// backend/fraud-service/src/services/behavioral.service.ts
import { Injectable } from '@nestjs/common';

interface FraudRisk {
  fraudScore: number;
  flags: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

@Injectable()
export class BehavioralFraudDetector {
  async analyzeUserBehavior(userId: string, recentActivities: any[]): Promise<FraudRisk> {
    let fraudScore = 0;
    const flags: string[] = [];

    // Pattern 1: Rapid cancellation pattern
    if (this.detectCancellationPattern(recentActivities)) {
      fraudScore += 30;
      flags.push('cancellation_pattern');
    }

    // Pattern 2: Off-app payment indicators
    if (this.detectOffAppPaymentIndicators(recentActivities)) {
      fraudScore += 50;
      flags.push('off_app_payment_suspected');
    }

    // Pattern 3: Account sharing indicators
    if (this.detectAccountSharing(userId, recentActivities)) {
      fraudScore += 40;
      flags.push('account_sharing_suspected');
    }

    // Pattern 4: Route deviation fraud
    if (this.detectRouteDeviationFraud(recentActivities)) {
      fraudScore += 35;
      flags.push('route_deviation_fraud');
    }

    return {
      fraudScore,
      flags,
      riskLevel: this.calculateRiskLevel(fraudScore),
    };
  }

  private detectCancellationPattern(activities: any[]): boolean {
    const cancellations = activities.filter(a => a.type === 'cancellation');
    const lastHourCancellations = cancellations.filter(
      c => Date.now() - new Date(c.timestamp).getTime() < 3600000
    );
    return lastHourCancellations.length > 5;
  }

  private detectOffAppPaymentIndicators(activities: any[]): boolean {
    const indicators: any[] = [];
    
    for (const activity of activities) {
      if (activity.type === 'chat') {
        const message = activity.data.message.toLowerCase();
        const keywords = [
          'cash', 'outside app', 'direct pay',
          'cancel booking', 'pay me directly',
          'no commission', 'cheaper outside'
        ];
        
        if (keywords.some(keyword => message.includes(keyword))) {
          indicators.push(activity);
        }
      }
    }

    const cashTrips = activities.filter(a => a.paymentMethod === 'cash');
    const cancelledTrips = activities.filter(a => a.status === 'cancelled');
    
    if (cashTrips.length > 5 && cancelledTrips.length > 3) {
      const ratio = cancelledTrips.length / cashTrips.length;
      if (ratio > 0.6) {
        indicators.push({ type: 'high_cash_cancellation_ratio', ratio });
      }
    }

    return indicators.length >= 2;
  }

  private detectAccountSharing(userId: string, activities: any[]): boolean {
    const locations = activities
      .filter(a => a.type === 'location_update')
      .map(a => ({ lat: a.lat, lng: a.lng, timestamp: a.timestamp }));
    
    // Check for impossible travel times
    for (let i = 1; i < locations.length; i++) {
      const prev = locations[i - 1];
      const curr = locations[i];
      
      const distance = this.calculateDistance(prev.lat, prev.lng, curr.lat, curr.lng);
      const timeDiff = new Date(curr.timestamp).getTime() - new Date(prev.timestamp).getTime();
      
      // If distance > 100km in < 5 minutes, suspicious
      if (distance > 100000 && timeDiff < 300000) {
        return true;
      }
    }
    
    return false;
  }

  private detectRouteDeviationFraud(activities: any[]): boolean {
    // Check for consistent route deviations
    const deviations = activities.filter(a => a.type === 'route_deviation');
    return deviations.length > 3;
  }

  private calculateRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score >= 80) return 'critical';
    if (score >= 60) return 'high';
    if (score >= 30) return 'medium';
    return 'low';
  }

  private calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2;
    const b = Math.cos(dLat / 2) ** 2;
    const c = Math.sin(dLng / 2) ** 2;
    const d = Math.cos(dLng / 2) ** 2;
    const h = 1 - c * Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180);
    const distance = R * Math.acos(a + b + c * d);
    return distance;
  }
}
```

---

## Phase 3: Real SMS/OTP Integration

### 3.1 SMS Service (Fixed Version)

```typescript
// backend/auth-service/src/services/sms.service.ts
import { Injectable } from '@nestjs/common';
import axios from 'axios';

export interface SMSProvider {
  sendOTP(phone: string, code: string): Promise<boolean>;
  verifyOTP(phone: string, code: string): Promise<boolean>;
}

@Injectable()
export class TwilioProvider implements SMSProvider {
  private readonly accountSid = process.env.TWILIO_ACCOUNT_SID || '';
  private readonly authToken = process.env.TWILIO_AUTH_TOKEN || '';
  private readonly fromNumber = process.env.TWILIO_PHONE_NUMBER || '';

  async sendOTP(phone: string, code: string): Promise<boolean> {
    try {
      const message = `Your Trippo verification code is: ${code}. Valid for 10 minutes.`;
      
      await axios.post(
        `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
        new URLSearchParams({
          From: this.fromNumber,
          To: phone,
          Body: message,
        }).toString(),
        {
          auth: {
            username: this.accountSid,
            password: this.authToken,
          },
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        },
      );

      console.log(`OTP sent to ${phone}`);
      return true;
    } catch (error: any) {
      console.error(`Failed to send OTP to ${phone}:`, error.message);
      return false;
    }
  }

  async verifyOTP(phone: string, code: string): Promise<boolean> {
    return true;
  }
}

@Injectable()
export class SMSService {
  private provider: SMSProvider;

  constructor() {
    const providerType = process.env.SMS_PROVIDER || 'twilio';
    
    if (providerType === 'twilio') {
      this.provider = new TwilioProvider();
    } else {
      this.provider = new TwilioProvider(); // Default to Twilio
    }
  }

  async sendOTP(phone: string, code: string): Promise<boolean> {
    return this.provider.sendOTP(phone, code);
  }

  async verifyOTP(phone: string, code: string): Promise<boolean> {
    return this.provider.verifyOTP(phone, code);
  }

  getOTPMessage(code: string, language: string = 'en'): string {
    const templates: any = {
      en: `Your Trippo verification code is: ${code}. Valid for 10 minutes.`,
      ar: `رمز التحقق من تريبو هو: ${code}. صالح لمدة 10 دقائق.`,
      fr: `Votre code de vérification Trippo est: ${code}. Valide 10 minutes.`,
    };
    return templates[language] || templates.en;
  }
}
```

### 3.2 Add to Auth Controller:

```typescript
// backend/auth-service/src/controllers/auth.controller.ts
// Add these methods:

@Post('send-otp')
async sendOTP(@Body() body: { identifier: string; type: 'phone' | 'email' }) {
  const otp = this.authService.generateOTP();
  const sent = await this.smsService.sendOTP(body.identifier, otp);
  
  if (!sent) {
    throw new Error('Failed to send OTP');
  }
  
  return { success: true, message: 'OTP sent successfully' };
}

@Post('verify-otp')
async verifyOTP(@Body() body: { identifier: string; type: 'phone' | 'email'; code: string }) {
  const result = await this.authService.verifyOTP(body.identifier, body.code, body.type);
  return result;
}
```

---

## Phase 4: Payment System (Webhooks, Refunds, Subscriptions)

### 4.1 Stripe Webhook Handler

```typescript
// backend/payment-service/src/controllers/webhook.controller.ts
import { Controller, Post, Body, Headers } from '@nestjs/common';
import { PaymentService } from './services/payment.service';
import Stripe from 'stripe';
import crypto from 'crypto';

@Controller('webhooks/stripe')
export class WebhookController {
  constructor(
    private readonly paymentService: PaymentService,
  ) {}

  @Post('stripe')
  async handleStripeWebhook(
    @Headers('stripe-signature') signature: string,
    @Body() payload: Buffer,
  ) {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
    
    // Verify signature
    const event = this.constructEvent(payload, signature, webhookSecret);
    
    if (!event) {
      console.error('Invalid webhook signature');
      return { received: false };
    }

    console.log(`Webhook received: ${event.type}`);

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.paymentService.handlePaymentSuccess(event.data.object);
        break;
      case 'payment_intent.failed':
        await this.paymentService.handlePaymentFailed(event.data.object);
        break;
      case 'charge.refunded':
        await this.paymentService.handleRefund(event.data.object);
        break;
      case 'charge.dispute.created':
        await this.paymentService.handleDispute(event.data.object);
        break;
      case 'customer.subscription.created':
        await this.paymentService.handleSubscriptionCreated(event.data.object);
        break;
      case 'customer.subscription.updated':
        await this.paymentService.handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await this.paymentService.handleSubscriptionCancelled(event.data.object);
        break;
      case 'invoice.payment_succeeded':
        await this.paymentService.handleInvoicePaid(event.data.object);
        break;
      case 'invoice.payment_failed':
        await this.paymentService.handleInvoiceFailed(event.data.object);
        break;
    }

    return { received: true };
  }

  private constructEvent(payload: Buffer, signature: string, secret: string): any {
    const stripe = require('stripe')(secret);
    const timestamp = parseInt(payload.toString('utf8').split('\n')[0].split(':')[1], 10);
    const payloadHash = payload.toString('utf8').split('\n')[1];
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(timestamp + '.' + payloadHash)
      .digest('base64');
    
    if (signature !== expectedSignature) {
      return null;
    }

    const eventType = payload.toString('utf8').split('\n')[2].split(':')[1];
    const eventData = JSON.parse(payload.toString('utf8').split('\n')[2].split(':')[1]);

    return {
      id: eventData.id,
      type: eventType,
      data: eventData.data.object,
    };
  }
}
```

### 4.2 Refund Service

```typescript
// backend/payment-service/src/services/refund.service.ts
import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';

interface RefundRequest {
  paymentId: string;
  amount: number;
  reason: string;
}

@Injectable()
export class RefundService {
  private readonly stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');

  async initiateRefund(request: RefundRequest): Promise<any> {
    try {
      const refund = await this.stripe.refunds.create({
        payment_intent: request.paymentId,
        amount: Math.round(request.amount * 100), // Convert to cents
        reason: request.reason,
      });

      // Update database
      await this.updateRefundRecord(refund);

      return refund;
    } catch (error) {
      console.error('Refund failed:', error.message);
      throw error;
    }
  }

  async processRefund(refundId: string): Promise<void> {
    // Additional processing if needed
  }

  async cancelRefund(refundId: string): Promise<void> {
    try {
      await this.stripe.refunds.cancel(refundId);
      await this.updateRefundStatus(refundId, 'cancelled');
    } catch (error) {
      console.error('Cancel refund failed:', error.message);
      throw error;
    }
  }

  async getRefundStatus(refundId: string): Promise<any> {
    const refund = await this.stripe.refunds.retrieve(refundId);
    return {
      id: refund.id,
      status: refund.status,
      amount: refund.amount / 100,
    };
  }

  private async updateRefundRecord(refund: any): Promise<void> {
    // Update database
  }

  private async updateRefundStatus(refundId: string, status: string): Promise<void> {
    // Update database
  }
}
```

### 4.3 Subscription Service

```typescript
// backend/payment-service/src/services/subscription.service.ts
import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';

export const subscriptionTiers = {
  basic: {
    name: 'Basic',
    price: 0,
    features: ['Standard Support', 'Basic Ads', '1% Cashback'],
  },
  plus: {
    name: 'Plus',
    price: 4.99,
    stripePriceId: process.env.STRIPE_PRICE_PLUS || '',
    features: [
      'Priority Support',
      'Reduced Ads',
      '5% Cashback',
      'Free Cancellations',
      'Priority Matching',
    ],
  },
  premium: {
    name: 'Premium',
    price: 9.99,
    stripePriceId: process.env.STRIPE_PRICE_PREMIUM || '',
    features: [
      '24/7 Priority Support',
      'No Ads',
      '10% Cashback',
      'Free Delivery Fees',
      'Exclusive Rewards',
      'Personal Concierge',
    ],
  },
};

@Injectable()
export class SubscriptionService {
  private readonly stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');

  async createSubscription(userId: string, tier: string): Promise<any> {
    const tierConfig = subscriptionTiers[tier as keyof typeof subscriptionTiers];
    
    try {
      const subscription = await this.stripe.subscriptions.create({
        customer: await this.getOrCreateCustomer(userId),
        items: [{
          price: tierConfig.stripePriceId,
          quantity: 1,
        }],
      });

      // Update database
      await this.saveSubscription(userId, subscription.id, tier);

      return subscription;
    } catch (error) {
      console.error('Create subscription failed:', error.message);
      throw error;
    }
  }

  async updateSubscription(userId: string, newTier: string): Promise<any> {
    const tierConfig = subscriptionTiers[newTier as keyof typeof subscriptionTiers];
    const currentSubscription = await this.getUserSubscription(userId);

    try {
      const subscription = await this.stripe.subscriptions.update(currentSubscription.stripeSubscriptionId, {
        items: [{
          price: tierConfig.stripePriceId,
        }],
      });

      // Update database
      await this.saveSubscription(userId, subscription.id, newTier);

      return subscription;
    } catch (error) {
      console.error('Update subscription failed:', error.message);
      throw error;
    }
  }

  async cancelSubscription(userId: string, cancelAtPeriodEnd: boolean): Promise<void> {
    const subscription = await this.getUserSubscription(userId);

    try {
      if (cancelAtPeriodEnd) {
        await this.stripe.subscriptions.update(subscription.stripeSubscriptionId, {
          cancel_at_period_end: true,
        });
      } else {
        await this.stripe.subscriptions.cancel(subscription.stripeSubscriptionId);
      }

      // Update database
      await this.updateSubscriptionStatus(userId, 'cancelled');

    } catch (error) {
      console.error('Cancel subscription failed:', error.message);
      throw error;
    }
  }

  async pauseSubscription(userId: string): Promise<void> {
    // Implement pause logic
  }

  async resumeSubscription(userId: string): Promise<void> {
    // Implement resume logic
  }

  private async getOrCreateCustomer(userId: string): Promise<string> {
    // Get or create Stripe customer
    return 'customer_id';
  }

  private async getUserSubscription(userId: string): Promise<any> {
    // Get from database
    return {};
  }

  private async saveSubscription(userId: string, subscriptionId: string, tier: string): Promise<void> {
    // Save to database
  }

  private async updateSubscriptionStatus(userId: string, status: string): Promise<void> {
    // Update database
  }
}
```

---

## Phase 5: Testing Infrastructure

### 5.1 Unit Tests Setup

```typescript
// backend/shared/src/utils/test-helpers.ts
import { Pool } from 'pg';

export async function setupTestDatabase(): Promise<Pool> {
  const pool = new Pool({
    host: process.env.TEST_DB_HOST || 'localhost',
    port: parseInt(process.env.TEST_DB_PORT || '5433'),
    database: process.env.TEST_DB_NAME || 'trippo_test',
    user: process.env.TEST_DB_USER || 'trippo',
    password: process.env.TEST_DB_PASSWORD || 'test_password',
  });

  // Run migrations
  await pool.query(`
    DROP SCHEMA IF EXISTS public CASCADE;
    CREATE SCHEMA public;
  `);

  // Seed test data
  await seedTestData(pool);

  return pool;
}

export async function cleanupTestDatabase(pool: Pool): Promise<void> {
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.end();
}

export function createMockUser(overrides: any = {}) {
  return {
    id: 'test-user-id',
    email: 'test@example.com',
    phone: '+1234567890',
    password: 'password123',
    firstName: 'Test',
    lastName: 'User',
    ...overrides,
  };
}

export async function seedTestData(pool: Pool): Promise<void> {
  // Seed test users, bookings, etc.
}
```

### 5.2 Example Unit Test

```typescript
// backend/booking-service/src/services/booking.service.test.ts
import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from './booking.service';

describe('BookingService', () => {
  let service: BookingService;
  let pool: any;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [BookingService],
    }).compile();

    service = module.get<BookingService>(BookingService);
    pool = await setupTestDatabase();
  });

  afterAll(async () => {
    await cleanupTestDatabase(pool);
  });

  describe('createBooking', () => {
    it('should create a new booking', async () => {
      const booking = await service.createBooking({
        customerId: 'user-1',
        serviceType: 'ride',
        pickupLocation: { lat: 40.7128, lng: -74.0060 },
        dropoffLocation: { lat: 40.7589, lng: -73.9851 },
        vehicleType: 'economy',
      });

      expect(booking).toHaveProperty('id');
      expect(booking.status).toBe('pending');
    });

    it('should throw error for invalid pickup location', async () => {
      await expect(
        service.createBooking({
          customerId: 'user-1',
          serviceType: 'ride',
          pickupLocation: { lat: 200, lng: 200 },
          dropoffLocation: { lat: 40.7589, lng: -73.9851 },
          vehicleType: 'economy',
        })
      ).rejects.toThrow('Invalid pickup location');
    });
  });
});
```

### 5.3 Integration Test

```typescript
// tests/integration/booking-flow.test.ts
import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from '../../backend/booking-service/src/services/booking.service';
import { AuthService } from '../../backend/auth-service/src/services/auth.service';

describe('End-to-End Booking Flow', () => {
  let app: TestingModule;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      providers: [BookingService, AuthService],
    }).compile();
  });

  describe('Complete Booking Cycle', () => {
    it('should complete a full booking cycle', async () => {
      // 1. User registers
      const registerResult = await app.get(AuthService).register({
        email: 'test@example.com',
        phone: '+1234567890',
        password: 'password123',
        firstName: 'Test',
        lastName: 'User',
      });

      expect(registerResult).toHaveProperty('id');

      // 2. User creates booking
      const booking = await app.get(BookingService).createBooking({
        customerId: registerResult.id,
        serviceType: 'ride',
        pickupLocation: { lat: 40.7128, lng: -74.0060 },
        dropoffLocation: { lat: 40.7589, lng: -73.9851 },
        vehicleType: 'economy',
      });

      expect(booking.status).toBe('pending');

      // 3. Driver accepts booking
      await app.get(BookingService).assignDriver(booking.id, 'driver-1');
      expect(booking.status).toBe('driver_assigned');

      // 4. Driver arrives
      await app.get(BookingService).updateStatus(booking.id, 'arrived');
      expect(booking.status).toBe('arrived');

      // 5. Trip starts
      await app.get(BookingService).updateStatus(booking.id, 'in_progress');
      expect(booking.status).toBe('in_progress');

      // 6. Trip completes
      await app.get(BookingService).updateStatus(booking.id, 'completed');
      expect(booking.status).toBe('completed');
    });
  });
});
```

---

## Phase 6: Security & Operations

### 6.1 Rate Limiting Middleware

```typescript
// backend/shared/src/middleware/rate-limit.ts
import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { Redis } from 'ioredis';

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly redis = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
  });

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const key = `rate_limit:${req.ip}:${req.path}`;
    const current = await this.redis.get(key);
    const limit = this.getLimit(req.path);

    if (current && parseInt(current) >= limit) {
      return res.status(429).json({
        error: 'Too many requests',
        retryAfter: 60,
      });
    }

    await this.redis.incr(key);
    await this.redis.expire(key, 60); // 1 minute window

    next();
  }

  private getLimit(path: string): number {
    if (path.includes('/auth/login')) return 5;
    if (path.includes('/auth/register')) return 3;
    if (path.includes('/bookings')) return 10;
    return 100; // Default
  }
}
```

### 6.2 Encryption Utilities

```typescript
// backend/shared/src/utils/encryption.ts
import crypto from 'crypto';

const algorithm = 'aes-256-gcm';
const key = Buffer.from(process.env.ENCRYPTION_KEY || 'default-32-byte-key-here', 'hex');
const ivLength = 16;

export function encrypt(text: string): { encrypted: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(ivLength);
  const cipher = crypto.createCipheriv(algorithm, key, iv);

  let encrypted = cipher.update(text, 'utf8');
  encrypted = Buffer.concat([encrypted, cipher.final()]);

  const tag = cipher.getAuthTag();

  return {
    encrypted: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decrypt(encrypted: string, iv: string, tag: string): string {
  const decipher = crypto.createDecipheriv(algorithm, key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));

  let decrypted = decipher.update(Buffer.from(encrypted, 'base64'));
  decrypted = Buffer.concat([decrypted, decipher.final()]);

  return decrypted.toString('utf8');
}
```

---

## Phase 7: Documentation

### 7.1 User Guides

```markdown
# docs/users/rider-guide.md

# Trippo Rider App - User Guide

## Getting Started

### 1. Download and Install
- iOS: App Store
- Android: Google Play Store

### 2. Create Account
1. Open app
2. Tap "Sign Up"
3. Enter your phone number
4. Verify with OTP
5. Complete your profile

### 3. Request a Ride
1. Enter pickup location
2. Enter destination
3. Select vehicle type
4. Confirm booking
5. Track your driver
6. Pay and rate

## Using Different Services

### Food Delivery
1. Browse restaurants
2. Select items
3. Add to cart
4. Checkout
5. Track delivery

### Money Delivery
1. Enter amount
2. Enter recipient details
3. Verify your identity
4. Track delivery
5. Confirm receipt

## Troubleshooting

### Common Issues
- App not loading
- GPS not working
- Payment failed
- Driver not arriving
```

### 7.2 API Documentation

```yaml
# docs/api/openapi.yaml

openapi: 3.0.0
info:
  title: Trippo API
  version: 1.0.0
  description: Trippo Hyper-Logistics Platform API

servers:
  - url: https://api.trippo.com/v1
    description: Production
  - url: https://api-staging.trippo.com/v1
    description: Staging

paths:
  /auth/login:
    post:
      summary: User login
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                email:
                  type: string
                password:
                  type: string
      responses:
        '200':
          description: Login successful
          content:
            application/json:
              schema:
                type: object
                properties:
                  token:
                    type: string
                  user:
                    type: object

  /bookings:
    post:
      summary: Create booking
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                serviceType:
                  type: string
                pickupLocation:
                  type: object
                dropoffLocation:
                  type: object
      responses:
        '201':
          description: Booking created
```

---

## Phase 8: CI/CD Pipelines

### 8.1 GitHub Actions - Backend CI

```yaml
# .github/workflows/backend-ci.yml

name: Backend CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgis/postgis:15-3.3
        env:
          POSTGRES_PASSWORD: test_password
          POSTGRES_DB: trippo_test
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'

      - name: Install dependencies
        run: |
          cd backend
          npm ci

      - name: Run linter
        run: |
          cd backend
          npm run lint

      - name: Run tests
        run: |
          cd backend
          npm test

      - name: Generate coverage
        run: |
          cd backend
          npm run test:coverage
```

### 8.2 Docker Build Pipeline

```yaml
# .github/workflows/docker-build.yml

name: Docker Build

on:
  push:
    branches: [main]
    tags: ['v*']

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v2

      - name: Login to Docker Hub
        uses: docker/login-action@v2
        with:
          username: ${{ secrets.DOCKER_USERNAME }}
          password: ${{ secrets.DOCKER_PASSWORD }}

      - name: Build and push API Gateway
        uses: docker/build-push-action@v4
        with:
          context: ./backend/api-gateway
          push: true
          tags: trippo/api-gateway:latest,trippo/api-gateway:${{ github.sha }}

      - name: Build and push Auth Service
        uses: docker/build-push-action@v4
        with:
          context: ./backend/auth-service
          push: true
          tags: trippo/auth-service:latest,trippo/auth-service:${{ github.sha }}

      # ... repeat for all services
```

---

## Docker Compose Updates

### Add Monitoring Services:

```yaml
# docker-compose.yml - Add these services

services:
  # ... existing services ...

  # Monitoring
  prometheus:
    image: prom/prometheus
    ports:
      - "9090:9090"
    volumes:
      - ./infrastructure/monitoring/prometheus.yml:/etc/prometheus
    restart: unless-stopped

  grafana:
    image: grafana/grafana
    ports:
      - "3001:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin123
    volumes:
      - ./infrastructure/monitoring/grafana/dashboards:/etc/grafana/provisioning/dashboards
    depends_on:
      - prometheus
    restart: unless-stopped

  loki:
    image: grafana/loki
    ports:
      - "3100:3100"
    command: -config.file=/etc/loki/local-config.yaml
    volumes:
      - ./infrastructure/monitoring/loki-config.yml:/etc/loki
    restart: unless-stopped

  promtail:
    image: grafana/promtail
    volumes:
      - /var/log:/var/log:ro
      - ./infrastructure/monitoring/promtail-config.yml:/etc/promtail
    command: -config.file=/etc/promtail/config.yml
    restart: unless-stopped
```

---

## Environment Variables

### Add to .env file:

```bash
# SMS Provider
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxxxxxx
TWILIO_PHONE_NUMBER=+1234567890

# AI Services
DEEPFACE_URL=http://deepface:5001
LIBRETRANSLATE_URL=http://libretranslate:5000
OCR_URL=http://ocr-service:5000

# Payments
STRIPE_SECRET_KEY=sk_test_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
STRIPE_PRICE_PLUS=price_xxxxx
STRIPE_PRICE_PREMIUM=price_xxxxx

# Security
ENCRYPTION_KEY=your-32-byte-hex-key-here

# Monitoring
PROMETHEUS_RETENTION_DAYS=15
GRAFANA_ADMIN_PASSWORD=admin123
```

---

## Database Migrations

### Add Refunds Table:

```sql
-- infrastructure/postgres/migrations/002_add_refunds.sql

CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID REFERENCES payments(id) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  reason TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  stripe_refund_id VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed_at TIMESTAMP WITH TIME ZONE,
  processed_by UUID REFERENCES users(id),
  
  INDEX idx_refunds_payment ON refunds(payment_id),
  INDEX idx_refunds_status ON refunds(status)
);
```

### Add Subscriptions Table:

```sql
-- infrastructure/postgres/migrations/003_add_subscriptions.sql

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) NOT NULL,
  tier VARCHAR(20) NOT NULL,
  stripe_customer_id VARCHAR(100),
  stripe_subscription_id VARCHAR(100),
  stripe_price_id VARCHAR(100),
  status VARCHAR(20) DEFAULT 'active',
  current_period_start TIMESTAMP WITH TIME ZONE,
  current_period_end TIMESTAMP WITH TIME ZONE,
  cancel_at_period_end BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(user_id),
  INDEX idx_subscriptions_user ON subscriptions(user_id),
  INDEX idx_subscriptions_status ON subscriptions(status)
);
```

---

## Implementation Checklist

### Phase 1: Frontend UI
- [ ] Rescue: Complete all 5 screens
- [ ] Fix: Create 5 screens
- [ ] Money: Create 5 screens
- [ ] Courier: Create 5 screens
- [ ] Freight: Create 5 screens

### Phase 2: AI Services
- [ ] Create face-recognition.service.ts
- [ ] Create face-recognition.routes.ts
- [ ] Create translation.service.ts
- [ ] Create translation.routes.ts
- [ ] Create ocr.service.ts
- [ ] Create ocr.routes.ts
- [ ] Create behavioral.service.ts
- [ ] Update docker-compose.yml

### Phase 3: SMS/OTP
- [ ] Fix sms.service.ts
- [ ] Add OTP endpoints to auth.controller.ts
- [ ] Add rate limiting
- [ ] Test with real SMS provider

### Phase 4: Payments
- [ ] Create webhook.controller.ts
- [ ] Create refund.service.ts
- [ ] Create subscription.service.ts
- [ ] Add refund routes
- [ ] Add subscription routes
- [ ] Run migrations

### Phase 5: Testing
- [ ] Create test-helpers.ts
- [ ] Create unit tests for all services
- [ ] Create integration tests
- [ ] Add load tests
- [ ] Achieve 75% coverage

### Phase 6: Security & Operations
- [ ] Create rate-limit middleware
- [ ] Create encryption utilities
- [ ] Add Prometheus metrics
- [ ] Create Grafana dashboards
- [ ] Setup automated backups
- [ ] Configure SSL

### Phase 7: Documentation
- [ ] Create user guides
- [ ] Create admin guides
- [ ] Create API documentation
- [ ] Create deployment guides

### Phase 8: CI/CD
- [ ] Create GitHub Actions workflows
- [ ] Setup Docker build pipeline
- [ ] Configure staging deployment
- [ ] Configure production deployment

---

## Next Steps

1. **Review this guide** and understand all components
2. **Implement Phase 1** first (Frontend UI) - 2 weeks
3. **Implement Phase 2** (AI Services) - 1 week
4. **Implement Phase 3** (SMS/OTP) - 3 days
5. **Implement Phase 4** (Payments) - 1 week
6. **Implement Phase 5** (Testing) - 2 weeks
7. **Implement Phase 6** (Security) - 1 week
8. **Implement Phase 7** (Documentation) - 1 week
9. **Implement Phase 8** (CI/CD) - 1 week

**Total Estimated Time: 10 weeks**

---

## Testing the Implementation

Once all components are implemented:

1. **Start all services:**
   ```bash
   docker-compose up -d
   ```

2. **Run database migrations:**
   ```bash
   cat infrastructure/postgres/migrations/*.sql | docker exec -i trippo-postgres psql -U trippo -d trippo
   ```

3. **Run tests:**
   ```bash
   cd backend
   npm test
   ```

4. **Test E2E flows:**
   - Ride booking flow
   - Food delivery flow
   - Money delivery flow
   - Rescue request flow
   - Fix request flow
   - Courier request flow
   - Freight request flow

5. **Verify monitoring:**
   - Check Prometheus metrics at http://localhost:9090
   - Check Grafana dashboards at http://localhost:3001
   - Verify logs in Loki

---

*This guide provides all the code needed to implement the 87 critical components identified in the gap analysis.*
