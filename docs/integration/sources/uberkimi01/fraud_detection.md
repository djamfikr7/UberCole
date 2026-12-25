# Basic Fraud Detection for MVP

## Overview

For the MVP, we'll implement **simple rule-based fraud detection** without ML. This provides basic protection while keeping complexity low.

## Fraud Detection Rules

### 1. Ride Request Fraud

**Rule**: Flag rides with unusually high fares
```javascript
// In ride-service/controllers/rides.js
function checkRideFraud(rideData) {
  const { baseFare, distance, vehicleType } = rideData;
  
  // Rule: Fare should not exceed reasonable limits
  const maxFareByType = {
    'uber-x': 100,
    'uber-xl': 150,
    'comfort': 200,
    'black': 300
  };
  
  if (baseFare > maxFareByType[vehicleType]) {
    return {
      isFraud: true,
      reason: 'unusually_high_fare',
      severity: 'high'
    };
  }
  
  return { isFraud: false };
}
```

### 2. Driver Fraud

**Rule**: Flag drivers with suspicious acceptance patterns
```javascript
// In driver-service/services/driver.js
function checkDriverFraud(driverId) {
  // Get driver's recent activity
  const activity = await getDriverRecentActivity(driverId);
  
  // Rule: Driver accepting too many rides in short time
  if (activity.ridesAcceptedLastHour > 10) {
    return {
      isFraud: true,
      reason: 'too_many_rides',
      severity: 'medium'
    };
  }
  
  // Rule: Driver declining too many rides
  if (activity.acceptanceRate < 20) {
    return {
      isFraud: true,
      reason: 'low_acceptance_rate',
      severity: 'low'
    };
  }
  
  return { isFraud: false };
}
```

### 3. Payment Fraud

**Rule**: Flag suspicious payment patterns
```javascript
// In payment-service/services/payment.js
function checkPaymentFraud(paymentData) {
  const { amount, userId, paymentMethod } = paymentData;
  
  // Rule: Multiple failed payments in short time
  const failedPayments = await getFailedPaymentsLastHour(userId);
  if (failedPayments.length > 3) {
    return {
      isFraud: true,
      reason: 'multiple_failed_payments',
      severity: 'high'
    };
  }
  
  // Rule: Unusually large payment
  if (amount > 500) {
    return {
      isFraud: true,
      reason: 'large_payment',
      severity: 'medium'
    };
  }
  
  return { isFraud: false };
}
```

## Database Tables

```sql
-- Fraud Alerts
CREATE TABLE fraud_alerts (
    id UUID PRIMARY KEY,
    entity_type VARCHAR(20) NOT NULL, -- ride, driver, payment, user
    entity_id UUID NOT NULL,
    reason VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL, -- low, medium, high
    details JSONB,
    status VARCHAR(20) DEFAULT 'pending', -- pending, reviewed, dismissed
    created_at TIMESTAMPTZ DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID
);

-- Fraud Rules
CREATE TABLE fraud_rules (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    entity_type VARCHAR(20) NOT NULL,
    condition JSONB NOT NULL,
    severity VARCHAR(20) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Risk Scores
CREATE TABLE user_risk_scores (
    user_id UUID PRIMARY KEY,
    risk_score DECIMAL(5,2) DEFAULT 0.0,
    last_updated TIMESTAMPTZ DEFAULT NOW(),
    alerts_count INTEGER DEFAULT 0
);
```

## Implementation in Microservices

### Ride Service Integration

```javascript
// services/ride-service/controllers/rides.js
const { checkRideFraud } = require('../services/fraud');

async function requestRide(req, res) {
  try {
    const rideData = req.body;
    
    // Check for fraud before creating ride
    const fraudCheck = checkRideFraud(rideData);
    
    if (fraudCheck.isFraud) {
      // Log fraud alert
      await logFraudAlert({
        entityType: 'ride',
        entityId: rideData.riderId,
        reason: fraudCheck.reason,
        severity: fraudCheck.severity,
        details: rideData
      });
      
      return res.status(403).json({
        error: 'fraud_detected',
        reason: fraudCheck.reason
      });
    }
    
    // Continue with ride creation
    const ride = await createRide(rideData);
    res.status(200).json(ride);
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
```

### Driver Service Integration

```javascript
// services/driver-service/controllers/drivers.js
const { checkDriverFraud } = require('../services/fraud');

async function updateDriverStatus(req, res) {
  try {
    const { driverId, status } = req.body;
    
    if (status === 'online') {
      // Check for fraud when driver goes online
      const fraudCheck = await checkDriverFraud(driverId);
      
      if (fraudCheck.isFraud) {
        await logFraudAlert({
          entityType: 'driver',
          entityId: driverId,
          reason: fraudCheck.reason,
          severity: fraudCheck.severity
        });
        
        // Allow but flag for review
        // In production, might block driver
      }
    }
    
    // Continue with status update
    const result = await updateStatus(driverId, status);
    res.status(200).json(result);
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
```

## Admin Panel Integration

```dart
// apps/admin_web/lib/screens/fraud/fraud_dashboard.dart
class FraudDashboard extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Fraud Detection')),
      body: Column(
        children: [
          // Alerts summary
          FraudAlertsSummary(),
          
          // Recent alerts
          Expanded(
            child: FraudAlertsList(),
          ),
        ],
      ),
    );
  }
}

class FraudAlertsList extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return BlocBuilder<FraudCubit, FraudState>(
      builder: (context, state) {
        if (state is FraudLoading) {
          return Center(child: CircularProgressIndicator());
        } else if (state is FraudLoaded) {
          return ListView.builder(
            itemCount: state.alerts.length,
            itemBuilder: (context, index) {
              final alert = state.alerts[index];
              return FraudAlertCard(alert: alert);
            },
          );
        }
        return Center(child: Text('No fraud alerts'));
      },
    );
  }
}

class FraudAlertCard extends StatelessWidget {
  final dynamic alert;

  const FraudAlertCard({required this.alert});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: Icon(
          Icons.warning,
          color: _getSeverityColor(alert['severity']),
        ),
        title: Text('${alert['entityType']} - ${alert['reason']}'),
        subtitle: Text('ID: ${alert['entityId']}'),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            IconButton(
              icon: Icon(Icons.check),
              onPressed: () {
                // Mark as reviewed
              },
            ),
            IconButton(
              icon: Icon(Icons.close),
              onPressed: () {
                // Dismiss alert
              },
            ),
          ],
        ),
      ),
    );
  }

  Color _getSeverityColor(String severity) {
    switch (severity) {
      case 'high': return Colors.red;
      case 'medium': return Colors.orange;
      default: return Colors.yellow;
    }
  }
}
```

## API Endpoints

```json
GET /api/v1/admin/fraud/alerts
→ [
  {
    "id": "alert_123",
    "entityType": "ride",
    "entityId": "ride_456",
    "reason": "unusually_high_fare",
    "severity": "high",
    "status": "pending",
    "createdAt": "2025-11-24T10:00:00Z"
  }
]

POST /api/v1/admin/fraud/alerts/:id/review
{
  "status": "reviewed",
  "notes": "Legitimate ride"
}
→ 200 OK
{
  "success": true
}

GET /api/v1/admin/fraud/rules
→ [
  {
    "id": "rule_123",
    "name": "High Fare Detection",
    "entityType": "ride",
    "severity": "high",
    "isActive": true
  }
]
```

## Next Steps

1. **Implement basic rules** in each microservice
2. **Create fraud alerts table** and logging mechanism
3. **Add admin UI** for reviewing alerts
4. **Set up notifications** for high-severity alerts
5. **Monitor and refine** rules based on real data

## Production Considerations

1. **Rate limiting**: Add rate limits to fraud check endpoints
2. **Performance**: Optimize fraud checks to not impact user experience
3. **False positives**: Implement review process for flagged activities
4. **ML integration**: Replace rules with ML models when ready
5. **Audit logging**: Log all fraud detection actions for compliance