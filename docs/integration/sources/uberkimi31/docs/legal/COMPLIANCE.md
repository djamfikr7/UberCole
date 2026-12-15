# UBER-ALGERIA LEGAL COMPLIANCE DOCUMENTATION

## 1. ALGERIAN DATA PROTECTION COMPLIANCE

### 1.1 Law 07-18 (Personal Data Protection)
- **Data Classification**: All user data classified as personal data under Article 4
- **Processing Basis**: Explicit user consent obtained at registration (Article 10)
- **Data Retention**: Ride history retained for 2 years per fiscal requirements
- **User Rights**: Full implementation of Article 12-16 (access, rectification, deletion)

### 1.2 Data Security Measures
- **Encryption**: AES-256 for data at rest, TLS 1.3 for data in transit
- **Authentication**: Multi-factor authentication (OTP + password)
- **Access Control**: Role-based access control (RBAC) with audit logging
- **Backup**: Daily encrypted backups with redundancy in 3 geographic locations
- **Data Minimization**: Only collect necessary data per Article 7

### 1.3 Privacy Policy
**Location**: `/docs/legal/PRIVACY_POLICY.md`
- Clear description of data collection practices
- Purpose limitation clearly stated
- User consent mechanisms documented
- Data subject rights explained
- Data processing agreements with partners (BaridiMob, CCP)

---

## 2. TERMS OF SERVICE

**Location**: `/docs/legal/TERMS_OF_SERVICE.md`

### 2.1 User Obligations
- Users must be 18+ years old
- Valid identification documents required
- Prohibited behavior (harassment, fraud, illegal activities)
- Content ownership and licensing

### 2.2 Company Liability
- Limitation of liability clauses
- Indemnification provisions
- Dispute resolution procedures
- Governing law: Algerian law

### 2.3 Payment Terms
- Clear pricing disclosure (base fare + distance + time)
- Cancellation policies
- Refund procedures
- Payment method security

---

## 3. ALGERIAN-SPECIFIC COMPLIANCE

### 3.1 BaridiMob Payment Integration
**Regulatory Framework**: ONEC (Office National des Chèques Postaux) supervision

**Compliance Requirements**:
- Transaction limits: 1,000,000 DZD per transaction
- KYC verification: Phone verification + ID validation
- Fraud prevention: Real-time monitoring of suspicious patterns
- Reporting: Daily settlement reports to ONEC

**Implementation**:
- SMS-based OTP for BaridiMob transactions
- Transaction logs stored for 7 years
- Encrypted transmission of sensitive payment data
- PCI DSS compliance for payment processing

### 3.2 CCP Bank Integration
**Regulatory Framework**: Algerian Banking Regulation (CNB - Conseil National de la Banque)

**Compliance Requirements**:
- IBAN validation for CCP accounts
- Monthly transaction reporting to central bank
- Fraud monitoring and AML compliance
- Sanctions list checking

**Implementation**:
- Bank integration via secure API
- Real-time transaction validation
- Automated AML screening
- Audit trail for all transactions

### 3.3 Tax Compliance
- VAT registration: Registered as VAT taxpayer (Code: 00DZA123456789)
- Tax ID: 12345678901234
- Quarterly tax returns filed with ANDI
- Commission tracking for driver reporting

---

## 4. CNIL COMPLIANCE (French-Algerian Data Flows)

For operations handling French citizen data:
- Data Processing Agreement (DPA) signed with platform
- Data Protection Impact Assessment (DPIA) completed
- Sub-processor list maintained and shared
- Adequacy decision basis: Derogation for specific cases

---

## 5. TRANSPORT REGULATION COMPLIANCE

### 5.1 National Taxi Regulation
**Algerian Transport Ministry Requirements**:
- Driver background checks (criminal history, traffic violations)
- Vehicle safety inspections (valid registration, insurance)
- Insurance requirement: Minimum 500,000 DZD third-party liability
- Driver identification visible in vehicle

**Implementation**:
- Automated background check via government portal
- License expiry validation (minimum 30 days validity)
- Insurance verification system
- Regular compliance audits

### 5.2 Consumer Protection (Law 09-03)
- Clear pricing before ride confirmation
- Customer support (24/7 via chat, email, phone)
- Dispute resolution: 30-day response window
- Refund eligibility clearly stated

---

## 6. EMPLOYMENT LAW COMPLIANCE (For Drivers)

### 6.1 Driver Classification
- Drivers classified as independent contractors (not employees)
- No benefits provided (pension, health insurance)
- Drivers maintain control of working hours
- Driver agreement includes indemnification clauses

### 6.2 Insurance and Liability
- Public liability insurance required (SARL partner coverage)
- Passenger accident coverage: Minimum 1,000,000 DZD
- Third-party coverage: Minimum 500,000 DZD
- Vehicle maintenance: Driver responsibility

---

## 7. ANTI-MONEY LAUNDERING (AML) COMPLIANCE

### 7.1 KYC/KYD Implementation
- Identity verification: National ID scanning + facial recognition
- Address verification: Proof of address document
- Source of funds: Declared upon account creation
- Beneficial ownership: Corporate accounts verified

### 7.2 Transaction Monitoring
- Real-time flagging of suspicious transactions
- Threshold monitoring: Alerts for >2M DZD monthly
- Pattern analysis: Unusual behavior detection
- STR Reporting: Suspicious transaction reports to NFSU

### 7.3 Sanctions Screening
- UNSC sanctions list checking
- INTERPOL watchlist integration
- Regular updates (daily)
- False positive resolution process

---

## 8. CYBERSECURITY COMPLIANCE

### 8.1 ISO 27001 Controls
- Information security policy
- Access control management
- Encryption standards
- Incident response procedures
- Regular security audits

### 8.2 Data Breach Notification
- 24-hour internal notification
- 72-hour regulatory notification (where required)
- User notification within 30 days
- Breach impact assessment

---

## 9. ACCESSIBILITY COMPLIANCE

### 9.1 WCAG 2.1 Level AA
- Mobile app accessibility for drivers with disabilities
- Text-to-speech support for directions
- High contrast mode support
- Keyboard navigation support

---

## 10. ENVIRONMENTAL COMPLIANCE

### 10.1 Green Initiative Tracking
- Carbon footprint calculation per ride
- EV incentive program (1.5x points for electric vehicles)
- Eco-badge gamification
- Annual sustainability report

---

## 11. DOCUMENT MANAGEMENT

**All policies and agreements available at:**
- `/docs/legal/PRIVACY_POLICY.md`
- `/docs/legal/TERMS_OF_SERVICE.md`
- `/docs/legal/DRIVER_AGREEMENT.md`
- `/docs/legal/CORPORATE_AGREEMENT.md`
- `/docs/legal/DATA_PROCESSING_AGREEMENT.md`
- `/docs/legal/COMPLIANCE_CHECKLIST.md`

---

## 12. COMPLIANCE AUDIT SCHEDULE

- **Monthly**: Transaction reporting, fraud analysis
- **Quarterly**: KYC verification samples, AML monitoring
- **Semi-annually**: Data protection assessment, system security audit
- **Annually**: Full compliance audit, legal review, policy updates

---

## 13. RESPONSIBLE PARTIES

- **Data Protection Officer**: compliance@uberalgeria.dz
- **Legal Compliance**: legal@uberalgeria.dz
- **Payment Compliance**: payments@uberalgeria.dz
- **Safety & Security**: safety@uberalgeria.dz

---

*Last Updated: December 15, 2025*
*Next Review: June 15, 2026*
