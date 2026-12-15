# Uber Clone Platform Development Specification

## BMA + Neomorphic Design Implementation Guide

**Document Version**: 6.0  
**Methodology**: BMA (Business Model Analysis) with Neomorphic Design System  
**Last Updated**: March 2026  
**Maintenance Team**: Technical Architecture Group  

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [BMA Framework Overview](#2-bma-framework-overview)
3. [Neomorphic Design System](#3-neomorphic-design-system)
4. [Competitive Analysis & Market Research](#4-competitive-analysis--market-research)
5. [Frontend-Backend Architecture Alignment](#5-frontend-backend-architecture-alignment)
6. [Phase 0: Project Foundation & Business Model](#phase-0-project-foundation--business-model)
7. [Phase 1: Architecture & Infrastructure](#phase-1-architecture--infrastructure)
8. [Phase 2: Core Backend Services](#phase-2-core-backend-services)
9. [Phase 3: Frontend Development with Neomorphic UI](#phase-3-frontend-development-with-neomorphic-ui)
10. [Phase 4: Integration & Testing](#phase-4-integration--testing)
11. [Phase 5: Payment Gateway Integration](#phase-5-payment-gateway-integration)
12. [Phase 6: Deployment & Production](#phase-6-deployment--production)
13. [Phase 7: User Acceptance Testing & Market Validation](#phase-7-user-acceptance-testing--market-validation)
14. [Cost Optimization Matrix](#cost-optimization-matrix)
15. [Technical Specifications](#technical-specifications)
16. [Security Implementation](#security-implementation)
17. [Testing Protocols](#testing-protocols)
18. [Competitive Advantages & Market Positioning](#competitive-advantages--market-positioning)

---

## 1. Executive Summary

This document provides a comprehensive BMA-based development specification for building a production-ready Uber clone ride-hailing platform with neomorphic UI design. The methodology integrates business model analysis with competitive market positioning and a distinctive design language.

### Core Strategic Pillars

- **Business Model Analysis (BMA)**: Defining monetization strategies, user journeys, competitive positioning, and market differentiation
- **Neomorphic Design System**: Implementing soft UI with extruded elements, subtle shadows, and tactile feedback
- **Architecture Alignment**: Ensuring strict synchronization between frontend interfaces and backend services
- **Competitive Intelligence**: Researching existing platforms to identify gaps and opportunities
- **Comprehensive Validation**: Testing through unit, integration, and user acceptance testing phases

### Key Strategic Decisions

| Aspect | Decision | Rationale |
|--------|----------|-----------|
| **Payment Strategy** | Development bypass, production enablement | Enables rapid prototyping without payment integration complexity |
| **Infrastructure** | 100% local development | Zero cloud costs during development |
| **Frontend Theme** | Neomorphic design system | Distinctive soft UI with depth and tactile feel |
| **Design Approach** | Soft shadows with extruded elements | Modern, accessible, premium user experience |
| **Market Strategy** | Competitive gap analysis | Identify and address underserved market segments |

---

## 2. BMA Framework Overview

### 2.1 Framework Structure

```
BMA Framework - Business Model Analysis
├── Business Analysis
│   ├── Market Research & Competitive Intelligence
│   ├── User Personas & Journey Mapping
│   ├── Monetization Strategy & Revenue Models
│   ├── Competitive Gap Analysis
│   └── Value Proposition Development
│
├── Model Architecture
│   ├── System Design (Microservices)
│   ├── Database Schema Design
│   ├── API Contract Design
│   ├── Frontend-Backend Synchronization
│   └── Neomorphic UI Architecture
│
└── Analysis & Validation
    ├── Sequential Phase Implementation
    ├── Unit & Integration Testing
    ├── User Acceptance Testing (UAT)
    ├── Market Validation & Positioning
    └── Competitive Advantage Implementation
```

### 2.2 Neomorphic Design Philosophy

Neomorphic design creates a soft, extruded UI with subtle shadows that give the impression of elements pushing through the surface. This design language combines:

- **Extruded Elements**: Buttons and cards that appear to rise from the background
- **Inset Elements**: Input fields and containers that appear pressed into the surface
- **Soft Shadows**: Dual light sources creating realistic depth
- **Monochromatic Palette**: Subtle color variations for depth perception
- **Tactile Feedback**: Visual cues that simulate physical interaction

### 2.3 Frontend-Backend Alignment Principles

**Data Model Synchronization**:
- Frontend TypeScript interfaces mirror backend database schemas
- API responses validated against frontend expectations
- Real-time updates synchronized across all layers

**User Experience Flow Consistency**:
- Frontend state management reflects backend business logic
- Error handling aligned between layers
- Loading states coordinated with API behavior

**Component Architecture**:
- Shared design tokens between frontend and backend documentation
- Consistent validation rules
- Unified authentication flows

### 2.4 Phase Dependency Graph

```
Phase 0 ──┬── Phase 1 ──┬── Phase 2 ──┬── Phase 3 ──┬── Phase 4 ──┬── Phase 5 ──┬── Phase 6 ──┬── Phase 7
          │             │             │             │             │             │             │
     Foundation    Infrastructure   Backend      Neomorphic   Integration   Payment      Deployment     UAT &
     & Business      Setup          Services     UI Design    & Testing    Gateway      & Launch    Market Validation
     Model &                                              & Competitive Analysis
     Market Research
```

### 2.5 Development Philosophy

**Payment Gateway Strategy**:
- **Development Phases (0-4)**: All payment flows bypass actual payment processing
- **Phase 5**: Payment gateway integration with sandbox/test environments
- **Phase 6**: Production payment gateway activation with full compliance

**Local-First Development**:
- All databases, caches, and services run locally via Docker Compose
- No cloud dependencies until Phase 6 deployment
- Full offline development capability

**Market-Driven Development**:
- Competitive analysis conducted in Phase 0
- Feature gaps identified and documented
- Market positioning validated through UAT in Phase 7
- Continuous competitive intelligence gathering

---

## 3. Neomorphic Design System

### 3.1 Design Principles

Neomorphic UI design creates a soft, extruded appearance where UI elements appear to emerge from or press into the background surface. This design system provides:

- **Depth Perception**: Dual shadow system creates realistic 3D depth
- **Tactile Sensation**: Elements feel touchable and interactive
- **Visual Hierarchy**: Subtle variations guide user attention
- **Accessibility**: High contrast ratios meet WCAG standards
- **Performance**: CSS-only effects with minimal JavaScript

### 3.2 Neomorphic Color System

```css
/* Neomorphic Color Palette */
:root {
  /* Base Background - Light Neumorphism */
  --bg-color: #e0e5ec;
  --bg-dark: #c8ccd4;
  --bg-light: #ffffff;
  
  /* Shadow Colors */
  --shadow-dark: rgba(163, 177, 198, 0.6);
  --shadow-light: rgba(255, 255, 255, 0.8);
  
  /* Accent Colors */
  --accent-primary: #667eea;
  --accent-secondary: #764ba2;
  --accent-success: #11998e;
  --accent-warning: #f7971e;
  --accent-danger: #cb2d3e;
  
  /* Text Colors */
  --text-primary: #2d3748;
  --text-secondary: #4a5568;
  --text-tertiary: #718096;
  
  /* Gradient Overlays */
  --gradient-primary: linear-gradient(145deg, #f0f4f8, #d1d9e6);
  --gradient-inset: linear-gradient(145deg, #d1d9e6, #f0f4f8);
}

/* Dark Neumorphism Variant */
[data-theme="dark"] {
  --bg-color: #1a1a2e;
  --bg-dark: #0f0f1a;
  --bg-light: #252540;
  
  --shadow-dark: rgba(0, 0, 0, 0.5);
  --shadow-light: rgba(255, 255, 255, 0.05);
  
  --text-primary: #f7fafc;
  --text-secondary: #e2e8f0;
  --text-tertiary: #cbd5e0;
}
```

### 3.3 Neomorphic Shadow System

```css
/* Neumorphic Shadow Mixins */

/* Extruded (Raised) Element */
.neu-raised {
  background: var(--bg-color);
  border-radius: 20px;
  box-shadow: 
    8px 8px 16px var(--shadow-dark),
    -8px -8px 16px var(--shadow-light);
  transition: all 0.3s ease;
}

.neu-raised:hover {
  box-shadow: 
    10px 10px 20px var(--shadow-dark),
    -10px -10px 20px var(--shadow-light);
  transform: translateY(-2px);
}

/* Inset (Pressed) Element */
.neu-inset {
  background: var(--bg-color);
  border-radius: 20px;
  box-shadow: 
    inset 8px 8px 16px var(--shadow-dark),
    inset -8px -8px 16px var(--shadow-light);
}

/* Concave (Sunken) Element */
.neu-concave {
  background: var(--bg-color);
  border-radius: 20px;
  box-shadow: 
    inset 4px 4px 8px var(--shadow-dark),
    inset -4px -4px 8px var(--shadow-light);
}

/* Flat (Subtle) Element */
.neu-flat {
  background: var(--bg-color);
  border-radius: 20px;
  box-shadow: 
    4px 4px 8px var(--shadow-dark),
    -4px -4px 8px var(--shadow-light);
}

/* Pressed State */
.neu-pressed {
  box-shadow: 
    inset 6px 6px 12px var(--shadow-dark),
    inset -6px -6px 12px var(--shadow-light);
  transform: scale(0.98);
}
```

### 3.4 Neomorphic Component Library

#### 3.4.1 Neomorphic Button

```typescript
// Neomorphic Button Component
import { motion } from 'framer-motion'
import { forwardRef } from 'react'

interface NeoButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'raised' | 'inset' | 'flat'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  icon?: React.ReactNode
}

export const NeoButton = forwardRef<HTMLButtonElement, NeoButtonProps>(
  ({ children, variant = 'raised', size = 'md', isLoading, icon, className = '', ...props }, ref) => {
    
    const sizeClasses = {
      sm: 'px-4 py-2 text-sm',
      md: 'px-6 py-3 text-base',
      lg: 'px-8 py-4 text-lg',
    }
    
    const variantClasses = {
      raised: 'shadow-neu-raised hover:shadow-neu-raised-lg active:shadow-neu-pressed',
      inset: 'shadow-neu-inset active:shadow-neu-pressed',
      flat: 'shadow-neu-flat active:shadow-neu-pressed',
    }
    
    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className={`
          ${sizeClasses[size]}
          ${variantClasses[variant]}
          rounded-2xl
          bg-neu-base
          font-semibold
          text-text-primary
          transition-all duration-300
          flex items-center justify-center gap-2
          disabled:opacity-50 disabled:cursor-not-allowed
          ${className}
        `}
        {...props}
      >
        {isLoading ? (
          <div className="w-5 h-5 border-2 border-text-tertiary border-t-text-primary rounded-full animate-spin" />
        ) : (
          <>
            {icon && <span className="text-lg">{icon}</span>}
            {children}
          </>
        )}
      </motion.button>
    )
  }
)
```

#### 3.4.2 Neomorphic Card

```typescript
// Neomorphic Card Component
interface NeoCardProps {
  children: React.ReactNode
  variant?: 'raised' | 'inset' | 'flat'
  className?: string
  padding?: 'none' | 'sm' | 'md' | 'lg'
  glow?: boolean
  glowColor?: string
}

export const NeoCard = ({ 
  children, 
  variant = 'raised', 
  className = '', 
  padding = 'md',
  glow = false,
  glowColor = 'rgba(102, 126, 234, 0.3)'
}: NeoCardProps) => {
  
  const paddingClasses = {
    none: '',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  }
  
  const variantClasses = {
    raised: 'shadow-neu-raised',
    inset: 'shadow-neu-inset',
    flat: 'shadow-neu-flat',
  }
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`
        rounded-3xl
        bg-neu-base
        ${variantClasses[variant]}
        ${paddingClasses[padding]}
        ${className}
      `}
      style={{
        boxShadow: glow 
          ? `0 0 40px ${glowColor}, ${variantClasses[variant] === 'raised' ? '8px 8px 16px var(--shadow-dark), -8px -8px 16px var(--shadow-light)' : ''}`
          : undefined,
      }}
    >
      {children}
    </motion.div>
  )
}
```

#### 3.4.3 Neomorphic Input

```typescript
// Neomorphic Input Component
interface NeoInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  icon?: React.ReactNode
}

export const NeoInput = forwardRef<HTMLInputElement, NeoInputProps>(
  ({ label, error, icon, className = '', ...props }, ref) => {
    return (
      <div className="space-y-3">
        {label && (
          <label className="block text-sm font-medium text-text-secondary px-1">
            {label}
          </label>
        )}
        
        <div className="relative">
          {/* Inset container for input */}
          <div className="shadow-neu-inset rounded-2xl p-1">
            <div className="relative">
              {/* Icon container - raised element */}
              {icon && (
                <div className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl shadow-neu-raised flex items-center justify-center bg-neu-base text-text-tertiary">
                  {icon}
                </div>
              )}
              
              <input
                ref={ref}
                className={`
                  w-full px-4 py-4 ${icon ? 'pl-16' : ''}
                  bg-neu-base
                  rounded-xl
                  text-text-primary
                  placeholder-text-tertiary
                  transition-all duration-300
                  focus:outline-none
                  ${error ? 'ring-2 ring-accent-danger' : ''}
                  ${className}
                `}
                {...props}
              />
            </div>
          </div>
          
          {/* Error message */}
          {error && (
            <p className="mt-2 text-sm text-accent-danger px-2">
              {error}
            </p>
          )}
        </div>
      </div>
    )
  }
)
```

#### 3.4.4 Neomorphic Toggle Switch

```typescript
// Neomorphic Toggle Switch
interface NeoToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  disabled?: boolean
}

export const NeoToggle = ({ checked, onChange, label, disabled = false }: NeoToggleProps) => {
  return (
    <label className="flex items-center gap-4 cursor-pointer">
      {/* Toggle track - inset */}
      <div 
        className={`
          relative w-16 h-8 rounded-full
          shadow-neu-inset
          bg-neu-base
          transition-all duration-300
          ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
        `}
        onClick={() => !disabled && onChange(!checked)}
      >
        {/* Toggle knob - raised */}
        <motion.div
          className={`
            absolute top-1 w-6 h-6 rounded-full
            shadow-neu-raised
            bg-neu-base
            flex items-center justify-center
          `}
          initial={false}
          animate={{
            x: checked ? 36 : 4,
            backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-color)',
          }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        >
          {checked && (
            <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" />
            </svg>
          )}
        </motion.div>
      </div>
      
      {label && (
        <span className="text-text-primary font-medium">{label}</span>
      )}
    </label>
  )
}
```

### 3.5 Neomorphic Animations

```typescript
// Neomorphic Animation Presets

export const neoAnimations = {
  // Press animation for buttons
  buttonPress: {
    whileTap: { scale: 0.98 },
    transition: { duration: 0.1 },
  },
  
  // Hover lift effect
  cardHover: {
    whileHover: { 
      y: -4,
      boxShadow: '12px 12px 24px var(--shadow-dark), -12px -12px 24px var(--shadow-light)',
    },
    transition: { duration: 0.3 },
  },
  
  // Fade in with scale
  fadeIn: {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    transition: { duration: 0.3 },
  },
  
  // Slide up entrance
  slideUp: {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, ease: 'easeOut' },
  },
}
```

### 3.6 Responsive Neomorphic Design

```css
/* Responsive Neumorphism */

/* Mobile - Reduced shadows for smaller screens */
@media (max-width: 640px) {
  .neu-raised {
    box-shadow: 
      4px 4px 8px var(--shadow-dark),
      -4px -4px 8px var(--shadow-light);
  }
  
  .neu-raised:hover {
    box-shadow: 
      6px 6px 12px var(--shadow-dark),
      -6px -6px 12px var(--shadow-light);
  }
  
  .neu-inset {
    box-shadow: 
      inset 4px 4px 8px var(--shadow-dark),
      inset -4px -4px 8px var(--shadow-light);
  }
}

/* Tablet */
@media (min-width: 641px) and (max-width: 1024px) {
  .neu-raised {
    box-shadow: 
      6px 6px 12px var(--shadow-dark),
      -6px -6px 12px var(--shadow-light);
  }
}

/* Desktop - Full shadow effects */
@media (min-width: 1025px) {
  .neu-raised {
    box-shadow: 
      8px 8px 16px var(--shadow-dark),
      -8px -8px 16px var(--shadow-light);
  }
}

/* Reduced motion preference */
@media (prefers-reduced-motion: reduce) {
  .neu-raised,
  .neu-inset,
  .neu-flat {
    transition: none;
  }
  
  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

---

## 4. Competitive Analysis & Market Research

### 4.1 Competitive Landscape Overview

#### 4.1.1 Major Competitors Analysis

**Ride-Hailing Market Leaders**:

1. **Uber**
   - **Strengths**: Global brand recognition, multi-service platform, robust infrastructure
   - **Weaknesses**: Complex pricing, driver disputes, regulatory challenges
   - **Market Share**: ~68% globally
   - **Key Features**: Uber Eats integration, Uber Rewards, Advanced matching algorithms

2. **Lyft**
   - **Strengths**: Strong US presence, driver-friendly policies, social responsibility
   - **Weaknesses**: Limited international presence, smaller market share
   - **Market Share**: ~30% in US
   - **Key Features**: Lyft Pink subscription, Scooter/Bike integration

3. **Bolt**
   - **Strengths**: Aggressive pricing, European market focus, lower commission rates
   - **Weaknesses**: Limited service offerings, smaller scale
   - **Market Share**: Growing in Europe/Africa
   - **Key Features**: Green Ride (eco-friendly), Express Ride

4. **Grab**
   - **Strengths**: Southeast Asia dominance, super-app model, financial services
   - **Weaknesses**: Regional concentration, regulatory complexity
   - **Market Share**: ~72% in SEA
   - **Key Features**: GrabPay, GrabFood, GrabMart, GrabExpress

5. **滴滴 (DiDi)**
   - **Strengths**: China dominance, massive data capabilities, diversified services
   - **Weaknesses**: Regulatory issues, international expansion challenges
   - **Market Share**: ~90% in China
   - **Key Features**: DiDi Finance, DiDi Delivery

#### 4.1.2 Food Delivery Platforms

1. **DoorDash**
   - **Strengths**: Large merchant network, strong US presence, DashPass subscription
   - **Weaknesses**: Complex merchant disputes, delivery time variability

2. **Uber Eats**
   - **Strengths**: Uber integration, global reach, diverse restaurant options
   - **Weaknesses**: Higher fees, delivery consistency issues

3. **Deliveroo**
   - **Strengths**: Premium restaurant partnerships, high-quality service
   - **Weaknesses**: Limited geographic coverage, higher pricing

4. **Instacart**
   - **Strengths**: Grocery focus, same-day delivery, subscription model
   - **Weaknesses**: Limited to North America, product availability issues

### 4.2 Competitive Gap Analysis Matrix

| Feature Category | Uber | Lyft | Bolt | Grab | DiDi | Our Platform | Gap |
|-----------------|------|------|------|------|------|--------------|-----|
| **Core Ride Booking** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | - |
| **Real-time Driver Tracking** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | - |
| **In-app Messaging** | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | + |
| **Scheduled Rides** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | - |
| **Pool/Rideshare** | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | + |
| **Premium/Luxury** | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | + |
| **Electric Vehicles** | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ✅ | + |
| **Carbon Offset Program** | ⚠️ | ⚠️ | ⚠️ | ❌ | ❌ | ✅ | + |
| **Driver Wellness** | ❌ | ⚠️ | ❌ | ❌ | ❌ | ✅ | + |
| **Transparent Pricing** | ⚠️ | ⚠️ | ✅ | ⚠️ | ⚠️ | ✅ | + |
| **Super App (Food, Delivery)** | ✅ | ❌ | ❌ | ✅ | ✅ | ⚠️ | - |
| **Subscription Model** | ⚠️ | ✅ | ❌ | ✅ | ✅ | ✅ | + |
| **Multi-stop Trips** | ⚠️ | ⚠️ | ❌ | ✅ | ✅ | ✅ | + |
| **Child Seats** | ⚠️ | ⚠️ | ❌ | ⚠️ | ❌ | ✅ | + |
| **Pet-friendly Rides** | ⚠️ | ⚠️ | ❌ | ❌ | ❌ | ✅ | + |
| **Corporate Accounts** | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ | - |
| **Driver Community** | ❌ | ⚠️ | ❌ | ⚠️ | ⚠️ | ✅ | + |
| **Real-time Safety Features** | ⚠️ | ⚠️ | ❌ | ✅ | ✅ | ✅ | + |
| **Women Safety Options** | ⚠️ | ⚠️ | ❌ | ✅ | ✅ | ✅ | + |
| **Accessible Vehicles** | ⚠️ | ⚠️ | ❌ | ⚠️ | ⚠️ | ✅ | + |

Legend: ✅ Full support, ⚠️ Partial/limited, ❌ No support

### 4.3 Identified Market Gaps

#### 4.3.1 Primary Gaps (High Impact, Low Competition)

1. **Driver Wellness & Support Programs**
   - **Gap**: No platform offers comprehensive driver wellness
   - **Opportunity**: Implement mental health resources, health insurance partnerships, financial planning tools
   - **Differentiation**: Position as the most driver-centric platform
   - **Implementation**: Phase 3 feature roadmap

2. **Environmental Sustainability**
   - **Gap**: Limited carbon-neutral options
   - **Opportunity**: Carbon offset program, EV priority matching, green ride surge
   - **Differentiation**: First-mover in eco-conscious ride-hailing
   - **Implementation**: Phase 3 feature roadmap

3. **Women Safety Features**
   - **Gap**: Inadequate gender-specific safety options
   - **Opportunity**: Women drivers for women passengers, SOS alternatives, ride verification
   - **Differentiation**: Industry-leading safety features
   - **Implementation**: Phase 2 backend, Phase 3 frontend

#### 4.3.2 Secondary Gaps (Medium Impact, Medium Competition)

4. **Transparent Dynamic Pricing**
   - **Gap**: Users confused by surge pricing
   - **Opportunity**: Clear breakdown of surge factors, price lock guarantees
   - **Differentiation**: Honest pricing model builds trust
   - **Implementation**: Phase 2 pricing service

5. **Subscription Bundles**
   - **Gap**: Complex loyalty programs
   - **Opportunity**: Simple subscription with rides, food delivery, grocery
   - **Differentiation**: All-in-one mobility subscription
   - **Implementation**: Phase 5 payment integration

6. **Multi-stop & Group Travel**
   - **Gap**: Limited support for complex trips
   - **Opportunity**: Add multiple stops, split fare for groups
   - **Differentiation**: Family and group travel optimized
   - **Implementation**: Phase 3 features

### 4.4 Market Research Methodology

#### 4.4.1 Research Framework

```
Market Research Process
├── 1. Data Collection
│   ├── Primary Research
│   │   ├── User Surveys (target: 500+ responses)
│   │   ├── Driver Interviews (target: 50+ interviews)
│   │   ├── Focus Groups (5 sessions, 8 participants each)
│   │   └── Competitor Mystery Shopping
│   │
│   └── Secondary Research
│       ├── Industry Reports (McKinsey, Deloitte, Statista)
│       ├── Academic Papers on Platform Economics
│       ├── Regulatory Filings & Compliance
│       └── Social Media Sentiment Analysis
│
├── 2. Analysis
│   ├── SWOT Analysis for Each Competitor
│   ├── Porter's Five Forces Analysis
│   ├── PESTLE Analysis for Target Markets
│   ├── User Needs Segmentation
│   └── Price Sensitivity Analysis
│
├── 3. Synthesis
│   ├── Gap Identification
│   ├── Opportunity Scoring (Impact × Feasibility)
│   ├── Feature Prioritization Matrix
│   └── Market Positioning Recommendations
│
└── 4. Validation
    ├── A/B Testing of Key Features
    ├── Pilot Programs
    └── UAT with Target Segments
```

#### 4.4.2 Target Market Segmentation

**Primary Segment: Urban Commuters (25-45)**
- Income: $50k-$150k annually
- Usage: Daily to weekly
- Primary needs: Reliability, time savings, convenience
- Key features: Scheduled rides, real-time tracking, fare comparison

**Secondary Segment: Young Professionals (18-30)**
- Income: $25k-$75k annually
- Usage: 2-5 times weekly
- Primary needs: Affordability, social features, mobile-first experience
- Key features: Split fare, pool rides, subscription plans

**Tertiary Segment: Business Travelers**
- Income: $75k+ annually
- Usage: 1-3 times weekly
- Primary needs: Premium service, expense management, reliability
- Key features: Corporate accounts, luxury vehicles, receipt management

### 4.5 Competitive Response Strategy

#### 4.5.1 Positioning Statement

"For urban commuters who value transparency and sustainability, our platform provides the most honest and eco-conscious ride-hailing experience through our neomorphic interface that emphasizes clarity and trust."

#### 4.5.2 Differentiation Strategy

1. **Design Differentiation**: Neomorphic UI creates distinctive, premium feel
2. **Safety Differentiation**: Industry-leading safety features for all genders
3. **Sustainability Differentiation**: Carbon-neutral option with transparent tracking
4. **Driver Differentiation**: Best-in-class driver support and wellness programs
5. **Pricing Differentiation**: Transparent pricing with no surprise fees

#### 4.5.3 Competitive Response Scenarios

**Scenario 1: Price War**
- Response: Value-based pricing with subscription alternatives
- Mitigation: Emphasize total cost (including fees) vs. base fare
- Advantage: Transparent pricing prevents confusion

**Scenario 2: Feature Copy**
- Response: Continuous innovation with unique safety features
- Mitigation: Build brand loyalty through community features
- Advantage: First-mover advantage in driver wellness

**Scenario 3: Regulatory Changes**
- Response: Proactive compliance with flexible architecture
- Mitigation: Modular design allows rapid adaptation
- Advantage: Modern tech stack enables quick pivots

---

## 5. Frontend-Backend Architecture Alignment

### 5.1 Data Model Synchronization

#### 5.1.1 Shared Type Definitions

```typescript
// Frontend Types (src/types/index.ts)
export interface User {
  id: string
  phoneNumber: string
  email?: string
  fullName: string
  profilePictureUrl?: string
  preferredLanguage: string
  preferredCurrency: string
  createdAt: Date
  updatedAt: Date
}

export interface Driver {
  id: string
  userId: string
  user: User
  licenseNumber: string
  vehicle: Vehicle
  rating: number
  totalTrips: number
  acceptanceRate: number
  onlineStatus: 'offline' | 'online' | 'busy'
  currentLocation?: GeoLocation
  verificationStatus: 'pending' | 'approved' | 'rejected'
}

export interface Trip {
  id: string
  riderId: string
  rider: User
  driverId?: string
  driver?: Driver
  pickup: Location
  dropoff: Location
  vehicleType: 'economy' | 'comfort' | 'premium' | 'suv'
  status: TripStatus
  pricing?: TripPricing
  requestedAt: Date
  confirmedAt?: Date
  startedAt?: Date
  completedAt?: Date
}

export type TripStatus = 
  | 'requested' 
  | 'confirmed' 
  | 'arrived' 
  | 'started' 
  | 'completed' 
  | 'cancelled'

export interface TripPricing {
  baseFare: number
  distanceFare: number
  timeFare: number
  surgeMultiplier: number
  discount: number
  total: number
  currency: string
}
```

#### 5.1.2 Backend Database Schema (PostgreSQL)

```sql
-- Matches Frontend User Type exactly
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    full_name VARCHAR(100) NOT NULL,
    profile_picture_url TEXT,
    preferred_language VARCHAR(10) DEFAULT 'en',
    preferred_currency VARCHAR(3) DEFAULT 'USD',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

-- Matches Frontend Driver Type
CREATE TABLE drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id),
    license_number VARCHAR(50) NOT NULL,
    rating DECIMAL(3, 2) DEFAULT 5.00,
    total_trips INTEGER DEFAULT 0,
    acceptance_rate DECIMAL(5, 2) DEFAULT 100.00,
    online_status VARCHAR(20) DEFAULT 'offline',
    current_latitude DECIMAL(10, 8),
    current_longitude DECIMAL(11, 8),
    verification_status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Matches Frontend Trip Type
CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rider_id UUID NOT NULL REFERENCES users(id),
    driver_id UUID REFERENCES drivers(id),
    pickup_address TEXT NOT NULL,
    pickup_latitude DECIMAL(10, 8) NOT NULL,
    pickup_longitude DECIMAL(11, 8) NOT NULL,
    dropoff_address TEXT NOT NULL,
    dropoff_latitude DECIMAL(10, 8) NOT NULL,
    dropoff_longitude DECIMAL(11, 8) NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'requested',
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP,
    started_at TIMESTAMP,
    completed_at TIMESTAMP
);
```

#### 5.1.3 API Response Transformation

```typescript
// Backend: Convert database model to API response
class TripService {
  async getTrip(tripId: string): Promise<TripDTO> {
    const trip = await this.tripRepo.findById(tripId)
    
    // Transform to match frontend type exactly
    return {
      id: trip.id,
      riderId: trip.rider_id,
      rider: {
        id: trip.rider.id,
        phoneNumber: trip.rider.phone_number,
        email: trip.rider.email,
        fullName: trip.rider.full_name,
        // ... other fields matching frontend User type
      },
      driverId: trip.driver_id,
      driver: trip.driver ? {
        id: trip.driver.id,
        userId: trip.driver.user_id,
        user: this.transformUser(trip.driver.user),
        // ... matching frontend Driver type
      } : undefined,
      pickup: {
        address: trip.pickup_address,
        latitude: trip.pickup_latitude,
        longitude: trip.pickup_longitude,
      },
      dropoff: {
        address: trip.dropoff_address,
        latitude: trip.dropoff_latitude,
        longitude: trip.dropoff_longitude,
      },
      vehicleType: trip.vehicle_type,
      status: trip.status,
      requestedAt: trip.requested_at,
      confirmedAt: trip.confirmed_at,
      // ... exact match to frontend Trip type
    }
  }
}
```

### 5.2 API Contract Consistency

#### 5.2.1 REST Endpoint Design

```yaml
# Consistent API contract across all endpoints
paths:
  /api/v1/trips:
    post:
      summary: Create a new trip
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateTripRequest'
      responses:
        '201':
          description: Trip created successfully
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/TripResponse'
        '400':
          $ref: '#/components/responses/ValidationError'
        '401':
          $ref: '#/components/responses/Unauthorized'

  /api/v1/trips/{tripId}:
    get:
      summary: Get trip details
      parameters:
        - name: tripId
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        '200':
          description: Trip details
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/TripResponse'
```

#### 5.2.2 Frontend API Client

```typescript
// Frontend: API client that expects exact backend contract
import axios, { AxiosInstance } from 'axios'

class ApiClient {
  private client: AxiosInstance
  
  constructor(baseURL: string) {
    this.client = axios.create({
      baseURL,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })
  }
  
  async createTrip(data: CreateTripRequest): Promise<Trip> {
    const response = await this.client.post<Trip>('/trips', data)
    // Response type matches frontend Trip interface exactly
    return response.data
  }
  
  async getTrip(tripId: string): Promise<Trip> {
    const response = await this.client.get<Trip>(`/trips/${tripId}`)
    return response.data
  }
  
  async updateTripStatus(tripId: string, status: TripStatus): Promise<Trip> {
    const response = await this.client.patch<Trip>(`/trips/${tripId}`, { status })
    return response.data
  }
}

// Type-safe API client instance
export const apiClient = new ApiClient(process.env.NEXT_PUBLIC_API_URL)
```

### 5.3 State Management Synchronization

#### 5.3.1 Backend State Machine

```go
// Backend: Trip state machine with business logic
type TripStateMachine struct {
    transitions map[TripStatus][]TripStatus
}

func NewTripStateMachine() *TripStateMachine {
    return &TripStateMachine{
        transitions: map[TripStatus][]TripStatus{
            REQUESTED: {CONFIRMED, CANCELLED},
            CONFIRMED: {ARRIVED, CANCELLED},
            ARRIVED: {STARTED, CANCELLED},
            STARTED: {COMPLETED},
            COMPLETED: {},
            CANCELLED: {},
        },
    }
}

func (sm *TripStateMachine) CanTransition(from, to TripStatus) bool {
    allowed, exists := sm.transitions[from]
    if !exists {
        return false
    }
    for _, status := range allowed {
        if status == to {
            return true
        }
    }
    return false
}
```

#### 5.3.2 Frontend State Management

```typescript
// Frontend: Trip state management (mirrors backend logic)
import { create } from 'zustand'

type TripStatus = 
  | 'requested' 
  | 'confirmed' 
  | 'arrived' 
  | 'started' 
  | 'completed' 
  | 'cancelled'

interface TripState {
    currentTrip: Trip | null
    tripHistory: Trip[]
    
    // State transitions (same as backend)
    requestTrip: (data: CreateTripRequest) => Promise<void>
    confirmTrip: (tripId: string, driverId: string) => Promise<void>
    cancelTrip: (tripId: string) => Promise<void>
    updateTripStatus: (tripId: string, status: TripStatus) => Promise<void>
}

export const useTripStore = create<TripState>((set, get) => ({
    currentTrip: null,
    tripHistory: [],
    
    requestTrip: async (data) => {
        // UI validation before API call
        if (!data.pickup || !data.dropoff) {
            throw new Error('Invalid trip data')
        }
        
        const trip = await apiClient.createTrip(data)
        set({ currentTrip: trip })
    },
    
    confirmTrip: async (tripId, driverId) => {
        const trip = await apiClient.confirmTrip(tripId, driverId)
        set({ currentTrip: trip })
    },
    
    cancelTrip: async (tripId) => {
        // Frontend checks current state
        const { currentTrip } = get()
        if (currentTrip && currentTrip.status === 'started') {
            throw new Error('Cannot cancel trip in progress')
        }
        
        const trip = await apiClient.cancelTrip(tripId)
        set({ currentTrip: null })
    },
    
    updateTripStatus: async (tripId, status) => {
        const trip = await apiClient.updateTripStatus(tripId, status)
        set({ currentTrip: trip })
    },
}))
```

### 5.4 Error Handling Alignment

#### 5.4.1 Backend Error Responses

```go
// Backend: Consistent error response format
type APIError struct {
    Code    string            `json:"code"`
    Message string            `json:"message"`
    Details map[string]string `json:"details,omitempty"`
}

type ErrorCodes struct {
    VALIDATION_ERROR    = "VALIDATION_ERROR"
    UNAUTHORIZED        = "UNAUTHORIZED"
    FORBIDDEN          = "FORBIDDEN"
    NOT_FOUND          = "NOT_FOUND"
    INVALID_STATE      = "INVALID_STATE_TRANSITION"
    INSUFFICIENT_FUNDS = "INSUFFICIENT_FUNDS"
}

// Example error responses
func (h *TripHandler) UpdateStatus(w http.ResponseWriter, r *http.Request) {
    tripId := r.PathValue("tripId")
    
    trip, err := h.tripService.GetTrip(tripId)
    if err != nil {
        respondError(w, http.StatusNotFound, &APIError{
            Code:    ErrorCodes.NOT_FOUND,
            Message: "Trip not found",
        })
        return
    }
    
    var req UpdateStatusRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        respondError(w, http.StatusBadRequest, &APIError{
            Code:    ErrorCodes.VALIDATION_ERROR,
            Message: "Invalid request body",
        })
        return
    }
    
    // Validate state transition
    if !h.stateMachine.CanTransition(trip.Status, req.Status) {
        respondError(w, http.StatusConflict, &APIError{
            Code:    ErrorCodes.INVALID_STATE,
            Message: fmt.Sprintf("Cannot transition from %s to %s", trip.Status, req.Status),
        })
        return
    }
}
```

#### 5.4.2 Frontend Error Handling

```typescript
// Frontend: Consistent error handling matching backend
import { useErrorStore } from '@/stores/error'

export class ApiError extends Error {
    code: string
    details?: Record<string, string>
    
    constructor(code: string, message: string, details?: Record<string, string>) {
        super(message)
        this.code = code
        this.details = details
    }
}

export const ErrorCodes = {
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    UNAUTHORIZED: 'UNAUTHORIZED',
    FORBIDDEN: 'FORBIDDEN',
    NOT_FOUND: 'NOT_FOUND',
    INVALID_STATE: 'INVALID_STATE_TRANSITION',
    INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
}

// API interceptor for error handling
apiClient.client.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response) {
            const { code, message, details } = error.response.data
            
            const apiError = new ApiError(code, message, details)
            
            // Global error handling
            const errorStore = useErrorStore()
            errorStore.setError(apiError)
            
            // Specific error handling
            switch (code) {
                case ErrorCodes.VALIDATION_ERROR:
                    // Handle validation errors
                    break
                case ErrorCodes.UNAUTHORIZED:
                    // Redirect to login
                    router.push('/login')
                    break
                case ErrorCodes.INVALID_STATE:
                    // Show state transition error
                    break
            }
        }
        
        return Promise.reject(error)
    }
)

// Usage in components
const cancelTrip = async (tripId: string) => {
    try {
        await tripStore.cancelTrip(tripId)
    } catch (error) {
        if (error instanceof ApiError) {
            if (error.code === ErrorCodes.INVALID_STATE) {
                toast.error('Cannot cancel trip in progress')
            }
        }
    }
}
```

---

# Progressive Feature Implementation

## Progressive Implementation Philosophy

Each feature follows a **"Simple First, Build Up"** approach. Never implement complex features in one attempt. Instead, start with the minimal viable functionality and progressively enhance it through defined stages.

### Core Principles

1. **Start Simple**: Begin with the most basic working version
2. **Validate Early**: Test each stage before adding complexity
3. **Build Incrementally**: Add one enhancement at a time
4. **Refactor Often**: Improve code structure while maintaining functionality
5. **Never Break**: Each stage must work before proceeding to the next

---

## Feature Implementation Stages

### Stage 1: Minimal Viable Feature (MVF)

**Objective**: Implement the absolute minimum that delivers core value

**Characteristics**:
- Single responsibility
- Basic error handling
- No advanced features
- Hardcoded values acceptable
- Simple data structures

**Example - User Registration**:

```
Stage 1 (MVF):
✅ Accept phone number
✅ Create user record
✅ Return success message
❌ No validation (yet)
❌ No duplicate checking
❌ No error messages
```

**Implementation**:

```typescript
// STAGE 1: Minimal Viable Feature
// File: src/services/user/user.service.ts

export class UserService {
  async createUser(phoneNumber: string): Promise<User> {
    // Simple implementation - just create
    const user = {
      id: generateId(),
      phoneNumber: phoneNumber,
      createdAt: new Date()
    }
    
    await this.db.insert('users').values(user)
    return user
  }
}
```

**Validation Checklist**:

- [ ] Feature executes without errors
- [ ] Core data is persisted
- [ ] Basic response is returned
- [ ] Unit tests pass for happy path
- [ ] Integration works with database

**Gate Criteria**: Feature works in isolation with basic data flow

---

### Stage 2: Input Validation

**Objective**: Add proper input validation and error handling

**Add**:
- Required field validation
- Format validation (phone, email)
- Length constraints
- Type checking

**Enhance**:

```typescript
// STAGE 2: Add Validation
// File: src/services/user/user.service.ts

export class UserService {
  async createUser(data: CreateUserInput): Promise<User> {
    // Validation - Stage 2
    if (!data.phoneNumber) {
      throw new ValidationError('Phone number is required')
    }
    
    if (!this.isValidPhoneFormat(data.phoneNumber)) {
      throw new ValidationError('Invalid phone number format')
    }
    
    if (data.phoneNumber.length < 10) {
      throw new ValidationError('Phone number too short')
    }
    
    // Create user - Stage 1 logic
    const user = {
      id: generateId(),
      phoneNumber: data.phoneNumber,
      createdAt: new Date()
    }
    
    await this.db.insert('users').values(user)
    return user
  }
}
```

**Validation Checklist**:

- [ ] All validation rules enforced
- [ ] Proper error messages returned
- [ ] Edge cases handled (null, empty, invalid)
- [ ] Validation unit tests added
- [ ] Negative test cases pass

**Gate Criteria**: All invalid inputs rejected with clear messages

---

### Stage 3: Business Rules

**Objective**: Implement business logic and constraints

**Add**:
- Duplicate detection
- Business constraints
- State management
- Workflow logic

**Enhance**:

```typescript
// STAGE 3: Add Business Rules
// File: src/services/user/user.service.ts

export class UserService {
  async createUser(data: CreateUserInput): Promise<User> {
    // Stage 2 validation
    this.validateInput(data)
    
    // Stage 3: Business rules
    const existingUser = await this.db.query.users.findFirst({
      where: eq(users.phoneNumber, data.phoneNumber)
    })
    
    if (existingUser) {
      throw new ConflictError('Phone number already registered')
    }
    
    // Check business constraints
    if (data.email) {
      const existingEmail = await this.db.query.users.findFirst({
        where: eq(users.email, data.email)
      })
      
      if (existingEmail) {
        throw new ConflictError('Email already in use')
      }
    }
    
    // Create user
    const user = await this.createUserRecord(data)
    return user
  }
}
```

**Validation Checklist**:

- [ ] Duplicate detection working
- [ ] Business constraints enforced
- [ ] Proper error types thrown
- [ ] Business logic unit tests added
- [ ] All edge cases covered

**Gate Criteria**: Business rules validated and tested

---

### Stage 4: Integration Points

**Objective**: Connect with other services and external systems

**Add**:
- Service communication
- External API calls
- Cache integration
- Event publishing

**Enhance**:

```typescript
// STAGE 4: Add Integration
// File: src/services/user/user.service.ts

export class UserService {
  constructor(
    private db: Database,
    private cache: Redis,
    private events: EventEmitter
  ) {}
  
  async createUser(data: CreateUserInput): Promise<User> {
    // Stage 2 validation
    // Stage 3 business rules
    this.validateInput(data)
    await this.checkBusinessConstraints(data)
    
    // Create user
    const user = await this.createUserRecord(data)
    
    // Stage 4: Integration
    // Cache user for quick lookups
    await this.cache.setex(
      `user:${user.id}`,
      3600,
      JSON.stringify(user)
    )
    
    // Publish user created event
    await this.events.emit('user:created', {
      userId: user.id,
      phoneNumber: user.phoneNumber,
      timestamp: new Date()
    })
    
    return user
  }
}
```

**Validation Checklist**:

- [ ] Cache integration working
- [ ] Events published correctly
- [ ] External services called properly
- [ ] Integration tests added
- [ ] Error handling for external failures

**Gate Criteria**: All integration points validated

---

### Stage 5: Optimization

**Objective**: Improve performance and efficiency

**Add**:
- Query optimization
- Caching strategies
- Batch operations
- Connection pooling

**Enhance**:

```typescript
// STAGE 5: Optimization
// File: src/services/user/user.service.ts

export class UserService {
  private userCache = new Map<string, User>()
  private cacheExpiry = new Map<string, number>()
  
  async createUser(data: CreateUserInput): Promise<User> {
    // Previous stages...
    this.validateInput(data)
    await this.checkBusinessConstraints(data)
    const user = await this.createUserRecord(data)
    
    // Stage 5: Optimization
    // In-memory cache for hot data
    this.userCache.set(user.id, user)
    this.cacheExpiry.set(user.id, Date.now() + 300000) // 5 min TTL
    
    // Publish event
    await this.events.emit('user:created', { userId: user.id })
    
    return user
  }
  
  async getUser(id: string): Promise<User | null> {
    // Check memory cache first
    if (this.userCache.has(id)) {
      const expiry = this.cacheExpiry.get(id)
      if (expiry && Date.now() < expiry) {
        return this.userCache.get(id)!
      }
      // Expired - remove
      this.userCache.delete(id)
      this.cacheExpiry.delete(id)
    }
    
    // Fallback to database
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, id)
    })
    
    if (user) {
      this.userCache.set(user.id, user)
      this.cacheExpiry.set(user.id, Date.now() + 300000)
    }
    
    return user || null
  }
}
```

**Validation Checklist**:

- [ ] Performance improved measurably
- [ ] Caching working correctly
- [ ] No memory leaks
- [ ] Load tests pass
- [ ] Performance benchmarks met

**Gate Criteria**: Performance targets achieved

---

### Stage 6: Security Hardening

**Objective**: Ensure security and compliance

**Add**:
- Input sanitization
- Rate limiting
- Authentication checks
- Audit logging

**Enhance**:

```typescript
// STAGE 6: Security Hardening
// File: src/services/user/user.service.ts

export class UserService {
  constructor(
    private db: Database,
    private cache: Redis,
    private events: EventEmitter,
    private security: SecurityService
  ) {}
  
  async createUser(data: CreateUserInput): Promise<User> {
    // Stage 2-5 logic...
    this.validateInput(data)
    await this.checkBusinessConstraints(data)
    
    // Stage 6: Security
    // Sanitize all inputs
    const sanitizedData = this.security.sanitizeInputs(data)
    
    // Check rate limit
    await this.security.checkRateLimit('createUser', data.phoneNumber)
    
    // Log for audit
    await this.security.logAction('user:create', {
      phoneNumber: sanitizedData.phoneNumber,
      ip: sanitizedData.ip,
      timestamp: new Date()
    })
    
    const user = await this.createUserRecord(sanitizedData)
    
    // Invalidate cache & emit events
    await this.invalidateRelatedCache(user.id)
    await this.events.emit('user:created', { userId: user.id })
    
    return user
  }
}
```

**Validation Checklist**:

- [ ] Security scan passed
- [ ] Rate limiting working
- [ ] Audit logs complete
- [ ] No injection vulnerabilities
- [ ] Authentication enforced

**Gate Criteria**: Security validation complete

---

### Stage 7: Polish & Documentation

**Objective**: Final improvements and documentation

**Add**:
- Comprehensive documentation
- Example usage
- Error code reference
- API documentation
- Runbook entries

**Final Implementation**:

```typescript
// STAGE 7: Polish & Documentation
// File: src/services/user/user.service.ts

/**
 * User Service - Handles user registration and management
 * 
 * Features:
 * - Phone-based registration
 * - Input validation
 * - Duplicate detection
 * - Rate limiting
 * - Audit logging
 * - Caching for performance
 * 
 * @example
 * ```typescript
 * const userService = new UserService(db, cache, events, security)
 * 
 * // Create user
 * const user = await userService.createUser({
 *   phoneNumber: '+15551234567',
 *   email: 'user@example.com'
 * })
 * 
 * console.log(`Created user: ${user.id}`)
 * ```
 * 
 * @throws {ValidationError} Invalid input data
 * @throws {ConflictError} Phone/email already registered
 * @throws {RateLimitError} Too many requests
 * 
 * @see UserRepository for database operations
 * @see AuthService for authentication flows
 */
export class UserService {
  // Full implementation with all stages
  // See previous stages for details
}
```

**Validation Checklist**:

- [ ] JSDoc comments complete
- [ ] README updated
- [ ] API docs generated
- [ ] Examples provided
- [ ] Error codes documented

**Gate Criteria**: Documentation complete and accurate

---

## Feature Implementation Summary

### Stage Overview Table

| Stage | Focus | Complexity | Risk | Time |
|-------|-------|-----------|------|------|
| Stage 1 | Minimal Viable | Low | Low | 20% |
| Stage 2 | Validation | Low | Low | 15% |
| Stage 3 | Business Rules | Medium | Medium | 20% |
| Stage 4 | Integration | Medium | Medium | 15% |
| Stage 5 | Optimization | Medium | Medium | 10% |
| Stage 6 | Security | High | High | 10% |
| Stage 7 | Documentation | Low | Low | 10% |

### Stage Gate Criteria

Each stage requires:

```
✅ Implementation complete
✅ Unit tests written and passing
✅ Code reviewed
✅ No critical errors
✅ Documentation updated
⬜ Ready to proceed to next stage
```

### Example Feature Progression

#### User Registration Feature

```
Stage 1: Create user with phone (10 min)
    ↓ Pass gate
Stage 2: Add validation (15 min)
    ↓ Pass gate
Stage 3: Add duplicate check (20 min)
    ↓ Pass gate
Stage 4: Add cache & events (15 min)
    ↓ Pass gate
Stage 5: Optimize queries (10 min)
    ↓ Pass gate
Stage 6: Add rate limiting (10 min)
    ↓ Pass gate
Stage 7: Document (10 min)
    ↓ Pass gate
    
TOTAL: 90 minutes per feature
```

#### Trip Booking Feature

```
Stage 1: Create trip record (15 min)
    ↓ Pass gate
Stage 2: Validate inputs (20 min)
    ↓ Pass gate
Stage 3: State machine (30 min)
    ↓ Pass gate
Stage 4: Driver assignment (20 min)
    ↓ Pass gate
Stage 5: Location updates (15 min)
    ↓ Pass gate
Stage 6: Security checks (15 min)
    ↓ Pass gate
Stage 7: Document (15 min)
    ↓ Pass gate
    
TOTAL: 130 minutes per feature
```

---

## Progressive Implementation Checklist

### For Each Feature:

#### Before Starting
- [ ] Break feature into 7 stages
- [ ] Estimate time for each stage
- [ ] Define acceptance criteria for each stage
- [ ] Identify dependencies

#### During Implementation
- [ ] Implement one stage at a time
- [ ] Write tests before implementing
- [ ] Run tests after each stage
- [ ] Check for regressions
- [ ] Update documentation

#### After Each Stage
- [ ] All tests passing
- [ ] Code reviewed
- [ ] No critical issues
- [ ] Documentation updated
- [ ] Ready for next stage

#### After Completing All Stages
- [ ] Full feature working end-to-end
- [ ] All 7 stages validated
- [ ] Performance benchmarks met
- [ ] Security scan passed
- [ ] Documentation complete
- [ ] Team review complete

---

## Anti-Patterns to Avoid

### ❌ Don't Do This

```typescript
// ANTI-PATTERN: Trying to do everything at once

async createUser(data: any): Promise<User> {
  // Trying to implement everything in one go
  // Validation, business rules, caching, events, security
  // Rate limiting, optimization, documentation
  // All mixed together = chaos
  
  if (!data.phoneNumber) throw new Error()
  if (data.phoneNumber.length < 10) throw new Error()
  if (!data.phoneNumber.match(/^\+/)) throw new Error()
  
  const existing = await db.query(...)
  if (existing) throw new Error()
  
  const user = await db.insert(...)
  await cache.set(...)
  await events.emit(...)
  await security.log(...)
  await security.rateLimit(...)
  await this.optimize(...)
  await this.document(...)
  
  return user
}
```

### ✅ Do This Instead

```typescript
// CORRECT: Progressive implementation

// Stage 1: Minimal feature
async createUser(phoneNumber: string): Promise<User> {
  return this.db.insert('users').values({ phoneNumber })
}

// Stage 2: Add validation
async createUser(data: CreateUserInput): Promise<User> {
  this.validateInput(data)
  return this.db.insert('users').values({ phoneNumber: data.phoneNumber })
}

// Stage 3: Add business rules
async createUser(data: CreateUserInput): Promise<User> {
  this.validateInput(data)
  await this.checkDuplicate(data)
  return this.db.insert('users').values({ phoneNumber: data.phoneNumber })
}

// Stage 4: Add integrations
async createUser(data: CreateUserInput): Promise<User> {
  this.validateInput(data)
  await this.checkDuplicate(data)
  const user = await this.db.insert('users').values({ phoneNumber: data.phoneNumber })
  await this.cacheUser(user)
  await this.publishEvent('user:created', user)
  return user
}

// Continue stages 5-7 similarly...
```

---

## Best Practices for Progressive Implementation

1. **Commit After Each Stage**
   ```bash
   git commit -m "Stage 1: Minimal user creation"
   git commit -m "Stage 2: Added validation"
   git commit -m "Stage 3: Added business rules"
   ```

2. **Create Feature Branches**
   ```bash
   git checkout -b feature/user-registration-stage-1
   # Complete stage 1
   # Merge to main
   
   git checkout -b feature/user-registration-stage-2
   # Complete stage 2
   # Merge to main
   ```

3. **Tag Stage Completions**
   ```bash
   git tag -a stage1-complete -m "User registration stage 1 done"
   git tag -a stage2-complete -m "User registration stage 2 done"
   ```

4. **Update Progress Tracking**
   ```markdown
   ## User Registration Progress
   
   - [x] Stage 1: Minimal feature
   - [x] Stage 2: Validation
   - [x] Stage 3: Business rules
   - [ ] Stage 4: Integration
   - [ ] Stage 5: Optimization
   - [ ] Stage 6: Security
   - [ ] Stage 7: Documentation
   ```

5. **Run Full Test Suite Before Proceeding**
   ```bash
   npm run test          # All unit tests
   npm run test:e2e      # End-to-end tests
   npm run test:coverage  # Coverage report
   ```

---

## Summary

Progressive implementation ensures:

✅ **Lower Risk**: Small, manageable changes  
✅ **Better Quality**: Each stage validated thoroughly  
✅ **Easier Debugging**: Issues identified quickly  
✅ **Cleaner Code**: Refactored at each stage  
✅ **Better Testing**: Tests written incrementally  
✅ **Clear Progress**: Visible milestones  
✅ **Team Alignment**: Shared understanding of progress  

**Key Rule**: Never skip stages. Never combine stages. Complete each stage fully before proceeding.

---

# Test-Driven Development (TDD) Methodology

## TDD Overview

Test-Driven Development is a disciplined approach where tests are written **before** implementing functionality. Each feature follows a strict **Red-Green-Refactor** cycle ensuring high code quality, comprehensive coverage, and maintainable architecture.

### TDD Core Principles

1. **Red**: Write a failing test that defines expected behavior
2. **Green**: Write minimal code to make the test pass
3. **Refactor**: Improve code quality while keeping tests green

### TDD Benefits for This Project

- **High Coverage**: Every feature has tests from day one
- **Regression Safety**: Refactoring is risk-free
- **Living Documentation**: Tests serve as executable specifications
- **Design Clarity**: Forces clean API design
- **Confidence**: All features validated continuously

### Testing Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Unit Testing** | Jest + React Testing Library | Component and logic testing |
| **Integration Testing** | Supertest + Testcontainers | API contract testing |
| **E2E Testing** | Playwright | Full flow validation |
| **Mutation Testing** | Stryker | Test quality verification |
| **Coverage** | Istanbul/NYC | Code coverage analysis |
| **Mocking** | Jest Mocks + MSW | API simulation |

---

## TDD Phase 1: Test Framework & Core Utilities

### Phase 1 Objectives

**Duration**: 1 week  
**Objective**: Establish testing infrastructure, utilities, and foundational test patterns  
**Deliverables**: Working test framework, helper utilities, example tests

### Phase 1.1: Test Configuration Setup

#### RED Phase - Write Failing Tests First

```typescript
// __tests__/setup.test.ts

describe('Test Environment Setup', () => {
  describe('Database Connection', () => {
    it('should establish connection to test database', async () => {
      const connection = await createTestDatabase()
      expect(connection).toBeDefined()
      expect(connection.isConnected).toBe(true)
    })

    it('should rollback transactions after each test', async () => {
      const connection = await createTestDatabase()
      
      await connection.transaction(async (trx) => {
        await trx.insert({ name: 'Test' }).into('test_table')
        throw new Error('Rollback test')
      })
      
      const result = await connection('test_table').select('*')
      expect(result).toHaveLength(0) // Should be rolled back
    })

    it('should seed test data before each test', async () => {
      const seededData = await getTestData('users')
      expect(seededData).toBeDefined()
      expect(seededData.length).toBeGreaterThan(0)
    })

    it('should clean up all data after each test', async () => {
      await createTestRecord('trips', testTripData)
      
      await cleanupTestDatabase()
      
      const remaining = await queryAll('trips')
      expect(remaining).toHaveLength(0)
    })
  })

  describe('Test Utilities', () => {
    it('should generate unique test IDs', () => {
      const id1 = generateTestId()
      const id2 = generateTestId()
      expect(id1).not.toBe(id2)
      expect(id1).toMatch(/^test_[\w-]+$/)
    })

    it('should create mock users with valid data', () => {
      const mockUser = createMockUser()
      
      expect(mockUser).toHaveProperty('id')
      expect(mockUser).toHaveProperty('phoneNumber')
      expect(mockUser).toHaveProperty('email')
      expect(mockUser).toHaveProperty('fullName')
      expect(isValidPhone(mockUser.phoneNumber)).toBe(true)
      expect(isValidEmail(mockUser.email)).toBe(true)
    })

    it('should create mock drivers with vehicles', () => {
      const mockDriver = createMockDriver()
      
      expect(mockDriver).toHaveProperty('user')
      expect(mockDriver).toHaveProperty('vehicle')
      expect(mockDriver.vehicle).toHaveProperty('make')
      expect(mockDriver.vehicle).toHaveProperty('model')
      expect(mockDriver.vehicle).toHaveProperty('licensePlate')
    })

    it('should generate mock coordinates within valid range', () => {
      const location = createMockLocation()
      
      expect(location.latitude).toBeGreaterThanOrEqual(-90)
      expect(location.latitude).toBeLessThanOrEqual(90)
      expect(location.longitude).toBeGreaterThanOrEqual(-180)
      expect(location.longitude).toBeLessThanOrEqual(180)
    })
  })
})
```

#### GREEN Phase - Implement Minimal Code to Pass Tests

```typescript
// test/setup.ts

import { v4 as uuidv4 } from 'uuid'
import Database from 'better-sqlite3'

let db: Database.Database

export async function createTestDatabase() {
  db = new Database(':memory:')
  
  // Create schema
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      phone_number TEXT NOT NULL,
      email TEXT,
      full_name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  
  return {
    isConnected: true,
    transaction: async (fn: Function) => {
      const rollback = db.transaction(fn)
      try {
        await rollback()
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}

export async function getTestData(tableName: string) {
  return db.prepare(`SELECT * FROM ${tableName}`).all()
}

export async function cleanupTestDatabase() {
  const tables = db.prepare(`
    SELECT name FROM sqlite_master 
    WHERE type='table' AND name NOT LIKE 'sqlite_%'
  `).all()
  
  tables.forEach((table: any) => {
    db.exec(`DELETE FROM ${table.name}`)
  })
}

export function generateTestId() {
  return `test_${uuidv4().replace(/-/g, '').substring(0, 12)}`
}

export function createMockUser(overrides = {}) {
  return {
    id: generateTestId(),
    phoneNumber: `+1555${Math.floor(Math.random() * 10000000)}`,
    email: `test_${Date.now()}@example.com`,
    fullName: 'Test User',
    ...overrides
  }
}

export function createMockDriver(overrides = {}) {
  return {
    id: generateTestId(),
    user: createMockUser(),
    vehicle: {
      make: 'Toyota',
      model: 'Camry',
      licensePlate: `ABC${Math.floor(Math.random() * 1000)}`,
      ...overrides.vehicle
    },
    rating: 5.0,
    ...overrides
  }
}

export function createMockLocation(overrides = {}) {
  return {
    latitude: -90 + Math.random() * 180,
    longitude: -180 + Math.random() * 360,
    address: '123 Test Street',
    ...overrides
  }
}
```

### Phase 1.2: Assertion Utilities

#### RED Phase - Define Expected Behaviors

```typescript
// __tests__/assertions.test.ts

describe('Custom Assertions', () => {
  describe('Object Assertions', () => {
    it('should assert object contains specific properties', () => {
      const obj = { id: '1', name: 'Test' }
      
      expect(obj).toContainKeys(['id', 'name'])
      expect(obj).toContainKey('id')
    })

    it('should assert object matches schema', () => {
      const user = createMockUser()
      
      expect(user).toMatchSchema({
        id: expect.any(String),
        phoneNumber: expect.stringMatching(/^\+[\d]{10,}/),
        email: expect.stringContaining('@'),
        fullName: expect.any(String)
      })
    })

    it('should assert array contains items matching predicate', () => {
      const users = [createMockUser(), createMockUser()]
      
      expect(users).toContainItemMatching({ email: expect.stringContaining('test_') })
    })
  })

  describe('Date/Time Assertions', () => {
    it('should assert date is within range', () => {
      const now = new Date()
      const past = new Date(now.getTime() - 60000)
      const future = new Date(now.getTime() + 60000)
      
      expect(now).toBeWithinDateRange(past, future)
    })

    it('should assert timestamps are sequential', () => {
      const timestamps = [
        new Date('2024-01-01T10:00:00Z'),
        new Date('2024-01-01T10:01:00Z'),
        new Date('2024-01-01T10:02:00Z')
      ]
      
      expect(timestamps).toBeChronological()
    })
  })

  describe('Geographic Assertions', () => {
    it('should assert coordinates are valid', () => {
      const location = createMockLocation()
      
      expect(location.latitude).toBeValidLatitude()
      expect(location.longitude).toBeValidLongitude()
    })

    it('should assert distance calculation is correct', () => {
      const nyc = { latitude: 40.7128, longitude: -74.0060 }
      const london = { latitude: 51.5074, longitude: -0.1278 }
      
      const distance = calculateDistance(nyc, london)
      expect(distance).toBeApproximately(5570, 10) // km, within 10km
    })
  })
})
```

#### GREEN Phase - Implement Custom Matchers

```typescript
// test/matchers.ts

expect.extend({
  toContainKeys(received, keys) {
    const receivedKeys = Object.keys(received)
    const pass = keys.every(key => receivedKeys.includes(key))
    
    return {
      pass,
      message: () => `Expected object to contain keys: ${keys.join(', ')}`
    }
  },
  
  toContainKey(received, key) {
    const pass = key in received
    
    return {
      pass,
      message: () => `Expected object to contain key: ${key}`
    }
  },
  
  toContainItemMatching(received, predicate) {
    const match = received.find(item => 
      Object.entries(predicate).every(([key, matcher]) => 
        expect(item[key]).toMatchSnapshot(matcher)
      )
    )
    
    return {
      pass: !!match,
      message: () => `Expected array to contain item matching predicate`
    }
  },
  
  toBeWithinDateRange(received, start, end) {
    const pass = received >= start && received <= end
    
    return {
      pass,
      message: () => `Expected ${received} to be within range ${start} to ${end}`
    }
  },
  
  toBeChronological(received) {
    for (let i = 1; i < received.length; i++) {
      if (received[i] < received[i - 1]) {
        return { pass: false, message: () => 'Array is not chronological' }
      }
    }
    return { pass: true, message: () => 'Array is chronological' }
  },
  
  toBeValidLatitude(received) {
    const pass = received >= -90 && received <= 90
    return { pass, message: () => `${received} is not a valid latitude` }
  },
  
  toBeValidLongitude(received) {
    const pass = received >= -180 && received <= 180
    return { pass, message: () => `${received} is not a valid longitude` }
  },
  
  toBeApproximately(received, expected, tolerance) {
    const pass = Math.abs(received - expected) <= tolerance
    return { 
      pass, 
      message: () => `Expected ${received} to be approximately ${expected} ± ${tolerance}` 
    }
  }
})

function calculateDistance(coord1, coord2) {
  const R = 6371 // Earth's radius in km
  const dLat = (coord2.latitude - coord1.latitude) * Math.PI / 180
  const dLon = (coord2.longitude - coord1.longitude) * Math.PI / 180
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(coord1.latitude * Math.PI / 180) * Math.cos(coord2.latitude * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  return R * c
}
```

### Phase 1 Success Criteria

- [ ] All test infrastructure tests pass
- [ ] Database setup/teardown working correctly
- [ ] Mock data generators producing valid data
- [ ] Custom matchers implemented and documented
- [ ] Test coverage baseline established (>80% on utilities)
- [ ] CI pipeline running test suite on commit

---

## TDD Phase 2: User & Authentication Testing

### Phase 2 Objectives

**Duration**: 2 weeks  
**Objective**: Test-driven development of user management and authentication system  
**Deliverables**: Fully tested user service, auth service with all features validated

### Phase 2.1: User Creation Tests

#### RED Phase - Define User Creation Behavior

```typescript
// __tests__/services/user/createUser.test.ts

describe('UserService.createUser', () => {
  describe('Input Validation', () => {
    it('should reject user with missing phone number', async () => {
      await expect(
        userService.createUser({
          email: 'test@example.com',
          fullName: 'Test User'
          // Missing phoneNumber
        })
      ).rejects.toThrow('Phone number is required')
    })

    it('should reject user with invalid phone format', async () => {
      await expect(
        userService.createUser({
          phoneNumber: 'invalid',
          fullName: 'Test User'
        })
      ).rejects.toThrow('Invalid phone number format')
    })

    it('should reject user with duplicate phone number', async () => {
      const existingUser = await createTestUser()
      
      await expect(
        userService.createUser({
          phoneNumber: existingUser.phoneNumber,
          fullName: 'Another User'
        })
      ).rejects.toThrow('Phone number already registered')
    })

    it('should reject user with invalid email format', async () => {
      await expect(
        userService.createUser({
          phoneNumber: '+15551234567',
          email: 'invalid-email',
          fullName: 'Test User'
        })
      ).rejects.toThrow('Invalid email format')
    })

    it('should reject user with empty full name', async () => {
      await expect(
        userService.createUser({
          phoneNumber: '+15551234567',
          fullName: ''
        })
      ).rejects.toThrow('Full name is required')
    })

    it('should reject user with name exceeding max length', async () => {
      await expect(
        userService.createUser({
          phoneNumber: '+15551234567',
          fullName: 'A'.repeat(101) // Max is 100
        })
      ).rejects.toThrow('Full name exceeds maximum length')
    })
  })

  describe('Successful User Creation', () => {
    it('should create user with all required fields', async () => {
      const userData = {
        phoneNumber: '+15551234567',
        fullName: 'John Doe'
      }
      
      const user = await userService.createUser(userData)
      
      expect(user).toMatchSchema({
        id: expect.any(String),
        phoneNumber: '+15551234567',
        fullName: 'John Doe',
        createdAt: expect.any(Date)
      })
    })

    it('should create user with optional email', async () => {
      const userData = {
        phoneNumber: '+15551234567',
        email: 'john@example.com',
        fullName: 'John Doe'
      }
      
      const user = await userService.createUser(userData)
      
      expect(user.email).toBe('john@example.com')
    })

    it('should generate unique ID for each user', async () => {
      const user1 = await userService.createUser({
        phoneNumber: '+15551234561',
        fullName: 'User One'
      })
      
      const user2 = await userService.createUser({
        phoneNumber: '+15551234562',
        fullName: 'User Two'
      })
      
      expect(user1.id).not.toBe(user2.id)
    })

    it('should set createdAt timestamp', async () => {
      const before = new Date()
      
      const user = await userService.createUser({
        phoneNumber: '+15551234567',
        fullName: 'Test User'
      })
      
      const after = new Date()
      
      expect(user.createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
      expect(user.createdAt.getTime()).toBeLessThanOrEqual(after.getTime())
    })
  })

  describe('Default Values', () => {
    it('should set default preferredLanguage to en', async () => {
      const user = await userService.createUser({
        phoneNumber: '+15551234567',
        fullName: 'Test User'
      })
      
      expect(user.preferredLanguage).toBe('en')
    })

    it('should set default preferredCurrency to USD', async () => {
      const user = await userService.createUser({
        phoneNumber: '+15551234567',
        fullName: 'Test User'
      })
      
      expect(user.preferredCurrency).toBe('USD')
    })
  })
})
```

#### GREEN Phase - Minimal Implementation

```typescript
// src/services/user/user.service.ts

export class UserService {
  private db: Database
  
  async createUser(data: CreateUserInput): Promise<User> {
    // Validation
    if (!data.phoneNumber) {
      throw new ValidationError('Phone number is required')
    }
    
    if (!this.isValidPhone(data.phoneNumber)) {
      throw new ValidationError('Invalid phone number format')
    }
    
    if (!data.fullName) {
      throw new ValidationError('Full name is required')
    }
    
    if (data.fullName.length > 100) {
      throw new ValidationError('Full name exceeds maximum length')
    }
    
    if (data.email && !this.isValidEmail(data.email)) {
      throw new ValidationError('Invalid email format')
    }
    
    // Check for duplicates
    const existing = await this.db
      .select('id')
      .from('users')
      .where('phone_number', data.phoneNumber)
      .first()
    
    if (existing) {
      throw new ConflictError('Phone number already registered')
    }
    
    // Create user
    const id = generateUUID()
    const now = new Date()
    
    await this.db.insert({
      id,
      phone_number: data.phoneNumber,
      email: data.email || null,
      full_name: data.fullName,
      preferred_language: data.preferredLanguage || 'en',
      preferred_currency: data.preferredCurrency || 'USD',
      created_at: now
    }).into('users')
    
    return {
      id,
      phoneNumber: data.phoneNumber,
      email: data.email,
      fullName: data.fullName,
      preferredLanguage: data.preferredLanguage || 'en',
      preferredCurrency: data.preferredCurrency || 'USD',
      createdAt: now
    }
  }
  
  private isValidPhone(phone: string): boolean {
    return /^\+[\d]{10,15}$/.test(phone)
  }
  
  private isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  }
}
```

### Phase 2.2: Authentication Tests

#### RED Phase - Define Auth Behavior

```typescript
// __tests__/services/auth/authenticate.test.ts

describe('AuthService', () => {
  describe('Phone Authentication (OTP)', () => {
    describe('Send OTP', () => {
      it('should send OTP to valid phone number', async () => {
        const user = await createTestUser()
        
        await expect(
          authService.sendOTP(user.phoneNumber)
        ).resolves.not.toThrow()
      })

      it('should reject OTP request for non-existent user', async () => {
        await expect(
          authService.sendOTP('+15559999999')
        ).rejects.toThrow('User not found')
      })

      it('should generate 6-digit OTP', async () => {
        const user = await createTestUser()
        const otp = await authService.sendOTP(user.phoneNumber)
        
        expect(otp).toMatch(/^\d{6}$/)
      })

      it('should store OTP with 5-minute expiration', async () => {
        const user = await createTestUser()
        await authService.sendOTP(user.phoneNumber)
        
        const storedOTP = await getStoredOTP(user.phoneNumber)
        
        expect(storedOTP.expiresAt).toBeWithinDateRange(
          new Date(Date.now() + 4 * 60 * 1000), // 4 min from now
          new Date(Date.now() + 6 * 60 * 1000)  // 6 min from now
        )
      })

      it('should not send OTP if rate limited', async () => {
        const user = await createTestUser()
        
        // Send 3 OTPs quickly
        await authService.sendOTP(user.phoneNumber)
        await authService.sendOTP(user.phoneNumber)
        await authService.sendOTP(user.phoneNumber)
        
        // 4th should be rate limited
        await expect(
          authService.sendOTP(user.phoneNumber)
        ).rejects.toThrow('Too many OTP requests. Please try again later.')
      })
    })

    describe('Verify OTP', () => {
      it('should verify valid OTP and return tokens', async () => {
        const user = await createTestUser()
        const otp = await authService.sendOTP(user.phoneNumber)
        
        const result = await authService.verifyOTP(user.phoneNumber, otp)
        
        expect(result).toMatchSchema({
          accessToken: expect.any(String),
          refreshToken: expect.any(String),
          expiresIn: expect.any(Number)
        })
      })

      it('should reject invalid OTP', async () => {
        const user = await createTestUser()
        await authService.sendOTP(user.phoneNumber)
        
        await expect(
          authService.verifyOTP(user.phoneNumber, '000000')
        ).rejects.toThrow('Invalid OTP')
      })

      it('should reject expired OTP', async () => {
        const user = await createTestUser()
        const otp = await authService.sendOTP(user.phoneNumber)
        
        // Manually expire the OTP
        await expireOTP(user.phoneNumber)
        
        await expect(
          authService.verifyOTP(user.phoneNumber, otp)
        ).rejects.toThrow('OTP has expired')
      })

      it('should reject OTP after max attempts', async () => {
        const user = await createTestUser()
        await authService.sendOTP(user.phoneNumber)
        
        // Wrong attempts
        for (let i = 0; i < 3; i++) {
          try {
            await authService.verifyOTP(user.phoneNumber, '000000')
          } catch (e) {}
        }
        
        // 4th wrong attempt
        await expect(
          authService.verifyOTP(user.phoneNumber, '000000')
        ).rejects.toThrow('Too many failed attempts')
      })
    })
  })

  describe('Token Management', () => {
    describe('Access Token', () => {
      it('should have 15-minute expiration', async () => {
        const user = await createTestUser()
        const result = await authService.sendOTP(user.phoneNumber)
        const verified = await authService.verifyOTP(user.phoneNumber, result)
        
        expect(verified.expiresIn).toBe(15 * 60) // 15 minutes in seconds
      })

      it('should include user ID in token payload', async () => {
        const user = await createTestUser()
        const result = await authService.sendOTP(user.phoneNumber)
        const verified = await authService.verifyOTP(user.phoneNumber, result)
        
        const payload = decodeJWT(verified.accessToken)
        expect(payload.userId).toBe(user.id)
      })
    })

    describe('Refresh Token', () => {
      it('should have 30-day expiration', async () => {
        const user = await createTestUser()
        const result = await authService.sendOTP(user.phoneNumber)
        const verified = await authService.verifyOTP(user.phoneNumber, result)
        
        const payload = decodeJWT(verified.refreshToken)
        const thirtyDaysFromNow = Date.now() + 30 * 24 * 60 * 60 * 1000
        
        expect(payload.exp * 1000).toBeGreaterThan(thirtyDaysFromNow - 60000)
        expect(payload.exp * 1000).toBeLessThan(thirtyDaysFromNow + 60000)
      })

      it('should be single-use (rotation)', async () => {
        const user = await createTestUser()
        const result = await authService.sendOTP(user.phoneNumber)
        const verified = await authService.verifyOTP(user.phoneNumber, result)
        
        // First use should work
        const newTokens = await authService.refreshTokens(verified.refreshToken)
        expect(newTokens.accessToken).toBeDefined()
        
        // Second use should fail (token rotated)
        await expect(
          authService.refreshTokens(verified.refreshToken)
        ).rejects.toThrow('Invalid refresh token')
      })
    })
  })
})
```

#### GREEN Phase - Minimal Auth Implementation

```typescript
// src/services/auth/auth.service.ts

export class AuthService {
  private db: Database
  private redis: Redis
  private jwt: JWTService
  
  async sendOTP(phoneNumber: string): Promise<string> {
    // Rate limiting
    const rateLimitKey = `otp:ratelimit:${phoneNumber}`
    const attempts = await this.redis.incr(rateLimitKey)
    
    if (attempts > 3) {
      throw new RateLimitError('Too many OTP requests. Please try again later.')
    }
    
    await this.redis.expire(rateLimitKey, 3600) // 1 hour window
    
    // Find user
    const user = await this.db
      .select('id')
      .from('users')
      .where('phone_number', phoneNumber)
      .first()
    
    if (!user) {
      throw new NotFoundError('User not found')
    }
    
    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString()
    
    // Store OTP
    const otpKey = `otp:${phoneNumber}`
    await this.redis.setex(otpKey, 300, JSON.stringify({
      otp,
      attempts: 0,
      expiresAt: Date.now() + 5 * 60 * 1000
    }))
    
    // In production, send SMS here
    return otp
  }
  
  async verifyOTP(phoneNumber: string, otp: string): Promise<TokenPair> {
    const otpKey = `otp:${phoneNumber}`
    const stored = await this.redis.get(otpKey)
    
    if (!stored) {
      throw new AuthError('OTP has expired')
    }
    
    const data = JSON.parse(stored)
    
    // Check attempts
    if (data.attempts >= 3) {
      await this.redis.del(otpKey)
      throw new AuthError('Too many failed attempts')
    }
    
    // Verify OTP
    if (data.otp !== otp) {
      data.attempts++
      await this.redis.setex(otpKey, 300, JSON.stringify(data))
      throw new AuthError('Invalid OTP')
    }
    
    // Delete OTP
    await this.redis.del(otpKey)
    
    // Get user
    const user = await this.db
      .select('id')
      .from('users')
      .where('phone_number', phoneNumber)
      .first()
    
    // Generate tokens
    return this.generateTokens(user.id)
  }
  
  private async generateTokens(userId: string): Promise<TokenPair> {
    const accessToken = this.jwt.sign(
      { userId, type: 'access' },
      { expiresIn: '15m' }
    )
    
    const refreshToken = this.jwt.sign(
      { userId, type: 'refresh', jti: generateUUID() },
      { expiresIn: '30d' }
    )
    
    // Store refresh token for rotation
    await this.redis.setex(
      `refresh:${refreshToken}`,
      30 * 24 * 60 * 60,
      userId
    )
    
    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60
    }
  }
  
  async refreshTokens(refreshToken: string): Promise<TokenPair> {
    // Check if token exists (not rotated)
    const userId = await this.redis.get(`refresh:${refreshToken}`)
    
    if (!userId) {
      throw new AuthError('Invalid refresh token')
    }
    
    // Rotate token (invalidate old)
    await this.redis.del(`refresh:${refreshToken}`)
    
    // Generate new tokens
    return this.generateTokens(userId)
  }
}
```

### Phase 2 Success Criteria

- [ ] User creation tests: 100% pass rate
- [ ] User validation tests: 100% pass rate
- [ ] Authentication flow tests: 100% pass rate
- [ ] Token generation/validation tests: 100% pass rate
- [ ] Rate limiting tests: 100% pass rate
- [ ] Code coverage >90% on auth module
- [ ] All edge cases covered (negative tests)
- [ ] Integration tests with real database pass

---

## TDD Phase 3: Driver Service Testing

### Phase 3 Objectives

**Duration**: 2 weeks  
**Objective**: Test-driven development of driver management system  
**Deliverables**: Fully tested driver service with registration, verification, and status management

### Phase 3.1: Driver Registration Tests

#### RED Phase - Define Driver Registration Behavior

```typescript
// __tests__/services/driver/registerDriver.test.ts

describe('DriverService.register', () => {
  describe('Registration Requirements', () => {
    it('should require valid user ID', async () => {
      await expect(
        driverService.register({
          userId: null,
          licenseNumber: 'DL123456',
          vehicle: mockVehicle
        })
      ).rejects.toThrow('User ID is required')
    })

    it('should require valid license number', async () => {
      const user = await createTestUser()
      
      await expect(
        driverService.register({
          userId: user.id,
          licenseNumber: '', // Empty
          vehicle: mockVehicle
        })
      ).rejects.toThrow('License number is required')
    })

    it('should require valid license format', async () => {
      const user = await createTestUser()
      
      await expect(
        driverService.register({
          userId: user.id,
          licenseNumber: 'INVALID', // Doesn't match pattern
          vehicle: mockVehicle
        })
      ).rejects.toThrow('Invalid license number format')
    })

    it('should require vehicle information', async () => {
      const user = await createTestUser()
      
      await expect(
        driverService.register({
          userId: user.id,
          licenseNumber: 'DL123456'
          // Missing vehicle
        })
      ).rejects.toThrow('Vehicle information is required')
    })

    it('should require vehicle make and model', async () => {
      const user = await createTestUser()
      
      await expect(
        driverService.register({
          userId: user.id,
          licenseNumber: 'DL123456',
          vehicle: {
            model: 'Camry'
            // Missing make
          }
        })
      ).rejects.toThrow('Vehicle make and model are required')
    })

    it('should require valid license plate', async () => {
      const user = await createTestUser()
      
      await expect(
        driverService.register({
          userId: user.id,
          licenseNumber: 'DL123456',
          vehicle: {
            make: 'Toyota',
            model: 'Camry',
            licensePlate: '' // Empty
          }
        })
      ).rejects.toThrow('License plate is required')
    })
  })

  describe('Successful Registration', () => {
    it('should create driver with pending verification status', async () => {
      const user = await createTestUser()
      
      const driver = await driverService.register({
        userId: user.id,
        licenseNumber: 'DL123456',
        vehicle: mockVehicle
      })
      
      expect(driver.verificationStatus).toBe('pending')
    })

    it('should set initial rating to 5.0', async () => {
      const user = await createTestUser()
      
      const driver = await driverService.register({
        userId: user.id,
        licenseNumber: 'DL123456',
        vehicle: mockVehicle
      })
      
      expect(driver.rating).toBe(5.0)
    })

    it('should set initial total trips to 0', async () => {
      const user = await createTestUser()
      
      const driver = await driverService.register({
        userId: user.id,
        licenseNumber: 'DL123456',
        vehicle: mockVehicle
      })
      
      expect(driver.totalTrips).toBe(0)
    })

    it('should set initial online status to offline', async () => {
      const user = await createTestUser()
      
      const driver = await driverService.register({
        userId: user.id,
        licenseNumber: 'DL123456',
        vehicle: mockVehicle
      })
      
      expect(driver.onlineStatus).toBe('offline')
    })

    it('should not allow duplicate registration for same user', async () => {
      const user = await createTestUser()
      
      await driverService.register({
        userId: user.id,
        licenseNumber: 'DL123456',
        vehicle: mockVehicle
      })
      
      await expect(
        driverService.register({
          userId: user.id,
          licenseNumber: 'DL789012',
          vehicle: { ...mockVehicle, licensePlate: 'XYZ789' }
        })
      ).rejects.toThrow('User is already registered as a driver')
    })
  })
})
```

### Phase 3.2: Driver Status Tests

#### RED Phase - Define Status Management Behavior

```typescript
// __tests__/services/driver/manageStatus.test.ts

describe('DriverService.manageStatus', () => {
  describe('Go Online', () => {
    it('should allow driver to go online from offline', async () => {
      const driver = await createTestDriver({ onlineStatus: 'offline' })
      
      const updated = await driverService.updateStatus(driver.id, 'online')
      
      expect(updated.onlineStatus).toBe('online')
    })

    it('should allow driver to go online from busy', async () => {
      const driver = await createTestDriver({ onlineStatus: 'busy' })
      
      const updated = await driverService.updateStatus(driver.id, 'online')
      
      expect(updated.onlineStatus).toBe('online')
    })

    it('should require driver to be verified before going online', async () => {
      const driver = await createTestDriver({ verificationStatus: 'pending' })
      
      await expect(
        driverService.updateStatus(driver.id, 'online')
      ).rejects.toThrow('Driver must be verified to go online')
    })

    it('should reject if driver is rejected', async () => {
      const driver = await createTestDriver({ verificationStatus: 'rejected' })
      
      await expect(
        driverService.updateStatus(driver.id, 'online')
      ).rejects.toThrow('Driver account has been rejected')
    })

    it('should require location when going online', async () => {
      const driver = await createVerifiedDriver()
      
      await expect(
        driverService.updateStatus(driver.id, 'online', null)
      ).rejects.toThrow('Current location is required to go online')
    })

    it('should update current location when going online', async () => {
      const driver = await createVerifiedDriver()
      const location = createMockLocation()
      
      const updated = await driverService.updateStatus(
        driver.id,
        'online',
        location
      )
      
      expect(updated.currentLocation.latitude).toBe(location.latitude)
      expect(updated.currentLocation.longitude).toBe(location.longitude)
    })
  })

  describe('Go Busy', () => {
    it('should allow driver to go busy from online', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      
      const updated = await driverService.updateStatus(driver.id, 'busy')
      
      expect(updated.onlineStatus).toBe('busy')
    })

    it('should not allow busy if no active trip', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      
      await expect(
        driverService.updateStatus(driver.id, 'busy')
      ).rejects.toThrow('Cannot go busy without an active trip')
    })
  })

  describe('Go Offline', () => {
    it('should allow driver to go offline from online', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      
      const updated = await driverService.updateStatus(driver.id, 'offline')
      
      expect(updated.onlineStatus).toBe('offline')
    })

    it('should allow driver to go offline from busy', async () => {
      const driver = await createTestDriver({ onlineStatus: 'busy' })
      
      const updated = await driverService.updateStatus(driver.id, 'offline')
      
      expect(updated.onlineStatus).toBe('offline')
    })

    it('should not allow offline during active trip', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      await createActiveTrip({ driverId: driver.id })
      
      await expect(
        driverService.updateStatus(driver.id, 'offline')
      ).rejects.toThrow('Cannot go offline during an active trip')
    })
  })
})
```

### Phase 3 Success Criteria

- [ ] Driver registration tests: 100% pass rate
- [ ] Vehicle validation tests: 100% pass rate
- [ ] Status management tests: 100% pass rate
- [ ] Verification workflow tests: 100% pass rate
- [ ] Location tracking tests: 100% pass rate
- [ ] Code coverage >90% on driver module
- [ ] All negative scenarios covered

---

## TDD Phase 4: Trip Service Testing

### Phase 4 Objectives

**Duration**: 3 weeks  
**Objective**: Test-driven development of core trip booking and management system  
**Deliverables**: Fully tested trip service with all booking flows, state transitions, and edge cases

### Phase 4.1: Trip Creation Tests

#### RED Phase - Define Trip Creation Behavior

```typescript
// __tests__/services/trip/createTrip.test.ts

describe('TripService.createTrip', () => {
  describe('Input Validation', () => {
    it('should require rider ID', async () => {
      await expect(
        tripService.createTrip({
          pickup: mockLocation,
          dropoff: mockLocation,
          vehicleType: 'economy'
        })
      ).rejects.toThrow('Rider ID is required')
    })

    it('should require pickup location', async () => {
      await expect(
        tripService.createTrip({
          riderId: 'user-123',
          dropoff: mockLocation,
          vehicleType: 'economy'
        })
      ).rejects.toThrow('Pickup location is required')
    })

    it('should require dropoff location', async () => {
      await expect(
        tripService.createTrip({
          riderId: 'user-123',
          pickup: mockLocation,
          vehicleType: 'economy'
        })
      ).rejects.toThrow('Dropoff location is required')
    })

    it('should require valid vehicle type', async () => {
      await expect(
        tripService.createTrip({
          riderId: 'user-123',
          pickup: mockLocation,
          dropoff: mockLocation,
          vehicleType: 'invalid'
        })
      ).rejects.toThrow('Invalid vehicle type')
    })

    it('should reject pickup and dropoff at same location', async () => {
      const sameLocation = createMockLocation()
      
      await expect(
        tripService.createTrip({
          riderId: 'user-123',
          pickup: sameLocation,
          dropoff: sameLocation,
          vehicleType: 'economy'
        })
      ).rejects.toThrow('Pickup and dropoff locations cannot be the same')
    })

    it('should require minimum distance between locations', async () => {
      const pickup = { latitude: 40.7128, longitude: -74.0060 }
      const dropoff = { 
        latitude: 40.7129, // Less than 100m away
        longitude: -74.0061 
      }
      
      await expect(
        tripService.createTrip({
          riderId: 'user-123',
          pickup,
          dropoff,
          vehicleType: 'economy'
        })
      ).rejects.toThrow('Pickup and dropoff must be at least 100 meters apart')
    })
  })

  describe('Successful Trip Creation', () => {
    it('should create trip with requested status', async () => {
      const rider = await createTestUser()
      
      const trip = await tripService.createTrip({
        riderId: rider.id,
        pickup: createMockLocation(),
        dropoff: createMockLocation(),
        vehicleType: 'economy'
      })
      
      expect(trip.status).toBe('requested')
    })

    it('should set requestedAt timestamp', async () => {
      const rider = await createTestUser()
      const before = new Date()
      
      const trip = await tripService.createTrip({
        riderId: rider.id,
        pickup: createMockLocation(),
        dropoff: createMockLocation(),
        vehicleType: 'economy'
      })
      
      const after = new Date()
      
      expect(trip.requestedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
      expect(trip.requestedAt.getTime()).toBeLessThanOrEqual(after.getTime())
    })

    it('should calculate estimated price', async () => {
      const rider = await createTestUser()
      
      const trip = await tripService.createTrip({
        riderId: rider.id,
        pickup: createMockLocation({ latitude: 40.7128, longitude: -74.0060 }),
        dropoff: createMockLocation({ latitude: 40.7580, longitude: -73.9855 }),
        vehicleType: 'economy'
      })
      
      expect(trip.estimatedPrice).toBeDefined()
      expect(trip.estimatedPrice.total).toBeGreaterThan(0)
      expect(trip.estimatedPrice.currency).toBe('USD')
    })
  })

  describe('Trip Limits', () => {
    it('should not allow more than 3 active trips per rider', async () => {
      const rider = await createTestUser()
      
      // Create 3 active trips
      await tripService.createTrip({
        riderId: rider.id,
        pickup: createMockLocation({ latitude: 40.7128, longitude: -74.0060 }),
        dropoff: createMockLocation({ latitude: 40.7580, longitude: -73.9855 }),
        vehicleType: 'economy'
      })
      await tripService.createTrip({
        riderId: rider.id,
        pickup: createMockLocation({ latitude: 40.7028, longitude: -74.0060 }),
        dropoff: createMockLocation({ latitude: 40.7480, longitude: -73.9855 }),
        vehicleType: 'economy'
      })
      await tripService.createTrip({
        riderId: rider.id,
        pickup: createMockLocation({ latitude: 40.7228, longitude: -74.0060 }),
        dropoff: createMockLocation({ latitude: 40.7680, longitude: -73.9855 }),
        vehicleType: 'economy'
      })
      
      // 4th should fail
      await expect(
        tripService.createTrip({
          riderId: rider.id,
          pickup: createMockLocation({ latitude: 40.7328, longitude: -74.0060 }),
          dropoff: createMockLocation({ latitude: 40.7780, longitude: -73.9855 }),
          vehicleType: 'economy'
        })
      ).rejects.toThrow('Maximum active trips limit reached')
    })
  })
})
```

### Phase 4.2: Trip State Machine Tests

#### RED Phase - Define State Transitions

```typescript
// __tests__/services/trip/stateMachine.test.ts

describe('Trip State Machine', () => {
  let trip: Trip
  
  beforeEach(async () => {
    trip = await createTestTrip({ status: 'requested' })
  })

  describe('Valid State Transitions', () => {
    describe('requested -> confirmed', () => {
      it('should transition from requested to confirmed', async () => {
        const driver = await createVerifiedDriver()
        
        const updated = await tripService.confirmTrip(trip.id, driver.id)
        
        expect(updated.status).toBe('confirmed')
        expect(updated.driverId).toBe(driver.id)
      })

      it('should set confirmedAt timestamp', async () => {
        const driver = await createVerifiedDriver()
        const before = new Date()
        
        const updated = await tripService.confirmTrip(trip.id, driver.id)
        const after = new Date()
        
        expect(updated.confirmedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
        expect(updated.confirmedAt.getTime()).toBeLessThanOrEqual(after.getTime())
      })

      it('should reject if no driver ID provided', async () => {
        await expect(
          tripService.confirmTrip(trip.id, null)
        ).rejects.toThrow('Driver ID is required')
      })

      it('should reject if driver not found', async () => {
        await expect(
          tripService.confirmTrip(trip.id, 'non-existent-driver')
        ).rejects.toThrow('Driver not found')
      })

      it('should reject if driver is not online', async () => {
        const driver = await createTestDriver({ onlineStatus: 'offline' })
        
        await expect(
          tripService.confirmTrip(trip.id, driver.id)
        ).rejects.toThrow('Driver must be online to accept trips')
      })
    })

    describe('confirmed -> arrived', () => {
      it('should transition from confirmed to arrived', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        
        const updated = await tripService.arriveAtPickup(trip.id)
        
        expect(updated.status).toBe('arrived')
      })

      it('should only allow assigned driver to mark arrival', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        const otherDriver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        
        // Use wrong driver context
        await expect(
          tripService.arriveAtPickup(trip.id, otherDriver.id)
        ).rejects.toThrow('Only the assigned driver can perform this action')
      })
    })

    describe('arrived -> started', () => {
      it('should transition from arrived to started', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        trip = await tripService.arriveAtPickup(trip.id)
        
        const updated = await tripService.startTrip(trip.id)
        
        expect(updated.status).toBe('started')
      })

      it('should set startedAt timestamp', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        trip = await tripService.arriveAtPickup(trip.id)
        
        const before = new Date()
        const updated = await tripService.startTrip(trip.id)
        const after = new Date()
        
        expect(updated.startedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
        expect(updated.startedAt.getTime()).toBeLessThanOrEqual(after.getTime())
      })
    })

    describe('started -> completed', () => {
      it('should transition from started to completed', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        trip = await tripService.arriveAtPickup(trip.id)
        trip = await tripService.startTrip(trip.id)
        
        const updated = await tripService.completeTrip(trip.id)
        
        expect(updated.status).toBe('completed')
      })

      it('should set completedAt timestamp', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        trip = await tripService.arriveAtPickup(trip.id)
        trip = await tripService.startTrip(trip.id)
        
        const before = new Date()
        const updated = await tripService.completeTrip(trip.id)
        const after = new Date()
        
        expect(updated.completedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
        expect(updated.completedAt.getTime()).toBeLessThanOrEqual(after.getTime())
      })

      it('should calculate final trip price', async () => {
        const driver = await createTestDriver({ onlineStatus: 'online' })
        trip = await tripService.confirmTrip(trip.id, driver.id)
        trip = await tripService.arriveAtPickup(trip.id)
        trip = await tripService.startTrip(trip.id)
        
        const updated = await tripService.completeTrip(trip.id)
        
        expect(updated.finalPrice).toBeDefined()
        expect(updated.finalPrice.total).toBeGreaterThan(0)
      })
    })
  })

  describe('Cancellation Transitions', () => {
    it('should allow cancellation from requested state', async () => {
      const updated = await tripService.cancelTrip(trip.id)
      
      expect(updated.status).toBe('cancelled')
    })

    it('should allow cancellation from confirmed state', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      trip = await tripService.confirmTrip(trip.id, driver.id)
      
      const updated = await tripService.cancelTrip(trip.id)
      
      expect(updated.status).toBe('cancelled')
    })

    it('should allow cancellation from arrived state', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      trip = await tripService.confirmTrip(trip.id, driver.id)
      trip = await tripService.arriveAtPickup(trip.id)
      
      const updated = await tripService.cancelTrip(trip.id)
      
      expect(updated.status).toBe('cancelled')
    })

    it('should NOT allow cancellation from started state', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      trip = await tripService.confirmTrip(trip.id, driver.id)
      trip = await tripService.arriveAtPickup(trip.id)
      trip = await tripService.startTrip(trip.id)
      
      await expect(
        tripService.cancelTrip(trip.id)
      ).rejects.toThrow('Cannot cancel trip in progress')
    })

    it('should NOT allow cancellation from completed state', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      trip = await tripService.confirmTrip(trip.id, driver.id)
      trip = await tripService.arriveAtPickup(trip.id)
      trip = await tripService.startTrip(trip.id)
      trip = await tripService.completeTrip(trip.id)
      
      await expect(
        tripService.cancelTrip(trip.id)
      ).rejects.toThrow('Trip is already completed')
    })
  })

  describe('Invalid State Transitions', () => {
    it('should reject requested -> started (skipping states)', async () => {
      await expect(
        tripService.startTrip(trip.id)
      ).rejects.toThrow('Invalid state transition')
    })

    it('should reject requested -> completed (skipping states)', async () => {
      await expect(
        tripService.completeTrip(trip.id)
      ).rejects.toThrow('Invalid state transition')
    })

    it('should reject completed -> any state', async () => {
      const driver = await createTestDriver({ onlineStatus: 'online' })
      trip = await tripService.confirmTrip(trip.id, driver.id)
      trip = await tripService.arriveAtPickup(trip.id)
      trip = await tripService.startTrip(trip.id)
      trip = await tripService.completeTrip(trip.id)
      
      await expect(
        tripService.confirmTrip(trip.id, driver.id)
      ).rejects.toThrow('Invalid state transition')
    })
  })
})
```

### Phase 4 Success Criteria

- [ ] Trip creation tests: 100% pass rate
- [ ] State machine tests: 100% pass rate
- [ ] All valid transitions tested
- [ ] All invalid transitions tested (negative)
- [ ] Cancellation rules tested
- [ ] Timestamp tracking tested
- [ ] Price calculation tested
- [ ] Code coverage >90% on trip module
- [ ] Concurrent modification handling tested

---

## TDD Phase 5: Pricing Service Testing

### Phase 5 Objectives

**Duration**: 1 week  
**Objective**: Test-driven development of dynamic pricing engine  
**Deliverables**: Fully tested pricing service with all fare calculations and surge pricing

### Phase 5.1: Base Fare Calculation Tests

#### RED Phase - Define Pricing Behavior

```typescript
// __tests__/services/pricing/calculateFare.test.ts

describe('PricingService.calculateFare', () => {
  describe('Base Fare', () => {
    it('should apply economy base fare of $2.50', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'economy',
        distance: 0,
        duration: 0
      })
      
      expect(fare.baseFare).toBe(2.50)
    })

    it('should apply comfort base fare of $5.00', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'comfort',
        distance: 0,
        duration: 0
      })
      
      expect(fare.baseFare).toBe(5.00)
    })

    it('should apply premium base fare of $10.00', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'premium',
        distance: 0,
        duration: 0
      })
      
      expect(fare.baseFare).toBe(10.00)
    })

    it('should apply SUV base fare of $7.50', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'suv',
        distance: 0,
        duration: 0
      })
      
      expect(fare.baseFare).toBe(7.50)
    })
  })

  describe('Distance Fare', () => {
    it('should charge $1.00 per km for economy', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'economy',
        distance: 5, // 5 km
        duration: 0
      })
      
      expect(fare.distanceFare).toBe(5.00) // $1/km * 5
    })

    it('should charge $1.50 per km for comfort', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'comfort',
        distance: 5,
        duration: 0
      })
      
      expect(fare.distanceFare).toBe(7.50) // $1.50/km * 5
    })

    it('should charge $2.00 per km for premium', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'premium',
        distance: 5,
        duration: 0
      })
      
      expect(fare.distanceFare).toBe(10.00) // $2/km * 5
    })

    it('should charge $2.50 per km for SUV', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'suv',
        distance: 5,
        duration: 0
      })
      
      expect(fare.distanceFare).toBe(12.50) // $2.50/km * 5
    })
  })

  describe('Time Fare', () => {
    it('should charge $0.20 per minute for economy', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'economy',
        distance: 0,
        duration: 10 // 10 minutes
      })
      
      expect(fare.timeFare).toBe(2.00) // $0.20/min * 10
    })

    it('should charge $0.30 per minute for comfort', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'comfort',
        distance: 0,
        duration: 10
      })
      
      expect(fare.timeFare).toBe(3.00) // $0.30/min * 10
    })

    it('should charge $0.50 per minute for premium', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'premium',
        distance: 0,
        duration: 10
      })
      
      expect(fare.timeFare).toBe(5.00) // $0.50/min * 10
    })
  })

  describe('Total Calculation', () => {
    it('should sum all fare components', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'economy',
        distance: 5,
        duration: 10
      })
      
      expect(fare.total).toBe(fare.baseFare + fare.distanceFare + fare.timeFare)
    })

    it('should include currency in response', () => {
      const fare = pricingService.calculateFare({
        vehicleType: 'economy',
        distance: 5,
        duration: 10
      })
      
      expect(fare.currency).toBe('USD')
    })
  })
})

describe('PricingService.calculateSurge', () => {
  describe('Surge Pricing Rules', () => {
    it('should apply 1.0x multiplier when demand is normal', () => {
      const surge = pricingService.calculateSurge({
        activeDrivers: 10,
        pendingRequests: 5
      })
      
      expect(surge.multiplier).toBe(1.0)
    })

    it('should apply 1.5x multiplier when demand exceeds supply', () => {
      const surge = pricingService.calculateSurge({
        activeDrivers: 10,
        pendingRequests: 20
      })
      
      expect(surge.multiplier).toBe(1.5)
    })

    it('should cap surge at 3.0x maximum', () => {
      const surge = pricingService.calculateSurge({
        activeDrivers: 5,
        pendingRequests: 100
      })
      
      expect(surge.multiplier).toBe(3.0)
    })

    it('should never go below 1.0x', () => {
      const surge = pricingService.calculateSurge({
        activeDrivers: 100,
        pendingRequests: 1
      })
      
      expect(surge.multiplier).toBe(1.0)
    })
  })
})
```

### Phase 5 Success Criteria

- [ ] Base fare tests: 100% pass rate
- [ ] Distance fare tests: 100% pass rate
- [ ] Time fare tests: 100% pass rate
- [ ] Surge pricing tests: 100% pass rate
- [ ] Edge cases tested (zero distance, maximum surge)
- [ ] Code coverage >95% on pricing module

---

## TDD Phase 6: Payment Service Testing

### Phase 6 Objectives

**Duration**: 2 weeks  
**Objective**: Test-driven development of payment processing and wallet management  
**Deliverables**: Fully tested payment service with transactions, refunds, and wallet operations

### Phase 6 Success Criteria

- [ ] Payment creation tests: 100% pass rate
- [ ] Transaction processing tests: 100% pass rate
- [ ] Refund tests: 100% pass rate
- [ ] Wallet operations tests: 100% pass rate
- [ ] Concurrency tests: 100% pass rate
- [ ] Code coverage >90% on payment module

---

## TDD Success Metrics & Reporting

### Code Coverage Requirements

| Service | Minimum Coverage | Critical Paths |
|---------|-----------------|----------------|
| User Service | 90% | User creation, validation |
| Auth Service | 95% | Token generation, verification |
| Driver Service | 90% | Registration, status updates |
| Trip Service | 95% | Creation, state machine |
| Pricing Service | 95% | All calculations |
| Payment Service | 90% | Transaction processing |
| Notification Service | 85% | Message delivery |

### Test Execution Requirements

```yaml
# CI/CD Requirements
test_execution:
  on_commit:
    - All unit tests must pass
    - Coverage must meet minimums
    - Test suite must complete in < 5 minutes
  
  before_merge:
    - All integration tests pass
    - Mutation testing score > 80%
    - No new coverage regressions
  
  before_deploy:
    - Full E2E test suite passes
    - Performance benchmarks met
    - Security scan clean
```

### TDD Compliance Checklist

For each feature development:

- [ ] RED: Write failing test first
- [ ] GREEN: Write minimal code to pass
- [ ] REFACTOR: Improve code keeping tests green
- [ ] Test isolation verified
- [ ] Both positive and negative scenarios covered
- [ ] Code coverage meets threshold
- [ ] Tests are documented
- [ ] No commented-out tests
- [ ] No skipped tests (without reason)

### Final TDD Phase Success Criteria

#### Phase 1 Completion
- Test framework operational
- All utility tests passing
- Coverage baseline established

#### Phase 2 Completion
- User service fully tested
- Auth service fully tested
- All validation scenarios covered

#### Phase 3 Completion
- Driver service fully tested
- Status management tested
- Verification workflow tested

#### Phase 4 Completion
- Trip service fully tested
- State machine 100% coverage
- All edge cases covered

#### Phase 5 Completion
- Pricing service fully tested
- All fare calculations verified
- Surge pricing tested

#### Phase 6 Completion
- Payment service fully tested
- Concurrency handled
- All error scenarios covered

#### Overall Project Success
- Total test coverage >90%
- All phases validated
- TDD discipline maintained throughout
- Documentation complete
- Team trained on TDD practices

---

# Phased Development with Quality Gates

## Quality Gates Overview

Quality Gates are checkpoints that must be passed before proceeding to the next development phase. Each gate has specific criteria, evidence requirements, and approval workflows to ensure only fully validated features advance.

### Quality Gate Hierarchy

```
┌─────────────────────────────────────────────────────────────────┐
│                    QUALITY GATE HIERARCHY                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  GATE 1: Unit Testing Gate                                      │
│  ├── Code compiles successfully                                  │
│  ├── All unit tests pass (100%)                                 │
│  ├── Code coverage meets threshold (90%+)                        │
│  └── No critical vulnerabilities                                 │
│           ↓                                                      │
│  GATE 2: Integration Testing Gate                               │
│  ├── Unit tests pass                                            │
│  ├── API contract tests pass                                     │
│  ├── Database integration verified                               │
│  ├── Service-to-service communication validated                 │
│  └── No regression in existing functionality                     │
│           ↓                                                      │
│  GATE 3: Functional Testing Gate                                │
│  ├── Integration tests pass                                     │
│  ├── End-to-end scenarios validated                             │
│  ├── User acceptance criteria met                               │
│  ├── Performance benchmarks achieved                            │
│  └── Security scan passed                                       │
│           ↓                                                      │
│  GATE 4: UAT Gate                                               │
│  ├── Functional tests pass                                      │
│  ├── Real user validation complete                              │
│  ├── Business requirements confirmed                            │
│  ├── Production-like environment verified                        │
│  └── Stakeholder sign-off obtained                              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Phase Transition Protocol

Every phase transition requires:

1. **Gate Entry**: Complete all gate criteria
2. **Evidence Collection**: Gather proof of completion
3. **Review Meeting**: Present evidence to quality team
4. **Gate Approval**: Authorized sign-off from gate keeper
5. **Transition**: Begin next phase only after approval

---

## Phase Completion Criteria

### Phase 1: Test Framework & Core Utilities

#### Quality Gate 1: Unit Testing Gate

**Criteria**:

- [ ] Test infrastructure operational
- [ ] All framework tests passing
- [ ] Mock utilities generating valid data
- [ ] Custom matchers implemented and documented
- [ ] Code coverage baseline established

**Evidence Required**:

```markdown
## Phase 1 Completion Evidence

### Unit Testing Gate
- [ ] Test Framework Status
  - Framework: Jest + React Testing Library
  - Status: Operational
  - Last Run: [DATE]
  - All Tests: [NUMBER] passing
  
- [ ] Code Coverage Report
  - Overall Coverage: [X]%
  - Utilities Coverage: [X]%
  - Critical Paths: [X]%
  
- [ ] Test Execution Log
  - Duration: [TIME]
  - Failures: 0
  - Skipped: 0
  
- [ ] Custom Matchers
  - [x] toContainKeys
  - [x] toContainKey
  - [x] toBeWithinDateRange
  - [x] toBeChronological
  - [x] toBeValidLatitude
  - [x] toBeValidLongitude
  - [x] toBeApproximately
  
### Gate Approval
Gate Keeper: _________________
Date: _________________
Signature: _________________
```

#### Quality Gate 2: Integration Testing Gate

**Criteria**:

- [ ] Database setup/teardown working
- [ ] Test isolation verified
- [ ] CI pipeline configured
- [ ] All integration tests passing

**Evidence Required**:

```markdown
## Phase 1 Integration Evidence

### Integration Testing Gate
- [ ] Database Integration
  - Setup Time: [X]ms
  - Teardown Time: [X]ms
  - Isolation: Verified
  
- [ ] CI Pipeline
  - Trigger: On commit
  - Status: Operational
  - Build Time: [X] minutes
  
- [ ] Integration Test Results
  - Total Tests: [NUMBER]
  - Passing: [NUMBER]
  - Failing: 0
```

**Go/No-Go Decision**:

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Unit Test Pass Rate | 100% | X% | ✅/❌ |
| Code Coverage | ≥90% | X% | ✅/❌ |
| Integration Tests | All Pass | X/Y | ✅/❌ |
| CI Pipeline | Operational | Yes/No | ✅/❌ |

**Gate Outcome**: APPROVED / REJECTED

---

### Phase 2: User & Authentication Service

#### Quality Gate 1: Unit Testing Gate

**Criteria**:

- [ ] User creation tests: 100% pass
- [ ] User validation tests: 100% pass
- [ ] Auth flow tests: 100% pass
- [ ] Token generation tests: 100% pass
- [ ] Rate limiting tests: 100% pass
- [ ] Code coverage >90% on auth module

**Evidence Required**:

```markdown
## Phase 2 Unit Testing Evidence

### User Service Tests
Total Tests: [NUMBER]
Passing: [NUMBER]
Failing: 0
Coverage: [X]%

### Test Categories
- [ ] Input Validation Tests: [NUMBER] tests
- [ ] User Creation Tests: [NUMBER] tests
- [ ] Duplicate Detection Tests: [NUMBER] tests
- [ ] Error Handling Tests: [NUMBER] tests

### Auth Service Tests
Total Tests: [NUMBER]
Passing: [NUMBER]
Failing: 0
Coverage: [X]%

### Test Categories
- [ ] OTP Generation Tests: [NUMBER] tests
- [ ] OTP Verification Tests: [NUMBER] tests
- [ ] Token Generation Tests: [NUMBER] tests
- [ ] Token Validation Tests: [NUMBER] tests
- [ ] Rate Limiting Tests: [NUMBER] tests

### Edge Cases Covered
- [ ] Invalid phone formats
- [ ] Missing required fields
- [ ] Duplicate registrations
- [ ] Expired OTPs
- [ ] Invalid OTPs
- [ ] Max attempt limits
- [ ] Token expiration
```

#### Quality Gate 2: Integration Testing Gate

**Criteria**:

- [ ] User CRUD operations verified
- [ ] Auth flow end-to-end verified
- [ ] Database constraints enforced
- [ ] Redis caching working
- [ ] JWT validation operational

**Evidence Required**:

```markdown
## Phase 2 Integration Evidence

### User Service Integration
- [ ] Create User Flow: VERIFIED
  - Request: POST /api/users
  - Response: 201 Created
  - Database: User record inserted
  - Validation: All rules enforced
  
- [ ] Get User Flow: VERIFIED
  - Request: GET /api/users/:id
  - Response: 200 OK
  - Database: User record retrieved
  - Not Found: 404 handled

### Auth Service Integration
- [ ] Send OTP Flow: VERIFIED
  - Request: POST /api/auth/otp
  - Response: 200 OK
  - Redis: OTP stored with TTL
  - Rate Limit: Enforced
  
- [ ] Verify OTP Flow: VERIFIED
  - Request: POST /api/auth/verify
  - Response: 200 + JWT tokens
  - Database: User validated
  - Redis: OTP consumed

### Security Integration
- [ ] JWT Signing: VERIFIED
- [ ] JWT Validation: VERIFIED
- [ ] Token Rotation: VERIFIED
- [ ] Secret Management: VERIFIED
```

#### Quality Gate 3: Functional Testing Gate

**Criteria**:

- [ ] User can create account with phone number
- [ ] User can authenticate with OTP
- [ ] User can refresh expired tokens
- [ ] User can update profile
- [ ] User cannot access without authentication
- [ ] Rate limiting prevents abuse
- [ ] Performance meets SLA (<200ms response)

**Functional Test Scenarios**:

```markdown
## Phase 2 Functional Tests

### Scenario 1: New User Registration
Steps:
1. Submit registration form with phone "+15551234567"
2. Receive OTP code
3. Verify OTP
4. Account created successfully

Expected Result: ✅ Account active, can make API calls
Evidence: [SCREENSHOT/VIDEO]

### Scenario 2: Existing User Login
Steps:
1. Submit phone number
2. Receive OTP
3. Verify OTP
4. Receive access + refresh tokens

Expected Result: ✅ Tokens valid for 15min/30days
Evidence: [SCREENSHOT/VIDEO]

### Scenario 3: Invalid OTP Rejection
Steps:
1. Submit phone number
2. Receive OTP
3. Submit wrong OTP 3 times

Expected Result: ✅ Account locked, proper error message
Evidence: [SCREENSHOT/VIDEO]

### Scenario 4: Token Refresh
Steps:
1. Login and get tokens
2. Wait 15 minutes
3. Use refresh token to get new access token

Expected Result: ✅ New access token issued
Evidence: [SCREENSHOT/VIDEO]

### Scenario 5: Unauthorized Access Blocked
Steps:
1. Attempt API call without token
2. Attempt API call with invalid token

Expected Result: ✅ 401 Unauthorized returned
Evidence: [SCREENSHOT/VIDEO]

### Performance Benchmarks
- OTP Send: [X]ms (Target: <500ms) ✅/❌
- OTP Verify: [X]ms (Target: <200ms) ✅/❌
- Token Generate: [X]ms (Target: <100ms) ✅/❌
```

#### Quality Gate 4: UAT Gate

**Criteria**:

- [ ] Real users can register successfully
- [ ] Real users can login reliably
- [ ] Real users understand error messages
- [ ] No critical usability issues
- [ ] Stakeholder sign-off obtained

**UAT Validation**:

```markdown
## Phase 2 UAT Validation

### User Acceptance Criteria

| Criteria | Description | Status | Evidence |
|----------|-------------|--------|----------|
| UC-1 | User can register with phone in <2 minutes | ✅/❌ | [Notes] |
| UC-2 | User receives OTP within 30 seconds | ✅/❌ | [Notes] |
| UC-3 | User can complete login in <1 minute | ✅/❌ | [Notes] |
| UC-4 | Error messages are clear and actionable | ✅/❌ | [Notes] |
| UC-5 | App works on iOS and Android | ✅/❌ | [Notes] |

### UAT Participants
- Participant 1: [Name] - [Result]
- Participant 2: [Name] - [Result]
- Participant 3: [Name] - [Result]

### Issues Found
- Critical: 0
- Major: 0
- Minor: [NUMBER]

### Sign-Off
Product Owner: _________________
Date: _________________
Signature: _________________

### Gate Approval
Gate Keeper: _________________
Date: _________________
Signature: _________________
```

**Go/No-Go Decision**:

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Unit Tests | 100% | X% | ✅/❌ |
| Integration Tests | 100% | X% | ✅/❌ |
| Functional Tests | 100% | X% | ✅/❌ |
| UAT Sign-off | Complete | Yes/No | ✅/❌ |
| Code Coverage | ≥90% | X% | ✅/❌ |

**Gate Outcome**: APPROVED / REJECTED

---

### Phase 3: Driver Service

#### Quality Gates Summary

**Gate 1: Unit Testing**

- [ ] Driver registration tests: 100% pass
- [ ] Vehicle validation tests: 100% pass
- [ ] Status management tests: 100% pass
- [ ] Verification workflow tests: 100% pass
- [ ] Code coverage >90%

**Gate 2: Integration Testing**

- [ ] Driver registration flow verified
- [ ] Vehicle database integration verified
- [ ] Status updates synchronized
- [ ] Location tracking operational

**Gate 3: Functional Testing**

- [ ] Driver can register with valid documents
- [ ] Driver can upload vehicle information
- [ ] Driver can change online/offline status
- [ ] Driver verification workflow complete
- [ ] Performance <500ms for status changes

**Gate 4: UAT**

- [ ] Real drivers can complete registration
- [ ] Real drivers understand status controls
- [ ] Admin can verify driver documents
- [ ] Driver app works reliably

**Phase 3 Completion Evidence Template**:

```markdown
## Phase 3: Driver Service - Completion Report

### Executive Summary
Phase 3 (Driver Service) has completed all quality gates and is ready for production deployment.

### Quality Gate Results

#### Gate 1: Unit Testing ✅ COMPLETED
- Date: [DATE]
- Tests Run: [NUMBER]
- Passing: [NUMBER] (100%)
- Coverage: [X]%
- Gate Keeper: [NAME]
- Approval: [SIGNATURE]

#### Gate 2: Integration Testing ✅ COMPLETED
- Date: [DATE]
- API Tests: [NUMBER] passing
- Database Tests: [NUMBER] passing
- External Services: [LIST] verified
- Gate Keeper: [NAME]
- Approval: [SIGNATURE]

#### Gate 3: Functional Testing ✅ COMPLETED
- Date: [DATE]
- E2E Scenarios: [NUMBER] passing
- Performance: [X]ms average
- Security Scan: PASSED
- Gate Keeper: [NAME]
- Approval: [SIGNATURE]

#### Gate 4: UAT ✅ COMPLETED
- Date: [DATE]
- Participants: [NUMBER]
- Success Rate: [X]%
- Issues Found: 0 critical
- Product Owner: [NAME]
- Sign-off: [SIGNATURE]

### Feature Checklist

#### Driver Registration
- [ ] Phone validation
- [ ] Document upload (license)
- [ ] Vehicle information
- [ ] Background check trigger
- [ ] Email notification

#### Driver Status Management
- [ ] Go online with location
- [ ] Go offline
- [ ] Go busy (with trip)
- [ ] Status persistence
- [ ] Real-time updates

#### Driver Verification
- [ ] Document review queue
- [ ] Approval/rejection workflow
- [ ] Verification status display
- [ ] Re-verification flow

### Known Limitations
- [ ] List any acceptable limitations

### Rollback Plan
If issues are discovered post-deployment:
1. Revert to previous version tag
2. Disable driver registration feature flag
3. Driver service traffic → Phase 2 only

### Deployment Readiness
- [x] All tests passing
- [x] Documentation complete
- [x] Monitoring configured
- [x] Rollback plan documented
- [x] Team trained

### Final Approval
Technical Lead: _________________
Date: _________________

Product Owner: _________________
Date: _________________

Architecture Review: _________________
Date: _________________

### Decision: PROCEED TO PHASE 4 ✅
```

---

### Phase 4: Trip Service

#### Quality Gates Summary

**Gate 1: Unit Testing**

- [ ] Trip creation tests: 100% pass
- [ ] State machine tests: 100% pass
- [ ] All valid transitions tested
- [ ] All invalid transitions tested
- [ ] Code coverage >95%

**Gate 2: Integration Testing**

- [ ] Trip creation with pricing
- [ ] Driver assignment flow
- [ ] Real-time location updates
- [ ] Payment integration

**Gate 3: Functional Testing**

- [ ] Complete trip booking flow
- [ ] Driver acceptance flow
- [ ] Trip cancellation rules
- [ ] Price calculation accuracy
- [ ] Map and routing integration

**Gate 4: UAT**

- [ ] Real users can book trips
- [ ] Real drivers can accept trips
- [ ] Payment processing works
- [ ] Rating system functional

#### Critical State Machine Validation

```markdown
## Trip State Machine - Completion Evidence

### State Transition Matrix

| Current State | Valid Next States | Tested | Validated |
|--------------|------------------|--------|-----------|
| requested | confirmed, cancelled | ✅ | ✅ |
| confirmed | arrived, cancelled | ✅ | ✅ |
| arrived | started, cancelled | ✅ | ✅ |
| started | completed | ✅ | ✅ |
| completed | (terminal) | ✅ | ✅ |
| cancelled | (terminal) | ✅ | ✅ |

### Invalid Transition Tests

| Transition | Expected Behavior | Tested | Evidence |
|------------|------------------|--------|----------|
| requested → started | REJECTED | ✅ | [LOG] |
| requested → completed | REJECTED | ✅ | [LOG] |
| started → cancelled | REJECTED | ✅ | [LOG] |
| completed → any | REJECTED | ✅ | [LOG] |

### Concurrency Tests

| Scenario | Expected | Tested | Result |
|----------|----------|--------|--------|
| Double booking | First wins | ✅ | ✅ |
| Status race condition | First wins | ✅ | ✅ |
| Payment race | Idempotent | ✅ | ✅ |

### Performance Under Load
- Trip creation: [X] TPS (Target: 100) ✅/❌
- State transitions: [X]ms (Target: <200ms) ✅/❌
- Concurrent requests: [X] handled ✅/❌
```

**Phase 4 Completion Evidence Template**:

```markdown
## Phase 4: Trip Service - Completion Report

### Executive Summary
Phase 4 (Trip Service) has completed all quality gates with comprehensive state machine validation and end-to-end flow testing.

### Quality Gate Results

#### Gate 1: Unit Testing ✅ COMPLETED
- Date: [DATE]
- State Machine Tests: [NUMBER]
- Valid Transitions: 7/7 ✅
- Invalid Transitions: 10/10 ✅
- Edge Cases: [NUMBER] ✅
- Coverage: [X]%
- Gate Keeper: [NAME]

#### Gate 2: Integration Testing ✅ COMPLETED
- Date: [DATE]
- Pricing Integration: VERIFIED
- Driver Assignment: VERIFIED
- Real-time Updates: VERIFIED
- Payment Integration: VERIFIED
- Gate Keeper: [NAME]

#### Gate 3: Functional Testing ✅ COMPLETED
- Date: [DATE]
- E2E Booking Flow: VERIFIED
- Driver Acceptance: VERIFIED
- Cancellation Rules: VERIFIED
- Price Calculation: VERIFIED
- Gate Keeper: [NAME]

#### Gate 4: UAT ✅ COMPLETED
- Date: [DATE]
- Test Users: [NUMBER]
- Successful Bookings: [X]%
- Issues Found: 0 critical
- Product Owner: [NAME]

### State Machine Validation Summary
All 7 valid transitions tested and verified.
All 10 invalid transitions tested and properly rejected.
Concurrency handling verified.
Rollback mechanisms tested.

### Trip Flow Validation
1. Request → Confirm → Arrive → Start → Complete: ✅
2. Request → Cancel: ✅
3. Confirm → Cancel: ✅
4. Arrive → Cancel: ✅
5. Start → Complete: ✅

### Performance Validation
- Throughput: [X] TPS ✅
- Latency P99: [X]ms ✅
- Error Rate: [X]% ✅

### Final Approval
Technical Lead: _________________
Product Owner: _________________

### Decision: PROCEED TO PHASE 5 ✅
```

---

### Phase 5: Pricing Service

#### Quality Gates Summary

**Gate 1: Unit Testing**

- [ ] Base fare tests: 100% pass
- [ ] Distance fare tests: 100% pass
- [ ] Time fare tests: 100% pass
- [ ] Surge pricing tests: 100% pass
- [ ] Code coverage >95%

**Gate 2: Integration Testing**

- [ ] Trip service integration
- [ ] Surge calculation accuracy
- [ ] Discount application
- [ ] Multi-currency support

**Gate 3: Functional Testing**

- [ ] All fare components calculated correctly
- [ ] Surge pricing triggers properly
- [ ] Discount codes work
- [ ] Price matches estimate

**Gate 4: UAT**

- [ ] Users see accurate prices
- [ ] Surge pricing understood
- [ ] Price disputes handled

#### Pricing Accuracy Validation

```markdown
## Pricing Service - Completion Evidence

### Fare Calculation Accuracy

| Vehicle Type | Distance | Time | Expected | Calculated | Accuracy |
|--------------|----------|------|----------|------------|----------|
| Economy | 5 km | 10 min | $9.50 | $[X] | ✅/❌ |
| Comfort | 5 km | 10 min | $15.00 | $[X] | ✅/❌ |
| Premium | 5 km | 10 min | $25.00 | $[X] | ✅/❌ |
| SUV | 5 km | 10 min | $20.00 | $[X] | ✅/❌ |

### Surge Pricing Validation

| Scenario | Drivers | Requests | Expected Surge | Actual | Validated |
|----------|---------|----------|---------------|--------|-----------|
| Normal | 10 | 5 | 1.0x | [X]x | ✅ |
| High Demand | 10 | 20 | 1.5x | [X]x | ✅ |
| Peak | 5 | 50 | 2.5x | [X]x | ✅ |
| Extreme | 5 | 100 | 3.0x (cap) | [X]x | ✅ |

### Discount Application
- [ ] Promo codes: VERIFIED
- [ ] First ride discount: VERIFIED
- [ ] Subscription discounts: VERIFIED
- [ ] Referral bonuses: VERIFIED
```

**Phase 5 Completion Evidence Template**:

```markdown
## Phase 5: Pricing Service - Completion Report

### Executive Summary
Phase 5 (Pricing Service) has completed all quality gates with 100% fare calculation accuracy and verified surge pricing logic.

### Quality Gate Results

#### Gate 1: Unit Testing ✅ COMPLETED
- Date: [DATE]
- Fare Tests: [NUMBER] passing
- Surge Tests: [NUMBER] passing
- Discount Tests: [NUMBER] passing
- Coverage: [X]%
- Gate Keeper: [NAME]

#### Gate 2: Integration Testing ✅ COMPLETED
- Date: [DATE]
- Trip Integration: VERIFIED
- Surge Accuracy: [X]% correct
- Currency Rounding: VERIFIED
- Gate Keeper: [NAME]

#### Gate 3: Functional Testing ✅ COMPLETED
- Date: [DATE]
- Price Estimates: [X]% accurate
- Surge Display: VERIFIED
- Discount Application: VERIFIED
- Gate Keeper: [NAME]

#### Gate 4: UAT ✅ COMPLETED
- Date: [DATE]
- User Price Understanding: [X]%
- Dispute Rate: <1%
- Product Owner: [NAME]

### Pricing Accuracy Summary
All fare calculations verified against expected values.
Surge pricing capped at maximum 3.0x as designed.
Discount application verified for all types.

### Final Approval
Technical Lead: _________________
Product Owner: _________________

### Decision: PROCEED TO PHASE 6 ✅
```

---

### Phase 6: Payment Service

#### Quality Gates Summary

**Gate 1: Unit Testing**

- [ ] Payment creation tests: 100% pass
- [ ] Transaction processing tests: 100% pass
- [ ] Refund tests: 100% pass
- [ ] Concurrency tests: 100% pass
- [ ] Code coverage >90%

**Gate 2: Integration Testing**

- [ ] Payment gateway integration
- [ ] Wallet operations
- [ ] Transaction logging
- [ ] Webhook handling

**Gate 3: Functional Testing**

- [ ] Payment processing end-to-end
- [ ] Refund processing
- [ ] Failed payment handling
- [ ] Receipt generation

**Gate 4: UAT**

- [ ] Real payments processed
- [ ] Real refunds processed
- [ ] PCI compliance verified

#### Payment Flow Validation

```markdown
## Payment Service - Completion Evidence

### Payment Processing Validation

| Scenario | Amount | Method | Expected | Actual | Validated |
|----------|--------|--------|----------|--------|-----------|
| Successful | $25.00 | Card | Captured | [X] | ✅ |
| Declined | $25.00 | Card | Declined | [X] | ✅ |
| Partial | $25.00 | Wallet ($10) | Partial | [X] | ✅ |
| Insufficient | $25.00 | Wallet ($5) | Declined | [X] | ✅ |

### Refund Processing
- Full refund: VERIFIED ✅
- Partial refund: VERIFIED ✅
- Refund timeline: VERIFIED ✅
- Receipt update: VERIFIED ✅

### Concurrency Handling
- Double charge prevention: VERIFIED ✅
- Race condition handling: VERIFIED ✅
- Idempotency: VERIFIED ✅
```

**Phase 6 Completion Evidence Template**:

```markdown
## Phase 6: Payment Service - Completion Report

### Executive Summary
Phase 6 (Payment Service) has completed all quality gates with verified payment processing, refund handling, and PCI compliance.

### Quality Gate Results

#### Gate 1: Unit Testing ✅ COMPLETED
- Date: [DATE]
- Payment Tests: [NUMBER] passing
- Refund Tests: [NUMBER] passing
- Concurrency Tests: [NUMBER] passing
- Coverage: [X]%
- Gate Keeper: [NAME]

#### Gate 2: Integration Testing ✅ COMPLETED
- Date: [DATE]
- Payment Gateway: CONNECTED
- Wallet Operations: VERIFIED
- Transaction Logging: VERIFIED
- Webhooks: VERIFIED
- Gate Keeper: [NAME]

#### Gate 3: Functional Testing ✅ COMPLETED
- Date: [DATE]
- E2E Payments: [X] successful
- Refund Processing: VERIFIED
- Error Handling: VERIFIED
- Gate Keeper: [NAME]

#### Gate 4: UAT ✅ COMPLETED
- Date: [DATE]
- Real Transactions: [NUMBER]
- Success Rate: [X]%
- PCI Audit: PASSED
- Product Owner: [NAME]

### Security Validation
- [ ] PCI DSS compliance: VERIFIED
- [ ] Card data handling: SECURED
- [ ] Fraud detection: OPERATIONAL
- [ ] Audit logging: COMPLETE

### Final Approval
Technical Lead: _________________
Product Owner: _________________
Security Lead: _________________

### Decision: PROCEED TO PHASE 7 ✅
```

---

## Phase Transition Protocol

### Standard Phase Transition Checklist

```markdown
## Phase [X] → Phase [X+1] Transition Checklist

### Pre-Transition Requirements

#### 1. Code Quality ✅
- [ ] All linting errors resolved
- [ ] Code review completed
- [ ] No critical vulnerabilities
- [ ] Dependencies updated

#### 2. Testing Complete ✅
- [ ] Unit tests: 100% pass
- [ ] Integration tests: 100% pass
- [ ] E2E tests: 100% pass
- [ ] Coverage meets threshold

#### 3. Documentation ✅
- [ ] API documentation updated
- [ ] README updated
- [ ] Deployment guide complete
- [ ] Runbook documented

#### 4. Monitoring ✅
- [ ] Logs configured
- [ ] Metrics dashboards created
- [ ] Alerts set up
- [ ] Uptime checks configured

#### 5. Security ✅
- [ ] Security scan passed
- [ ] Penetration testing done
- [ ] Secrets rotated
- [ ] Access controls configured

#### 6. Backup & Recovery ✅
- [ ] Database backups verified
- [ ] Rollback procedure tested
- [ ] Disaster recovery documented

### Transition Meeting Agenda

1. **Demo** (15 min)
   - Live demonstration of completed features
   - User acceptance validation

2. **Test Results** (10 min)
   - Review of all test reports
   - Coverage analysis
   - Performance benchmarks

3. **Open Issues** (10 min)
   - Review of known issues
   - Risk assessment
   - Mitigation plans

4. **Questions & Discussion** (10 min)
   - Technical team concerns
   - Product team feedback
   - Timeline adjustments

5. **Decision** (5 min)
   - Approve transition
   - Conditional approval (with follow-up items)
   - Reject transition (return to current phase)

### Approval Signatures

Technical Lead: _________________ Date: __________
Product Owner: _________________ Date: __________
QA Lead: _________________ Date: __________
Security Lead: _________________ Date: __________

### Final Decision

☐ APPROVED - Proceed to Phase [X+1]
☐ CONDITIONAL - Proceed with follow-up items:
   - [ ] Item 1
   - [ ] Item 2

☐ REJECTED - Return to Phase [X]
   Reason: _________________

Gate Keeper: _________________
Date: _________________
```

---

## Go/No-Go Decision Criteria

### Hard Stops (Must Pass)

These criteria must be 100% met for phase approval:

1. **Test Pass Rate**: 100% of all tests passing
2. **Code Coverage**: Minimum threshold met per service
3. **Critical Bugs**: Zero open critical or blocker bugs
4. **Security**: No unpatched critical vulnerabilities
5. **Performance**: All benchmarks met
6. **Documentation**: All required docs complete

### Soft Stops (Should Pass)

These criteria should be met; exceptions require approval:

1. **Code Review**: All comments resolved
2. **Code Style**: Linting rules followed (minor exceptions OK)
3. **Minor Bugs**: < 5 open minor bugs
4. **Performance**: Near-target performance acceptable
5. **Monitoring**: Basic monitoring in place

### Decision Matrix

| Criterion | Weight | Status | Score | Pass/Fail |
|-----------|--------|--------|-------|-----------|
| Unit Tests | 20% | 100% | 20 | ✅ |
| Integration Tests | 20% | 100% | 20 | ✅ |
| Functional Tests | 20% | 100% | 20 | ✅ |
| Code Coverage | 15% | 92% | 13.8 | ✅ |
| Security Scan | 15% | Pass | 15 | ✅ |
| Documentation | 10% | Complete | 10 | ✅ |
| **TOTAL** | 100% | - | **98.8** | **✅ PASS** |

**Threshold**: 90% to pass

---

## Phase Sign-Off Process

### Who Can Approve Each Gate

| Gate | Primary Approver | Secondary Approver | Escalation |
|------|-----------------|-------------------|------------|
| Unit Testing | Tech Lead | Senior Developer | Architect |
| Integration Testing | Tech Lead | QA Lead | DevOps Lead |
| Functional Testing | QA Lead | Product Owner | Engineering Manager |
| UAT | Product Owner | Business Stakeholder | VP Engineering |

### Sign-Off Requirements

**Unit Testing Gate**:
- Tech Lead signature
- Test execution report attached

**Integration Testing Gate**:
- Tech Lead signature
- QA Lead signature
- Integration test logs attached

**Functional Testing Gate**:
- QA Lead signature
- Product Owner signature
- Functional test report attached
- E2E test videos/screenshots attached

**UAT Gate**:
- Product Owner signature
- Business stakeholder signature
- UAT report attached
- User feedback summary attached

### Post-Approval Actions

After phase approval:

1. **Tag Release**: Create git tag for phase completion
   ```bash
   git tag -a phase-4-complete -m "Phase 4 approved on [DATE]"
   git push origin phase-4-complete
   ```

2. **Deploy to Staging**: Push approved code to staging environment

3. **Monitor**: Watch metrics for 24 hours

4. **Announce**: Notify team of successful phase completion

5. **Begin Next Phase**: Start development on next features

---

## Quality Gates Summary Table

| Phase | Gate 1 | Gate 2 | Gate 3 | Gate 4 | Status |
|-------|--------|--------|--------|--------|--------|
| Phase 1 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |
| Phase 2 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |
| Phase 3 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |
| Phase 4 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |
| Phase 5 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |
| Phase 6 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |
| Phase 7 | ⏳ | ⏳ | ⏳ | ⏳ | PENDING |

**Legend**:
- ⏳ PENDING = Not yet reached
- 🔴 FAILED = Did not pass gate
- 🟡 IN PROGRESS = Currently testing
- 🟢 PASSED = Gate approved

---

## Phase 0: Project Foundation & Business Model

### Phase 0 Overview

**Duration**: 2 weeks  
**Objective**: Establish project foundation, define business model, conduct competitive analysis, and create technical specification  
**Deliverables**: Project scaffold, business model canvas, competitive analysis report, technical specification document  

### 0.1 Business Model Definition

#### 0.1.1 Value Proposition Canvas

**For Riders (Passengers)**:
- Convenient, affordable transportation at fingertips
- Real-time driver tracking and ETA predictions
- Multiple vehicle options (economy to premium)
- Secure in-app payment and transparent pricing

**For Drivers**:
- Flexible earning opportunity with schedule autonomy
- Efficient routing and passenger matching
- Transparent fare structure and instant earnings
- Safety features and 24/7 support

#### 0.1.2 Revenue Model

| Revenue Stream | Description | Target Percentage |
|----------------|-------------|-------------------|
| **Commission (Platform Fee)** | 15-25% commission per completed trip | 60% |
| **Surge Pricing** | Dynamic pricing during high demand | 15% |
| **Driver Subscriptions** | Optional premium driver membership | 10% |
| **Advertising** | In-app promotional placements | 8% |
| **Data Services** | Aggregated mobility insights (B2B) | 7% |

#### 0.1.3 User Personas

**Rider Personas**:

1. **Urban Commuter** (Primary)
   - Age: 25-40
   - Uses app daily for work commute
   - Price-sensitive, values reliability
   - Key features: saved routes, payment history

2. **Occasional User** (Secondary)
   - Age: 18-65
   - Uses app 1-4 times monthly
   - Values convenience over price
   - Key features: easy booking, driver rating

3. **Premium User** (Tertiary)
   - Age: 30-55
   - High frequency, premium vehicle preference
   - Time-constrained, values comfort
   - Key features: luxury vehicles, priority matching

**Driver Personas**:

1. **Full-Time Driver**
   - Works 40+ hours weekly
   - Income-dependent on platform
   - Values: consistent orders, fair routing

2. **Part-Time Driver**
   - Works 10-20 hours weekly
   - Supplemental income focus
   - Values: flexible hours, bonus incentives

### 0.2 Core User Journeys

#### 0.2.1 Rider Booking Journey

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        RIDER BOOKING FLOW                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  [1. Open App] ──→ [2. Confirm Location] ──→ [3. Select Vehicle]       │
│         │                  │                        │                    │
│         │                  │                        │                    │
│         ▼                  ▼                        ▼                    │
│  [App Launch]      [GPS + Manual]         [Economy/Comfort/Premium]    │
│  [Auth Check]       [Location Pin]         [Price Comparison]           │
│                                                                          │
│         │                  │                        │                    │
│         │                  │                        │                    │
│         ▼                  ▼                        ▼                    │
│  [4. Review & Confirm] ──→ [5. Match Driver] ──→ [6. Track Driver]      │
│         │                                    │              │            │
│         │                                    │              │            │
│         ▼                                    ▼              ▼            │
│  [Promo Code]                          [Driver Found]    [Live ETA]     │
│  [Payment Method]                      [Driver Info]     [Map View]     │
│  [Fare Estimate]                       [Contact Option]  [Arrival Alert]│
│                                                                          │
│         │                  │                        │                    │
│         │                  │                        │                    │
│         ▼                  ▼                        ▼                    │
│  [7. Trip In Progress] ──→ [8. Trip Complete] ──→ [9. Payment & Rating]│
│         │                                    │              │            │
│         │                                    │              │            │
│         ▼                                    ▼              ▼            │
│  [Route Guidance]                    [Final Fare]     [Rate Driver]     │
│  [Driver Contact]                    [Receipt]        [Tip Option]      │
│  [Emergency Button]                  [Wallet Update]   [Feedback]        │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 0.2.2 Driver Lifecycle Journey

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        DRIVER LIFECYCLE FLOW                             │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  [Registration] ──→ [Documentation] ──→ [Vehicle Setup] ──→ [Approval] │
│         │                  │                    │               │       │
│         │                  │                    │               │       │
│         ▼                  ▼                    ▼               ▼       │
│  [Profile Create]    [License Upload]    [Car Details]    [Background] │
│  [Phone Verify]      [Insurance Upload]  [Photo Upload]   [Training]   │
│  [Email Verify]      [Background Check]  [Inspection]     [Activation] │
│                                                                          │
│         │                                                               │
│         ▼                                                               │
│  [Go Online] ──→ [Receive Requests] ──→ [Accept Trip] ──→ [Navigation] │
│         │                  │                    │               │       │
│         │                  │                    │               │       │
│         ▼                  ▼                    ▼               ▼       │
│  [Status Active]    [Order Queue]         [Passenger Info]  [Turn-by-  │
│  [Location Broadcast] [Filter Settings]   [Trip Details]     Turn GPS] │
│                                                                          │
│         │                                                               │
│         ▼                                                               │
│  [Pickup Passenger] ──→ [Trip In Progress] ──→ [Complete Trip] ──→ ... │
│         │                        │                    │                 │
│         │                        │                    │                 │
│         ▼                        ▼                    ▼                 │
│  [Confirm Arrival]         [Monitor Route]      [End Trip]              │
│  [Passenger Verify]       [Passenger Contact]   [Collect Payment]       │
│  [Start Meter]            [Handle Issues]       [Rate Passenger]        │
│                                                    [Next Request]        │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 0.3 Feature Prioritization Matrix

#### 0.3.1 MoSCoW Classification

**Must Have (MVP)**:
- User authentication (phone/email)
- Driver registration and approval
- Trip booking and matching
- Real-time driver tracking
- In-app payment (wallet system for development)
- Rating and feedback system
- Push notifications

**Should Have**:
- Promo codes and discounts
- Scheduled rides
- Multiple payment methods (simulated in development)
- Driver earnings dashboard
- Rider trip history

**Could Have**:
- Carpooling/ridesharing
- Driver subscription tiers
- In-app messaging
- Ride scheduling reminders

**Won't Have (This Phase)**:
- International payment gateways
- Multi-country support
- Machine learning features
- Open API platform

#### 0.3.2 Technical Dependencies Matrix

```
Feature A ──depends on──> [Feature B] ──depends on──> [Feature C]

Booking Flow ──depends on──> [Auth] + [Pricing] + [Driver Status]

Payment Processing ──depends on──> [Auth] + [Trip Completion] + [Payment Gateway]

Driver Matching ──depends on──> [Location Service] + [Driver Availability]
```

### 0.4 Project Scaffold Creation

#### 0.4.1 Repository Structure

```bash
uber-clone/
├── README.md
├── LICENSE
├── .gitignore
├── docker-compose.yml
├── Makefile
├── docs/
│   ├── SPEC.md
│   ├── API.md
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT.md
├── infrastructure/
│   ├── local/
│   │   ├── postgres/
│   │   ├── redis/
│   │   └── mongodb/
│   └── nginx/
├── services/
│   ├── user-service/
│   ├── driver-service/
│   ├── trip-service/
│   ├── pricing-service/
│   ├── payment-service/
│   ├── notification-service/
│   └── api-gateway/
├── apps/
│   ├── rider-app/
│   ├── driver-app/
│   └── admin-dashboard/
└── shared/
    ├── proto/
    ├── utils/
    └── constants/
```

#### 0.4.2 Initial Repository Setup

```bash
git init uber-clone
cd uber-clone

# Create branch strategy
git checkout -b main
git checkout -b develop
git checkout -b feature/business-model
git checkout -b feature/infrastructure

# Initial commit with README
git add README.md
git commit -m "docs: initial project structure"
```

#### 0.4.3 Development Environment Configuration

**Local Development Stack (100% Free)**:

| Component | Tool | Version | Purpose |
|-----------|------|---------|---------|
| Container Runtime | Docker Desktop | 24.0+ | Local container orchestration |
| Database | PostgreSQL | 16+ | Primary relational database |
| Cache | Redis | 7+ | Session and data caching |
| Document Store | MongoDB | 7+ | Log and event storage |
| Message Queue | RabbitMQ | 3.12+ | Async communication |
| API Gateway | Kong | 3.5+ | API routing and auth |
| Service Mesh | Istio | 1.19+ | Inter-service communication |
| Monitoring | Prometheus + Grafana | Latest | Metrics and visualization |

### 0.5 Phase 0 Acceptance Criteria

- [ ] Business model canvas completed with revenue projections
- [ ] User personas documented with detailed characteristics
- [ ] Core user journeys mapped with all decision points
- [ ] Feature prioritization matrix created (MoSCoW)
- [ ] Repository structure initialized with all directories
- [ ] Docker Compose configuration created for local infrastructure
- [ ] Git workflow established with branch protection rules
- [ ] Development toolchain documented and verified
- [ ] Initial README with project overview and contribution guidelines
- [ ] Technology stack decision log with rationale

---

## Phase 1: Architecture & Infrastructure

### Phase 1 Overview

**Duration**: 3 weeks  
**Prerequisites**: Phase 0 completion  
**Objective**: Design and implement system architecture with local infrastructure  
**Deliverables**: Database schemas, API contracts, infrastructure configuration, service mesh  

### 1.1 System Architecture Design

#### 1.1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           CLIENT LAYER                                    │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐ │
│  │  Rider App   │  │  Driver App  │  │ Admin Panel  │  │  Web App    │ │
│  │  (iOS/Android│  │  (iOS/Android│  │  (React)     │  │  (PWA)      │ │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬─────┘ │
│         │                 │                 │                  │       │
│         └─────────────────┼─────────────────┼──────────────────┘       │
│                           │                   │                           │
│                           ▼                   │                           │
│                  ┌──────────────────┐        │                           │
│                  │   API Gateway    │◄───────┘                           │
│                  │      (Kong)      │                                    │
│                  └────────┬─────────┘                                    │
│                           │                                              │
│         ┌─────────────────┼─────────────────┐                            │
│         │                 │                 │                            │
│         ▼                 ▼                 ▼                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                     │
│  │ REST/gRPC   │  │   WebSocket  │  │   GraphQL   │                     │
│  │  Gateway    │  │   Gateway    │  │  (Optional) │                     │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘                     │
│         │                │                │                              │
└─────────┼────────────────┼────────────────┼──────────────────────────────┘
          │                │                │
          ▼                ▼                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         SERVICE LAYER                                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                  │
│  │  User Service │  │ Driver Service│ │  Trip Service │                 │
│  │   (Go)        │  │   (Go)        │  │   (Go)        │                 │
│  │   :8001       │  │   :8002       │  │   :8003       │                 │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘                  │
│         │                 │                 │                            │
│  ┌──────┴─────────────────┴─────────────────┴──────┐                   │
│  │                    SERVICE MESH (Istio)           │                   │
│  │                  mTLS + Traffic Management        │                   │
│  └──────┬─────────────────┬─────────────────┬──────┘                   │
│         │                 │                 │                            │
│         ▼                 ▼                 ▼                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                  │
│  │Pricing Service│  │Notification  │  │   Map Service│                  │
│  │   (Go)        │  │   Service     │  │   (Go)       │                  │
│  │   :8004       │  │   (Go)        │  │   :8006      │                  │
│  └──────────────┘  │   :8005       │  └──────────────┘                  │
│                    └──────────────┘                                      │
│                                                                          │
│  ┌──────────────────────────────────────────────────┐                   │
│  │           Asynchronous Event Bus (Kafka)         │                   │
│  │    user-events | trip-events | driver-events     │                   │
│  └──────────────────────────────────────────────────┘                   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       DATA LAYER                                         │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                  │
│  │  PostgreSQL   │  │    Redis     │  │   MongoDB     │                  │
│  │  (Primary DB) │  │   (Cache)    │  │ (Logs/Events) │                  │
│  │   :5432       │  │   :6379      │  │   :27017      │                  │
│  └──────────────┘  └──────────────┘  └──────────────┘                  │
│                                                                          │
│  ┌──────────────────────────────────────────────────┐                   │
│  │         Local Object Storage (MinIO)             │                   │
│  │      (Images, Documents, Driver Photos)          │                   │
│  └──────────────────────────────────────────────────┘                   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 1.1.2 Microservices Design Principles

**Each microservice follows Hexagonal Architecture**:

```go
// Service Directory Structure
service-name/
├── cmd/
│   └── server/
│       └── main.go              // Application entry point
├── internal/
│   ├── domain/                  // Business entities
│   │   ├── entity/
│   │   ├── vo/                  // Value objects
│   │   └── event/
│   ├── usecase/                 // Business logic
│   │   ├── CreateOrder.go
│   │   └── CancelOrder.go
│   ├── repository/              // Data access interfaces
│   │   ├── OrderRepository.go
│   │   └── UserRepository.go
│   └── handler/                 // API handlers
│       ├── grpc/
│       └── http/
├── pkg/
│   ├── logger/
│   ├── validator/
│   └── middleware/
├── migrations/                  // Database migrations
├── config/
│   └── config.yaml
├── proto/                       // gRPC definitions
├── Makefile
├── Dockerfile
└── docker-compose.yml
```

### 1.2 Database Schema Design

#### 1.2.1 User Service Database

```sql
-- Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255),  -- bcrypt hashed
    full_name VARCHAR(100) NOT NULL,
    profile_picture_url TEXT,
    preferred_language VARCHAR(10) DEFAULT 'en',
    preferred_currency VARCHAR(3) DEFAULT 'USD',
    notification_enabled BOOLEAN DEFAULT true,
    marketing_consent BOOLEAN DEFAULT false,
    status VARCHAR(20) DEFAULT 'active',  -- active, suspended, deleted
    email_verified BOOLEAN DEFAULT false,
    phone_verified BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

-- User Addresses Table
CREATE TABLE user_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address_type VARCHAR(20) NOT NULL,  -- home, work, favorite
    address_line TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100),
    country VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User Sessions Table (for JWT refresh tokens)
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(255) NOT NULL,
    device_info JSONB,
    ip_address INET,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMP
);

-- Verification Codes Table
CREATE TABLE verification_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    phone_number VARCHAR(20) NOT NULL,
    email VARCHAR(255),
    code VARCHAR(6) NOT NULL,
    type VARCHAR(20) NOT NULL,  -- login, registration, password_reset
    attempts INTEGER DEFAULT 0,
    expires_at TIMESTAMP NOT NULL,
    verified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX idx_users_phone ON users(phone_number);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_user_addresses_user ON user_addresses(user_id);
CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_sessions_expires ON user_sessions(expires_at);
CREATE INDEX idx_verification_phone ON verification_codes(phone_number, type);
```

#### 1.2.2 Driver Service Database

```sql
-- Drivers Table
CREATE TABLE drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id),
    license_number VARCHAR(50) NOT NULL,
    license_front_url TEXT,
    license_back_url TEXT,
    license_expiry DATE NOT NULL,
    insurance_policy VARCHAR(100),
    insurance_expiry DATE,
    vehicle_id UUID REFERENCES vehicles(id),
    rating DECIMAL(3, 2) DEFAULT 5.00,
    total_trips INTEGER DEFAULT 0,
    acceptance_rate DECIMAL(5, 2) DEFAULT 100.00,
    onlinestatus VARCHAR(20) DEFAULT 'offline',  -- offline, online, busy
    current_latitude DECIMAL(10, 8),
    current_longitude DECIMAL(11, 8),
    current_location_updated_at TIMESTAMP,
    verification_status VARCHAR(20) DEFAULT 'pending',  -- pending, approved, rejected
    verification_notes TEXT,
    approved_at TIMESTAMP,
    approved_by UUID REFERENCES admins(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Vehicles Table
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    make VARCHAR(50) NOT NULL,
    model VARCHAR(50) NOT NULL,
    year INTEGER NOT NULL,
    color VARCHAR(30) NOT NULL,
    license_plate VARCHAR(20) UNIQUE NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL,  -- economy, comfort, premium, suv
    registration_number VARCHAR(50) NOT NULL,
    registration_expiry DATE,
    front_photo_url TEXT,
    back_photo_url TEXT,
    interior_photo_url TEXT,
    status VARCHAR(20) DEFAULT 'active',  -- active, inactive, suspended
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Driver Earnings Table
CREATE TABLE driver_earnings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id),
    trip_id UUID NOT NULL REFERENCES trips(id),
    gross_amount DECIMAL(10, 2) NOT NULL,
    platform_fee DECIMAL(10, 2) NOT NULL,
    net_amount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',  -- pending, approved, paid
    payment_date TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Driver Payout Table
CREATE TABLE driver_payouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id),
    amount DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(20),
    transaction_id VARCHAR(100),
    status VARCHAR(20) DEFAULT 'pending',  -- pending, processing, completed, failed
    processed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX idx_drivers_user ON drivers(user_id);
CREATE INDEX idx_drivers_status ON drivers(verification_status, onlinestatus);
CREATE INDEX idx_drivers_location ON drivers(current_latitude, current_longitude);
CREATE INDEX idx_vehicles_driver ON vehicles(driver_id);
CREATE INDEX idx_vehicles_plate ON vehicles(license_plate);
CREATE INDEX idx_earnings_driver ON driver_earnings(driver_id, created_at);
CREATE INDEX idx_payouts_driver ON driver_payouts(driver_id, status);
```

#### 1.2.3 Trip Service Database

```sql
-- Trips Table
CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rider_id UUID NOT NULL REFERENCES users(id),
    driver_id UUID REFERENCES drivers(id),
    pickup_address TEXT NOT NULL,
    pickup_latitude DECIMAL(10, 8) NOT NULL,
    pickup_longitude DECIMAL(11, 8) NOT NULL,
    dropoff_address TEXT NOT NULL,
    dropoff_latitude DECIMAL(10, 8) NOT NULL,
    dropoff_longitude DECIMAL(11, 8) NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'requested',  -- requested, confirmed, arrived, started, completed, cancelled
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    cancelled_by UUID,
    cancellation_reason TEXT,
    distance_km DECIMAL(8, 2),
    duration_minutes INTEGER,
    estimated_pickup_time TIMESTAMP,
    actual_pickup_time TIMESTAMP,
    route_polyline TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Trip Pricing Table
CREATE TABLE trip_pricing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    base_fare DECIMAL(10, 2) NOT NULL,
    distance_fare DECIMAL(10, 2) NOT NULL,
    time_fare DECIMAL(10, 2) NOT NULL,
    surge_multiplier DECIMAL(3, 2) DEFAULT 1.00,
    discount_amount DECIMAL(10, 2) DEFAULT 0,
    promo_code VARCHAR(50),
    subtotal DECIMAL(10, 2) NOT NULL,
    total DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Ratings Table
CREATE TABLE ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    from_user_id UUID NOT NULL REFERENCES users(id),
    to_user_id UUID NOT NULL REFERENCES users(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    rating_type VARCHAR(20) NOT NULL,  -- rider_to_driver, driver_to_rider
    comment TEXT,
    tags JSONB,  -- ["clean_car", "friendly", "safe"]
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Cancellation Rules Table
CREATE TABLE cancellation_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_type VARCHAR(20) NOT NULL,  -- rider, driver
    time_window_minutes INTEGER NOT NULL,
    fee_amount DECIMAL(10, 2),
    fee_percentage DECIMAL(5, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX idx_trips_rider ON trips(rider_id, status);
CREATE INDEX idx_trips_driver ON trips(driver_id, status);
CREATE INDEX idx_trips_status ON trips(status);
CREATE INDEX idx_trips_requested ON trips(requested_at);
CREATE INDEX idx_pricing_trip ON trip_pricing(trip_id);
CREATE INDEX idx_ratings_trip ON ratings(trip_id);
CREATE INDEX idx_ratings_from_user ON ratings(from_user_id);
```

#### 1.2.4 Payment Service Database

```sql
-- Payment Methods Table
CREATE TABLE payment_methods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,  -- card, wallet, bank
    provider VARCHAR(20),  -- visa, mastercard, etc.
    last_four VARCHAR(4),
    expiry_month INTEGER,
    expiry_year INTEGER,
    is_default BOOLEAN DEFAULT false,
    is_verified BOOLEAN DEFAULT true,  -- Development: always true
    provider_token TEXT,  -- Encrypted token from payment provider
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Wallet Table
CREATE TABLE wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    balance DECIMAL(12, 2) DEFAULT 0.00,
    currency VARCHAR(3) DEFAULT 'USD',
    status VARCHAR(20) DEFAULT 'active',  -- active, suspended, closed
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Wallet Transactions Table
CREATE TABLE wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    trip_id UUID REFERENCES trips(id),
    type VARCHAR(20) NOT NULL,  -- credit, debit, refund, bonus
    amount DECIMAL(10, 2) NOT NULL,
    balance_before DECIMAL(12, 2) NOT NULL,
    balance_after DECIMAL(12, 2) NOT NULL,
    description TEXT,
    reference_id VARCHAR(100),  -- External transaction ID
    status VARCHAR(20) DEFAULT 'completed',  -- pending, completed, failed, reversed
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Promo Codes Table
CREATE TABLE promo_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    type VARCHAR(20) NOT NULL,  -- percentage, fixed, credit
    value DECIMAL(10, 2) NOT NULL,
    min_order_amount DECIMAL(10, 2),
    max_discount DECIMAL(10, 2),
    usage_limit INTEGER,  -- Total uses allowed
    user_usage_limit INTEGER DEFAULT 1,  -- Per user limit
    current_usage_count INTEGER DEFAULT 0,
    valid_from TIMESTAMP NOT NULL,
    valid_until TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Promo Code Usage Table
CREATE TABLE promo_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promo_id UUID NOT NULL REFERENCES promo_codes(id),
    user_id UUID NOT NULL REFERENCES users(id),
    trip_id UUID REFERENCES trips(id),
    discount_amount DECIMAL(10, 2) NOT NULL,
    used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(promo_id, user_id)
);

-- Indexes
CREATE INDEX idx_payment_methods_user ON payment_methods(user_id);
CREATE INDEX idx_wallets_user ON wallets(user_id);
CREATE INDEX idx_wallet_tx_wallet ON wallet_transactions(wallet_id, created_at);
CREATE INDEX idx_promo_code ON promo_codes(code);
CREATE INDEX idx_promo_usage_user ON promo_usage(user_id);
```

### 1.3 API Contract Design

#### 1.3.1 API Gateway Configuration

**Kong Declarative Configuration (kong.yml)**:

```yaml
_format_version: "3.0"
_transform: true

services:
  # User Service
  - name: user-service
    url: http://user-service:8001
    routes:
      - name: user-api
        paths:
          - /api/v1/users
        methods:
          - GET
          - POST
          - PUT
          - DELETE
        strip_path: false

  # Driver Service
  - name: driver-service
    url: http://driver-service:8002
    routes:
      - name: driver-api
        paths:
          - /api/v1/drivers
        strip_path: false

  # Trip Service
  - name: trip-service
    url: http://trip-service:8003
    routes:
      - name: trip-api
        paths:
          - /api/v1/trips
        strip_path: false

  # Pricing Service
  - name: pricing-service
    url: http://pricing-service:8004
    routes:
      - name: pricing-api
        paths:
          - /api/v1/pricing
        strip_path: false

  # Payment Service
  - name: payment-service
    url: http://payment-service:8005
    routes:
      - name: payment-api
        paths:
          - /api/v1/payments
        strip_path: false

plugins:
  # JWT Authentication
  - name: jwt
    config:
      uri_param_names:
        - token
      cookie_names: []

  # Rate Limiting
  - name: rate-limiting
    config:
      minute: 100
      policy: redis
      redis_host: redis
      redis_port: 6379

  # CORS
  - name: cors
    config:
      origins:
        - "*"
      methods:
        - GET
        - POST
        - PUT
        - DELETE
        - PATCH
        - OPTIONS
      headers:
        - Accept
        - Authorization
        - Content-Type
      credentials: true
      max_age: 3600

  # Request Transformer
  - name: request-transformer
    config:
      add:
        headers:
          - X-Service-Name:kong
```

#### 1.3.2 REST API Endpoints

**User Service API (v1)**:

```yaml
openapi: 3.0.0
info:
  title: User Service API
  version: 1.0.0
  description: User authentication and profile management

servers:
  - url: /api/v1/users
    description: User Service Gateway

paths:
  /auth/register:
    post:
      summary: Register new user
      tags: [Authentication]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/RegisterRequest'
      responses:
        '201':
          description: User registered successfully
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/AuthResponse'
        '400':
          $ref: '#/components/responses/BadRequest'

  /auth/login:
    post:
      summary: User login
      tags: [Authentication]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/LoginRequest'
      responses:
        '200':
          description: Login successful
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/AuthResponse'

  /auth/verify-phone:
    post:
      summary: Verify phone number with OTP
      tags: [Authentication]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/PhoneVerifyRequest'
      responses:
        '200':
          description: Phone verified successfully

  /auth/refresh:
    post:
      summary: Refresh access token
      tags: [Authentication]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/RefreshTokenRequest'
      responses:
        '200':
          description: Token refreshed
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/AuthResponse'

  /profile:
    get:
      summary: Get current user profile
      tags: [Profile]
      security:
        - BearerAuth: []
      responses:
        '200':
          description: User profile
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/UserProfile'

    put:
      summary: Update user profile
      tags: [Profile]
      security:
        - BearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/UpdateProfileRequest'
      responses:
        '200':
          description: Profile updated

  /addresses:
    get:
      summary: Get user addresses
      tags: [Profile]
      security:
        - BearerAuth: []
      responses:
        '200':
          description: List of addresses
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Address'

    post:
      summary: Add new address
      tags: [Profile]
      security:
        - BearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateAddressRequest'
      responses:
        '201':
          description: Address added

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

  schemas:
    RegisterRequest:
      type: object
      required:
        - phone_number
        - password
        - full_name
      properties:
        phone_number:
          type: string
          example: "+1234567890"
        email:
          type: string
          format: email
        password:
          type: string
          minLength: 8
        full_name:
          type: string
        referral_code:
          type: string

    LoginRequest:
      type: object
      required:
        - phone_number
        - password
      properties:
        phone_number:
          type: string
        password:
          type: string

    PhoneVerifyRequest:
      type: object
      required:
        - phone_number
        - code
      properties:
        phone_number:
          type: string
        code:
          type: string
          minLength: 6
          maxLength: 6

    RefreshTokenRequest:
      type: object
      required:
        - refresh_token
      properties:
        refresh_token:
          type: string

    AuthResponse:
      type: object
      properties:
        access_token:
          type: string
        refresh_token:
          type: string
        expires_in:
          type: integer
        user:
          $ref: '#/components/schemas/UserProfile'

    UserProfile:
      type: object
      properties:
        id:
          type: string
          format: uuid
        phone_number:
          type: string
        email:
          type: string
        full_name:
          type: string
        profile_picture_url:
          type: string
        preferred_language:
          type: string
        preferred_currency:
          type: string
        created_at:
          type: string
          format: date-time

    UpdateProfileRequest:
      type: object
      properties:
        full_name:
          type: string
        email:
          type: string
        profile_picture_url:
          type: string
        preferred_language:
          type: string
        preferred_currency:
          type: string

    Address:
      type: object
      properties:
        id:
          type: string
          format: uuid
        address_type:
          type: string
          enum: [home, work, favorite]
        address_line:
          type: string
        city:
          type: string
        state:
          type: string
        country:
          type: string
        postal_code:
          type: string
        latitude:
          type: number
        longitude:
          type: number
        is_default:
          type: boolean

    CreateAddressRequest:
      type: object
      required:
        - address_type
        - address_line
        - latitude
        - longitude
      properties:
        address_type:
          type: string
          enum: [home, work, favorite]
        address_line:
          type: string
        city:
          type: string
        state:
          type: string
        country:
          type: string
        postal_code:
          type: string
        latitude:
          type: number
        longitude:
          type: number
        is_default:
          type: boolean

  responses:
    BadRequest:
      description: Bad request
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/Error'

    Error:
      type: object
      properties:
        error:
          type: object
          properties:
            code:
              type: string
            message:
              type: string
            details:
              type: array
              items:
                type: string
```

#### 1.3.3 WebSocket Events

**Trip Tracking WebSocket Protocol**:

```typescript
// Connection
ws://localhost:8000/ws/trip/{trip_id}?token={jwt_token}

// Client -> Server Events
interface ClientEvents {
  'subscribe_trip': { trip_id: string }
  'unsubscribe_trip': { trip_id: string }
  'driver_location': {
    latitude: number
    longitude: number
    heading: number
    speed: number
    timestamp: string
  }
  'ping': {}
}

// Server -> Client Events
interface ServerEvents {
  'trip_status_changed': {
    trip_id: string
    status: 'confirmed' | 'arrived' | 'started' | 'completed'
    timestamp: string
  }
  'driver_location_update': {
    latitude: number
    longitude: number
    eta_minutes: number
    distance_km: number
    heading: number
    speed: number
    timestamp: string
  }
  'driver_info': {
    name: string
    phone: string
    photo_url: string
    rating: number
    vehicle: {
      make: string
      model: string
      color: string
      license_plate: string
    }
  }
  'eta_update': {
    pickup_eta: number
    dropoff_eta: number
  }
  'pong': {}
}
```

### 1.4 Infrastructure Configuration

#### 1.4.1 Docker Compose Setup

```yaml
version: '3.8'

services:
  # PostgreSQL - Primary Database
  postgres:
    image: postgres:16-alpine
    container_name: uber-clone-postgres
    environment:
      POSTGRES_DB: uber_clone
      POSTGRES_USER: uber_user
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-dev_password_123}
      POSTGRES_INITDB_ARGS: "-E UTF8"
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./infrastructure/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U uber_user -d uber_clone"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - uber-network

  # Redis - Cache and Session Store
  redis:
    image: redis:7-alpine
    container_name: uber-clone-redis
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD:-redis_dev_pass}
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD:-redis_dev_pass}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - uber-network

  # MongoDB - Logs and Events
  mongodb:
    image: mongo:7
    container_name: uber-clone-mongodb
    environment:
      MONGO_INITDB_ROOT_USERNAME: mongo_admin
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_PASSWORD:-mongo_dev_pass}
      MONGO_INITDB_DATABASE: uber_logs
    ports:
      - "27017:27017"
    volumes:
      - mongodb_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - uber-network

  # RabbitMQ - Message Queue
  rabbitmq:
    image: rabbitmq:3.12-management-alpine
    container_name: uber-clone-rabbitmq
    environment:
      RABBITMQ_DEFAULT_USER: uber_admin
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_PASSWORD:-rabbitmq_dev_pass}
    ports:
      - "5672:5672"   # AMQP
      - "15672:15672" # Management UI
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "check_running"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - uber-network

  # Kong - API Gateway
  kong:
    image: kong:3.5
    container_name: uber-clone-kong
    environment:
      KONG_DATABASE: "off"
      KONG_DECLARATIVE_CONFIG: /kong/kong.yml
      KONG_PROXY_ACCESS_LOG: /dev/stdout
      KONG_ADMIN_ACCESS_LOG: /dev/stdout
      KONG_PROXY_ERROR_LOG: /dev/stderr
      KONG_ADMIN_ERROR_LOG: /dev/stderr
      KONG_ADMIN_LISTEN: 0.0.0.0:8001
    ports:
      - "8000:8000"   # HTTP
      - "8443:8443"   # HTTPS
      - "8001:8001"   # Admin API
    volumes:
      - ./infrastructure/kong/kong.yml:/kong/kong.yml:ro
    depends_on:
      - redis
    networks:
      - uber-network

  # Prometheus - Metrics
  prometheus:
    image: prom/prometheus:latest
    container_name: uber-clone-prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
    ports:
      - "9090:9090"
    volumes:
      - ./infrastructure/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prometheus_data:/prometheus
    networks:
      - uber-network

  # Grafana - Dashboards
  grafana:
    image: grafana/grafana:latest
    container_name: uber-clone-grafana
    environment:
      GF_SECURITY_ADMIN_USER: admin
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD:-admin123}
      GF_USERS_ALLOW_SIGN_UP: false
    ports:
      - "3000:3000"
    volumes:
      - grafana_data:/var/lib/grafana
      - ./infrastructure/grafana/provisioning:/etc/grafana/provisioning:ro
    depends_on:
      - prometheus
    networks:
      - uber-network

  # MinIO - Object Storage (S3-compatible)
  minio:
    image: minio/minio:latest
    container_name: uber-clone-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minio_admin
      MINIO_ROOT_PASSWORD: ${MINIO_PASSWORD:-minio_dev_pass}
    ports:
      - "9000:9000"   # API
      - "9001:9001"   # Console
    volumes:
      - minio_data:/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:9000/minio/health/live"]
      interval: 30s
      timeout: 20s
      retries: 3
    networks:
      - uber-network

volumes:
  postgres_data:
  redis_data:
  mongodb_data:
  rabbitmq_data:
  prometheus_data:
  grafana_data:
  minio_data:

networks:
  uber-network:
    driver: bridge
    name: uber-clone-network
```

#### 1.4.2 Makefile Commands

```makefile
# Development Commands
.PHONY: setup dev stop clean logs

setup: ## Setup development environment
	docker compose up -d
	@echo "Waiting for services to be healthy..."
	@sleep 10
	@docker compose ps

dev: ## Start development environment
	docker compose up -d

stop: ## Stop development environment
	docker compose down

clean: ## Clean up containers and volumes
	docker compose down -v
	docker system prune -f

logs: ## View logs
	docker compose logs -f

# Database Commands
.PHONY: db-migrate db-rollback db-reset

db-migrate: ## Run database migrations
	docker compose exec postgres psql -U uber_user -d uber_clone -f /docker-entrypoint-initdb.d/init.sql

db-reset: ## Reset database
	docker compose exec postgres psql -U uber_user -d uber_clone -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# Service Commands
.PHONY: service-build service-logs

service-build: ## Build all services
	docker build -t uber-clone/user-service:latest ./services/user-service
	docker build -t uber-clone/driver-service:latest ./services/driver-service
	docker build -t uber-clone/trip-service:latest ./services/trip-service

service-logs: ## View service logs
	docker compose logs -f user-service driver-service trip-service

# Testing Commands
.PHONY: test test-unit test-integration

test: ## Run all tests
	@echo "Running unit tests..."
	cd services/user-service && go test ./...
	@echo "Running integration tests..."

test-unit: ## Run unit tests only
	cd services/user-service && go test -v ./internal/usecase/...

test-integration: ## Run integration tests
	docker compose -f docker-compose.test.yml up -d
	sleep 30
	docker compose -f docker-compose.test.yml run test-runner

# Utility Commands
.PHONY: health-check db-console redis-cli

health-check: ## Check service health
	@curl -s http://localhost:8000/health || echo "Gateway not ready"
	@docker compose exec postgres pg_isready -U uber_user -d uber_clone || echo "Postgres not ready"
	@docker compose exec redis redis-cli -a ${REDIS_PASSWORD:-redis_dev_pass} ping || echo "Redis not ready"

db-console: ## Connect to PostgreSQL
	docker compose exec postgres psql -U uber_user -d uber_clone

redis-cli: ## Connect to Redis
	docker compose exec redis redis-cli -a ${REDIS_PASSWORD:-redis_dev_pass}
```

### 1.5 Phase 1 Acceptance Criteria

- [ ] All database schemas implemented with migrations
- [ ] API gateway configured and routing correctly
- [ ] All microservices scaffolding created
- [ ] Docker Compose environment fully operational
- [ ] Service discovery working between microservices
- [ ] Redis caching configured for all services
- [ ] MongoDB connection for logs and events
- [ ] RabbitMQ exchanges and queues defined
- [ ] Prometheus metrics collection configured
- [ ] Grafana dashboards provisioned
- [ ] MinIO object storage configured
- [ ] Health check endpoints implemented on all services
- [ ] API documentation generated (Swagger/OpenAPI)
- [ ] gRPC protobuf definitions created
- [ ] Service-to-service authentication configured (mTLS)

---

## Phase 2: Core Backend Services

### Phase 2 Overview

**Duration**: 4 weeks  
**Prerequisites**: Phase 1 completion  
**Objective**: Implement all backend microservices with business logic  
**Deliverables**: Complete user, driver, trip, pricing, notification, and map services  

### 2.1 User Service Implementation

#### 2.1.1 Service Specification

```go
// User Service Configuration
type Config struct {
    DatabaseURL     string
    RedisURL        string
    JWTSecret       string
    SMSProvider     string  // Development: mock
    EmailProvider   string  // Development: mock
    VerifyCodeTTL   time.Duration  // 5 minutes
    MaxLoginAttempts int     // 5 attempts
    LockoutDuration  time.Duration  // 30 minutes
}

// Service Interface
type UserService interface {
    // Authentication
    Register(ctx context.Context, req *RegisterRequest) (*AuthResponse, error)
    Login(ctx context.Context, req *LoginRequest) (*AuthResponse, error)
    VerifyPhone(ctx context.Context, req *PhoneVerifyRequest) error
    RefreshToken(ctx context.Context, refreshToken string) (*AuthResponse, error)
    Logout(ctx context.Context, userID string) error
    
    // Profile Management
    GetProfile(ctx context.Context, userID string) (*UserProfile, error)
    UpdateProfile(ctx context.Context, userID string, req *UpdateProfileRequest) (*UserProfile, error)
    UploadAvatar(ctx context.Context, userID string, file []byte) (string, error)
    DeleteAccount(ctx context.Context, userID string) error
    
    // Address Management
    GetAddresses(ctx context.Context, userID string) ([]*Address, error)
    CreateAddress(ctx context.Context, userID string, req *CreateAddressRequest) (*Address, error)
    UpdateAddress(ctx context.Context, userID, addressID string, req *UpdateAddressRequest) (*Address, error)
    DeleteAddress(ctx context.Context, userID, addressID string) error
    SetDefaultAddress(ctx context.Context, userID, addressID string) error
    
    // Verification
    SendVerificationCode(ctx context.Context, phoneNumber string) error
}
```

#### 2.1.2 Authentication Flow (Development Mode)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    DEVELOPMENT AUTHENTICATION FLOW                       │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  [1. Registration]                                                       │
│                                                                          │
│  Phone Number ──→ [Generate Code: 123456] ──→ [Store in Redis]          │
│                        │                          │                      │
│                        │                          ▼                      │
│                        │              ┌─────────────────────┐            │
│                        │              │ Key: verify:{phone} │            │
│                        │              │ Value: {123456}    │            │
│                        │              │ TTL: 5 minutes     │            │
│                        │              └─────────────────────┘            │
│                        │                                                 │
│                        ▼                                                 │
│  [2. Verification]                                                      │
│                                                                          │
│  User Code ──→ [Retrieve from Redis] ──→ [Compare] ──→ [Match]          │
│                             │                         │                  │
│                             │                         ▼                  │
│                             │               [Create User Record]        │
│                             │               [Return Auth Tokens]        │
│                             │                                                 │
│                             ▼                                                 │
│                    [No Match] ──→ [Return Error]                          │
│                                                                          │
│  [3. Development Bypass]                                                 │
│                                                                          │
│  If DEV_MODE=true:                                                       │
│  - Any 6-digit code accepted                                             │
│  - Auto-create user after 3 seconds                                      │
│  - No SMS/Email sent (logged to console)                                 │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 2.1.3 Implementation Checklist

**Authentication Module**:
- [ ] Phone number validation with country code
- [ ] Password hashing with bcrypt (cost factor: 12)
- [ ] JWT access token generation (RS256 algorithm)
- [ ] JWT refresh token with rotation
- [ ] Redis-based verification code storage
- [ ] Rate limiting on verification attempts
- [ ] Account lockout after failed attempts
- [ ] Development bypass flag for testing

**Profile Module**:
- [ ] Profile CRUD operations
- [ ] Avatar upload to MinIO
- [ ] Image compression and thumbnail generation
- [ ] Email/phone uniqueness validation
- [ ] Soft delete with 30-day retention
- [ ] GDPR data export functionality

**Address Module**:
- [ ] Geocoding integration (OpenStreetMap/Nominatim for dev)
- [ ] Address validation
- [ ] Default address management
- [ ] Distance calculation between addresses

### 2.2 Driver Service Implementation

#### 2.2.1 Service Specification

```go
type DriverService interface {
    // Registration Flow
    Register(ctx context.Context, req *DriverRegistrationRequest) error
    SubmitDocuments(ctx context.Context, driverID string, docs *DocumentSubmission) error
    GetVerificationStatus(ctx context.Context, driverID string) (*VerificationStatus, error)
    ApproveDriver(ctx context.Context, driverID, adminID string, notes string) error
    RejectDriver(ctx context.Context, driverID, adminID string, reason string) error
    
    // Vehicle Management
    AddVehicle(ctx context.Context, driverID string, req *AddVehicleRequest) (*Vehicle, error)
    UpdateVehicle(ctx context.Context, driverID, vehicleID string, req *UpdateVehicleRequest) (*Vehicle, error)
    SetPrimaryVehicle(ctx context.Context, driverID, vehicleID string) error
    
    // Status Management
    GoOnline(ctx context.Context, driverID string, location *Location) error
    GoOffline(ctx context.Context, driverID string) error
    UpdateLocation(ctx context.Context, driverID string, location *Location) error
    GetNearbyDrivers(ctx context.Context, lat, lng float64, radiusKm float64, vehicleType string) ([]*DriverInfo, error)
    
    // Earnings
    GetEarnings(ctx context.Context, driverID string, period *DateRange) (*EarningsSummary, error)
    GetWeeklyEarning(ctx context.Context, driverID string) (*WeeklyEarning, error)
    RequestPayout(ctx context.Context, driverID string, amount float64) (*PayoutRequest, error)
}
```

#### 2.2.2 Location Tracking Architecture

```go
// Location Update Flow
type LocationService interface {
    UpdateDriverLocation(ctx context.Context, driverID string, loc *Location) error
    
    // Geospatial Queries
    FindNearbyDrivers(ctx context.Context, lat, lng float64, radiusKm float64) ([]*DriverLocation, error)
    GetDriverLocation(ctx context.Context, driverID string) (*DriverLocation, error)
}

// Redis Geospatial Index
// Key: driver:locations:{vehicle_type}
// Command: GEOADD driver:locations:economy -122.4194 37.7749 "driver-uuid-1"
// Command: GEORADIUS driver:locations:economy -122.4194 37.7749 5 km WITHDIST ASC
```

#### 2.2.3 Driver Matching Algorithm

```go
// Matching Criteria
type MatchCriteria struct {
    PickupLocation  *Location
    DropoffLocation *Location
    VehicleType     string
    MaxPickupTime   int // minutes
    MinDriverRating float64
    PreferredDrivers []string // Previous riders' preferred drivers
}

type MatchScore struct {
    DriverID       string
    Score          float64
    Distance       float64
    ETA            int // minutes
    Rating         float64
    AcceptanceRate float64
}

// Scoring Algorithm
func CalculateMatchScore(criteria *MatchCriteria, driver *Driver) *MatchScore {
    distance := haversineDistance(criteria.PickupLocation, driver.Location)
    eta := estimateETA(distance, averageSpeedKmh)
    
    score := 0.0
    
    // Distance weight: 40%
    score += (1 - min(distance/10, 1)) * 40
    
    // Rating weight: 30%
    score += (driver.Rating / 5.0) * 30
    
    // Acceptance rate weight: 20%
    score += driver.AcceptanceRate * 20
    
    // Online duration bonus: 10%
    score += calculateOnlineBonus(driver) * 10
    
    return &MatchScore{
        DriverID: driver.ID,
        Score:    score,
        Distance: distance,
        ETA:      eta,
        Rating:   driver.Rating,
    }
}
```

### 2.3 Trip Service Implementation

#### 2.3.1 Service Specification

```go
type TripService interface {
    // Trip Lifecycle
    CreateTrip(ctx context.Context, riderID string, req *CreateTripRequest) (*Trip, error)
    ConfirmTrip(ctx context.Context, tripID, driverID string) (*Trip, error)
    CancelTrip(ctx context.Context, tripID, userID string, reason string) error
    StartTrip(ctx context.Context, tripID string) (*Trip, error)
    CompleteTrip(ctx context.Context, tripID string, actualDistance float64) (*Trip, *TripPricing, error)
    
    // Trip Queries
    GetTrip(ctx context.Context, tripID string) (*Trip, error)
    GetActiveTrip(ctx context.Context, userID string) (*Trip, error)
    GetTripHistory(ctx context.Context, userID string, pagination *Pagination) ([]*Trip, error)
    
    // Real-time Updates
    SubscribeToTrip(ctx context.Context, tripID, userID string) (<-chan *TripEvent, error)
    UpdateTripStatus(ctx context.Context, tripID string, status TripStatus, data map[string]interface{}) error
    
    // Driver Trip Queue
    GetAvailableTrips(ctx context.Context, driverID string) ([]*Trip, error)
    AcceptTrip(ctx context.Context, tripID, driverID string) error
    DeclineTrip(ctx context.Context, tripID, driverID string) error
}
```

#### 2.3.2 Trip State Machine

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         TRIP STATE MACHINE                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│                         ┌──────────────┐                                │
│                         │   REQUESTED   │                                │
│                         └──────┬───────┘                                │
│                                │                                         │
│            ┌───────────────────┼───────────────────┐                     │
│            │                   │                   │                     │
│            ▼                   ▼                   ▼                     │
│     ┌──────────┐        ┌──────────┐        ┌──────────┐              │
│     │ CONFIRMED │        │ CANCELLED │        │ TIMEOUT   │              │
│     └──────┬───┘        └──────────┘        └──────────┘              │
│            │                   │                                       │
│            │                   │ (No driver found in 60s)               │
│            │                   │                                       │
│            ▼                   │                                       │
│     ┌──────────┐               │                                       │
│     │  ARRIVED  │               │                                       │
│     └──────┬───┘               │                                       │
│            │                   │                                       │
│            │ (Driver at pickup) │                                       │
│            ▼                   │                                       │
│     ┌──────────┐               │                                       │
│     │  STARTED  │               │                                       │
│     └──────┬───┘               │                                       │
│            │                   │                                       │
│            │ (Passenger in vehicle) │                                   │
│            ▼                   │                                       │
│     ┌──────────┐               │                                       │
│     │ COMPLETED │               │                                       │
│     └──────────┘               │                                       │
│                                                                          │
│  Transitions:                                                              │
│  REQUESTED → CONFIRMED: Driver accepts trip                              │
│  REQUESTED → CANCELLED: Rider cancels                                     │
│  REQUESTED → TIMEOUT: No driver found in time limit                      │
│  CONFIRMED → ARRIVED: Driver reaches pickup location                      │
│  CONFIRMED → CANCELLED: Driver cancels                                   │
│  ARRIVED → STARTED: Passenger confirmed in vehicle                        │
│  ARRIVED → CANCELLED: Passenger not available                            │
│  STARTED → COMPLETED: Trip ends at destination                           │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 2.4 Pricing Service Implementation

#### 2.4.1 Pricing Rules Engine

```go
type PricingService interface {
    CalculateFare(ctx context.Context, req *FareCalculationRequest) (*FareQuote, error)
    GetEstimatedFare(ctx context.Context, pickup, dropoff *Location, vehicleType string) (*FareQuote, error)
    ApplySurge(ctx context.Context, location *Location) (float64, error)
    ValidatePromoCode(ctx context.Context, code, userID string) (*PromoValidation, error)
    ApplyPromoCode(ctx context.Context, tripID, code string) (*PromoDiscount, error)
    GetActiveSurgeAreas(ctx context.Context) ([]*SurgeArea, error)
}

type FareCalculationRequest struct {
    PickupLocation   *Location
    DropoffLocation  *Location
    VehicleType      string
    DistanceKm       float64
    DurationMinutes  int
    PromoCode        string
    UserID           string
}

type FareQuote struct {
    BaseFare         float64
    DistanceFare     float64
    TimeFare         float64
    SurgeMultiplier  float64
    SurgeDescription string
    Subtotal         float64
    PromoDiscount    float64
    Total            float64
    Currency         string
    Breakdown        []*FareComponent
}
```

#### 2.4.2 Pricing Rules Configuration

```yaml
# Default Pricing Rules (dev.yaml)
pricing:
  cities:
    default:
      vehicle_types:
        economy:
          base_fare: 2.50
          minimum_fare: 5.00
          per_km: 1.20
          per_minute: 0.20
          currency: USD
        
        comfort:
          base_fare: 4.00
          minimum_fare: 8.00
          per_km: 1.80
          per_minute: 0.30
          currency: USD
        
        premium:
          base_fare: 7.00
          minimum_fare: 15.00
          per_km: 2.50
          per_minute: 0.45
          currency: USD
        
        suv:
          base_fare: 5.00
          minimum_fare: 10.00
          per_km: 2.00
          per_minute: 0.35
          currency: USD
      
      time_multipliers:
        - name: "Late Night (10pm - 6am)"
          start_hour: 22
          end_hour: 6
          multiplier: 1.25
        
        - name: "Rush Hour (7am - 9am, 5pm - 7pm)"
          start_hour: 7
          end_hour: 9
          days: [1, 2, 3, 4, 5]
          multiplier: 1.15
        
        - name: "Evening Rush (5pm - 7pm)"
          start_hour: 17
          end_hour: 19
          days: [1, 2, 3, 4, 5]
          multiplier: 1.20
      
      surge:
        enabled: true
        min_multiplier: 1.0
        max_multiplier: 3.0
        thresholds:
          - demand_ratio: 0.5
            multiplier: 1.25
          - demand_ratio: 0.75
            multiplier: 1.5
          - demand_ratio: 1.0
            multiplier: 2.0
```

### 2.5 Notification Service Implementation

#### 2.5.1 Notification Channels

```go
type NotificationService interface {
    SendSMS(ctx context.Context, req *SMSRequest) error
    SendPush(ctx context.Context, req *PushRequest) error
    SendEmail(ctx context.Context, req *EmailRequest) error
    SendInApp(ctx context.Context, req *InAppRequest) error
    
    // Template Management
    CreateTemplate(ctx context.Context, template *NotificationTemplate) error
    UpdateTemplate(ctx context.Context, templateID string, template *NotificationTemplate) error
    GetTemplate(ctx context.Context, templateID string) (*NotificationTemplate, error)
    
    // Notification Preferences
    GetPreferences(ctx context.Context, userID string) (*NotificationPreferences, error)
    UpdatePreferences(ctx context.Context, userID string, prefs *NotificationPreferences) error
}

type NotificationEvent string

const (
    EventTripRequested     NotificationEvent = "trip.requested"
    EventDriverAssigned    NotificationEvent = "driver.assigned"
    EventDriverArrived      NotificationEvent = "driver.arrived"
    EventTripStarted       NotificationEvent = "trip.started"
    EventTripCompleted     NotificationEvent = "trip.completed"
    EventTripCancelled     NotificationEvent = "trip.cancelled"
    EventPaymentReceived   NotificationEvent = "payment.received"
    EventDriverEarned      NotificationEvent = "driver.earned"
    EventNewMessage        NotificationEvent = "message.new"
    EventAccountUpdated    NotificationEvent = "account.updated"
)
```

#### 2.5.2 Notification Templates

```json
{
  "templates": [
    {
      "id": "driver_assigned_rider",
      "event": "driver.assigned",
      "channels": ["push", "sms"],
      "push": {
        "title": "Driver Assigned",
        "body": "Your driver {{driver_name}} is on the way! ETA: {{eta}} minutes",
        "data": {
          "type": "driver_assigned",
          "trip_id": "{{trip_id}}",
          "driver_id": "{{driver_id}}"
        }
      },
      "sms": {
        "body": "Your Uber is here! Driver: {{driver_name}}, Car: {{vehicle_color}} {{license_plate}}. Track your ride in the app."
      }
    },
    {
      "id": "trip_completed_rider",
      "event": "trip.completed",
      "channels": ["push"],
      "push": {
        "title": "Trip Completed",
        "body": "Your trip to {{destination}} is complete. ${{total_fare}} charged to {{payment_method}}",
        "data": {
          "type": "trip_completed",
          "trip_id": "{{trip_id}}",
          "rating_url": "/rate-trip/{{trip_id}}"
        }
      }
    },
    {
      "id": "driver_earnings_notification",
      "event": "driver.earned",
      "channels": ["push", "in_app"],
      "push": {
        "title": "You've earned!",
        "body": "You earned ${{amount}} from today's trips. Keep going!",
        "data": {
          "type": "earnings_update",
          "amount": "{{amount}}"
        }
      }
    }
  ]
}
```

### 2.6 Phase 2 Acceptance Criteria

- [ ] User authentication with JWT working end-to-end
- [ ] Driver registration and approval workflow complete
- [ ] Trip creation and state machine fully implemented
- [ ] Real-time driver location tracking working
- [ ] Pricing calculation with surge pricing functional
- [ ] Notification service delivering to all channels
- [ ] All services documented with OpenAPI specs
- [ ] Unit test coverage >80% for all services
- [ ] Integration tests passing for all API endpoints
- [ ] gRPC services interoperable with REST gateways

---

## Phase 3: Frontend Development with Neomorphic UI

### Phase 3 Overview

**Duration**: 4 weeks  
**Prerequisites**: Phase 2 completion  
**Objective**: Build modern web applications with neomorphic design system, soft UI elements, and tactile interactions  
**Deliverables**: Rider App, Driver App, Admin Dashboard  
**Design System**: See Section 3 - Neomorphic Design System for comprehensive component library  

### 3.1 Frontend Architecture

#### 3.1.1 Tech Stack

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Framework | Next.js | 14+ | Full-stack React framework |
| UI Library | React | 18+ | Component library |
| Styling | Tailwind CSS | 3.4+ | Utility-first CSS |
| Animation | Framer Motion | 11+ | Animation library |
| State | Zustand | 4+ | Lightweight state management |
| Forms | React Hook Form | 7+ | Form handling |
| HTTP | Axios | 1+ | HTTP client |
| Maps | Leaflet + React-Leaflet | Latest | Open-source maps |
| Icons | Lucide React | Latest | Icon library |
| 3D Effects | CSS 3D Transforms | Native | 3D UI elements |

#### 3.1.2 Project Structure

```
apps/
├── rider-app/
│   ├── src/
│   │   ├── app/                    # Next.js App Router
│   │   │   ├── (auth)/            # Auth routes (login, register)
│   │   │   ├── (main)/            # Main app routes
│   │   │   │   ├── home/
│   │   │   │   ├── trip/
│   │   │   │   ├── profile/
│   │   │   │   └── settings/
│   │   │   └── layout.tsx
│   │   ├── components/
│   │   │   ├── ui/               # Base UI components
│   │   │   │   ├── Button/
│   │   │   │   ├── Card/
│   │   │   │   ├── Input/
│   │   │   │   └── Modal/
│   │   │   ├── features/         # Feature components
│   │   │   │   ├── Map/
│   │   │   │   ├── TripBooking/
│   │   │   │   ├── DriverCard/
│   │   │   │   └── PaymentForm/
│   │   │   └── layout/           # Layout components
│   │   ├── hooks/                # Custom React hooks
│   │   ├── lib/                  # Utilities
│   │   │   ├── api/              # API client
│   │   │   ├── auth/             # Auth utilities
│   │   │   └── utils/            # Helper functions
│   │   ├── stores/               # Zustand stores
│   │   ├── types/                # TypeScript types
│   │   └── styles/               # Global styles
│   ├── public/
│   │   └── icons/
│   ├── tailwind.config.ts
│   ├── next.config.js
│   └── package.json
│
├── driver-app/
│   └── [Similar structure]
│
└── admin-dashboard/
    └── [Admin-specific structure]
```

### 3.2 Neomorphic Design System Implementation

**IMPORTANT**: For all frontend UI components, use the **Neomorphic Design System** defined in **Section 3**. The following provides additional application-specific implementations and references.

**Reference**: [Section 3 - Neomorphic Design System](file:///home/fi/Documents/trae_projects/Fraude02/UBER_CLONE_DEVELOPMENT_TASKS_EN.md#L143-L1300)

#### 3.2.1 Design System Integration

```typescript
// Design System - Darkwise Theme
export const darkTheme = {
  colors: {
    // Base colors
    background: {
      primary: '#0a0a0f',      // Main background - deep black
      secondary: '#12121a',    // Card backgrounds
      tertiary: '#1a1a24',      // Elevated surfaces
      overlay: 'rgba(0, 0, 0, 0.7)', // Modal overlays
    },
    
    // Gradient definitions
    gradients: {
      primary: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      secondary: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
      accent: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
      gold: 'linear-gradient(135deg, #f7971e 0%, #ffd200 100%)',
      success: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
      danger: 'linear-gradient(135deg, #cb2d3e 0%, #ef473a 100%)',
      
      // Premium gradient for premium tier
      premium: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
      
      // Subtle surface gradients
      surfaceGlow: 'radial-gradient(ellipse at top, rgba(102, 126, 234, 0.15) 0%, transparent 50%)',
      cardGlow: 'linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, transparent 100%)',
    },
    
    // Text colors
    text: {
      primary: '#ffffff',
      secondary: '#a0a0b0',
      tertiary: '#606070',
      inverse: '#0a0a0f',
    },
    
    // Brand colors
    brand: {
      primary: '#667eea',
      secondary: '#764ba2',
      accent: '#4facfe',
    },
    
    // Semantic colors
    success: '#38ef7d',
    warning: '#f7971e',
    error: '#ef473a',
    info: '#4facfe',
    
    // Border colors
    border: {
      subtle: 'rgba(255, 255, 255, 0.08)',
      default: 'rgba(255, 255, 255, 0.12)',
      strong: 'rgba(255, 255, 255, 0.24)',
      accent: 'rgba(102, 126, 234, 0.5)',
    },
    
    // Shadow colors
    shadow: {
      sm: '0 2px 8px rgba(0, 0, 0, 0.3)',
      md: '0 4px 16px rgba(0, 0, 0, 0.4)',
      lg: '0 8px 32px rgba(0, 0, 0, 0.5)',
      xl: '0 16px 48px rgba(0, 0, 0, 0.6)',
      
      // Glow effects
      glow: '0 0 20px rgba(102, 126, 234, 0.4)',
      glowAccent: '0 0 30px rgba(79, 172, 254, 0.5)',
      glowGold: '0 0 30px rgba(255, 210, 0, 0.4)',
    },
  },
  
  // Typography
  typography: {
    fontFamily: {
      sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
    },
    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
    },
    fontWeight: {
      normal: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
  },
  
  // Spacing
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
  },
  
  // Border radius
  borderRadius: {
    sm: '0.375rem',
    md: '0.5rem',
    lg: '1rem',
    xl: '1.5rem',
    full: '9999px',
  },
  
  // Animation durations
  durations: {
    fast: '150ms',
    normal: '300ms',
    slow: '500ms',
  },
  
  // Easing curves
  easings: {
    default: 'cubic-bezier(0.4, 0, 0.2, 1)',
    bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    smooth: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
  },
}
```

#### 3.2.2 Base UI Components

```typescript
// Button Component with 3D Effects
import { motion } from 'framer-motion'
import { forwardRef } from 'react'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  gradient?: 'primary' | 'secondary' | 'gold' | 'success' | 'danger'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ children, variant = 'primary', size = 'md', gradient, className = '', isLoading, disabled, ...props }, ref) => {
    const baseStyles = `
      relative font-semibold rounded-xl
      transition-all duration-300 ease-out
      focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-background-primary
      disabled:opacity-50 disabled:cursor-not-allowed
      transform-style-preserve-3d
      perspective-1000
    `
    
    const sizeStyles = {
      sm: 'px-4 py-2 text-sm',
      md: 'px-6 py-3 text-base',
      lg: 'px-8 py-4 text-lg',
    }
    
    const variantStyles = {
      primary: 'bg-brand-primary text-white shadow-lg hover:shadow-xl',
      secondary: 'bg-background-secondary text-white border border-border-default hover:border-border-strong',
      ghost: 'bg-transparent text-text-secondary hover:text-white hover:bg-background-tertiary',
      danger: 'bg-gradient-to-r from-cb2d3e to-ef473a text-white shadow-lg hover:shadow-xl',
    }
    
    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: 1.02, y: -2 }}
        whileTap={{ scale: 0.98 }}
        style={{ transformStyle: 'preserve-3d' }}
        className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
        disabled={disabled || isLoading}
        {...props}
      >
        {/* 3D Layer Effect */}
        <span 
          className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.1) 0%, transparent 50%)',
            transform: 'translateZ(-1px)',
          }}
        />
        
        {/* Glow Effect for Primary */}
        {variant === 'primary' && (
          <span className="absolute -inset-0.5 bg-gradient-to-r from-brand-primary to-brand-secondary rounded-xl blur opacity-30 group-hover:opacity-50 transition-opacity" />
        )}
        
        {/* Content */}
        <span className="relative z-10 flex items-center justify-center gap-2">
          {isLoading ? (
            <Spinner size="sm" />
          ) : (
            children
          )}
        </span>
      </motion.button>
    )
  }
)

// Card Component with Glassmorphism
interface CardProps {
  children: React.ReactNode
  className?: string
  variant?: 'default' | 'glass' | 'gradient'
  glowColor?: string
}

export const Card = ({ children, className = '', variant = 'default', glowColor }: CardProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`
        rounded-2xl overflow-hidden
        ${variant === 'glass' ? 'bg-background-secondary/60 backdrop-blur-xl border border-border-default' : ''}
        ${variant === 'gradient' ? 'bg-gradient-to-b from-background-secondary to-background-tertiary' : ''}
        ${variant === 'default' ? 'bg-background-secondary' : ''}
        shadow-lg hover:shadow-xl transition-shadow duration-300
        ${className}
      `}
      style={{
        boxShadow: glowColor ? `0 0 30px ${glowColor}` : undefined,
      }}
    >
      {/* Top Glow Line */}
      <div className="h-px bg-gradient-to-r from-transparent via-brand-primary to-transparent opacity-50" />
      
      {children}
    </motion.div>
  )
}

// Input Component with 3D Focus Effect
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  icon?: React.ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, className = '', ...props }, ref) => {
    return (
      <div className="space-y-2">
        {label && (
          <label className="block text-sm font-medium text-text-secondary">
            {label}
          </label>
        )}
        
        <div className="relative group">
          {/* Glow Ring */}
          <div className="absolute -inset-0.5 bg-gradient-to-r from-brand-primary to-brand-secondary rounded-xl opacity-0 group-focus-within:opacity-100 blur-sm transition-opacity duration-300" />
          
          {/* Input Container */}
          <div className="relative">
            {/* 3D Depth Layer */}
            <div 
              className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent rounded-xl transform translate-y-1"
              style={{ transform: 'translateZ(-1px)' }}
            />
            
            {/* Input */}
            <input
              ref={ref}
              className={`
                w-full px-4 py-3 pl-12
                bg-background-tertiary
                border border-border-default
                rounded-xl
                text-white placeholder-text-tertiary
                transition-all duration-300
                focus:outline-none focus:border-brand-primary focus:bg-background-secondary
                transform-style-preserve-3d
                ${error ? 'border-error' : ''}
                ${className}
              `}
              {...props}
            />
            
            {/* Icon */}
            {icon && (
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-text-tertiary group-focus-within:text-brand-primary transition-colors">
                {icon}
              </div>
            )}
          </div>
        </div>
        
        {error && (
          <p className="text-sm text-error">{error}</p>
        )}
      </div>
    )
  }
)
```

### 3.3 Advanced Animations System

#### 3.3.1 Parallax Scrolling Implementation

```typescript
// Parallax Hook
import { useScroll, useTransform, useSpring, MotionValue } from 'framer-motion'
import { useRef } from 'react'

interface ParallaxConfig {
  speed?: number // -1 to 1, negative for opposite direction
  offset?: number[] // Input range
  outputRange?: number[] // Output range
}

export const useParallax = (
  ref: React.RefObject<HTMLElement>,
  config: ParallaxConfig = {}
): MotionValue<number> => {
  const { speed = 0.5, offset = [0, 1], outputRange = [0, -100] } = config
  
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  })
  
  const rawValue = useTransform(scrollYProgress, offset, outputRange)
  
  // Apply smooth spring physics
  const smoothValue = useSpring(rawValue, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  })
  
  return smoothValue
}

// Parallax Container Component
interface ParallaxSectionProps {
  children: React.ReactNode
  className?: string
  speed?: number
}

export const ParallaxSection = ({ children, className = '', speed = 0.5 }: ParallaxSectionProps) => {
  const ref = useRef<HTMLDivElement>(null)
  const y = useParallax(ref, { speed, outputRange: [50, -50] })
  
  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <motion.div style={{ y }}>
        {children}
      </motion.div>
    </div>
  )
}

// Usage Example: Hero Section with Parallax
export const HeroSection = () => {
  return (
    <section className="relative h-screen overflow-hidden">
      {/* Background Layer - Moves slowest */}
      <ParallaxSection speed={0.2} className="absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-b from-brand-primary/20 to-background-primary" />
        <MapBackground className="opacity-30" />
      </ParallaxSection>
      
      {/* Content Layer - Normal speed */}
      <div className="relative z-10 flex items-center justify-center h-full">
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="text-center"
        >
          <h1 className="text-5xl font-bold text-white mb-4">
            Get There
          </h1>
          <p className="text-xl text-text-secondary">
            Your day belongs to you
          </p>
        </motion.div>
      </div>
      
      {/* Foreground Elements - Move fastest (parallax in reverse) */}
      <ParallaxSection speed={-0.3} className="absolute bottom-0 left-0 right-0">
        <div className="h-32 bg-gradient-to-t from-background-primary to-transparent" />
      </ParallaxSection>
    </section>
  )
}
```

#### 3.3.2 Micro-Interactions Library

```typescript
// Micro-interaction Hooks and Components

// 1. Button Press Effect
export const useButtonPress = () => {
  const [isPressed, setIsPressed] = useState(false)
  
  const handlePressStart = () => setIsPressed(true)
  const handlePressEnd = () => setIsPressed(false)
  
  return { isPressed, handlePressStart, handlePressEnd }
}

// 2. Card Hover 3D Tilt Effect
interface TiltCardProps {
  children: React.ReactNode
  maxTilt?: number
  perspective?: number
}

export const TiltCard = ({ children, maxTilt = 5, perspective = 1000 }: TiltCardProps) => {
  const ref = useRef<HTMLDivElement>(null)
  const [rotation, setRotation] = useState({ x: 0, y: 0 })
  
  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    const centerX = rect.width / 2
    const centerY = rect.height / 2
    
    const rotateX = ((y - centerY) / centerY) * -maxTilt
    const rotateY = ((x - centerX) / centerX) * maxTilt
    
    setRotation({ x: rotateX, y: rotateY })
  }
  
  const handleMouseLeave = () => {
    setRotation({ x: 0, y: 0 })
  }
  
  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        perspective,
        transformStyle: 'preserve-3d',
      }}
      animate={{
        rotateX: rotation.x,
        rotateY: rotation.y,
      }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="cursor-pointer"
    >
      {/* Shine Effect */}
      <div
        className="absolute inset-0 opacity-0 hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{
          background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.1) 45%, rgba(255,255,255,0.2) 50%, rgba(255,255,255,0.1) 55%, transparent 60%)',
          transform: 'translateZ(30px)',
        }}
      />
      
      {children}
    </motion.div>
  )
}

// 3. Loading Spinner with 3D Effect
export const Spinner3D = ({ size = 40, color = 'primary' }: SpinnerProps) => {
  return (
    <motion.div
      style={{ width: size, height: size, perspective: 200 }}
    >
      <motion.div
        animate={{ rotateX: 360, rotateY: 360 }}
        transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          border: `${size / 10}px solid transparent`,
          borderTopColor: `var(--color-${color})`,
          transformStyle: 'preserve-3d',
        }}
      />
    </motion.div>
  )
}

// 4. Pulse Animation for Notifications
export const PulseIndicator = ({ color = '#38ef7d' }: { color?: string }) => {
  return (
    <motion.div
      className="w-3 h-3 rounded-full"
      style={{ backgroundColor: color }}
      animate={{
        scale: [1, 1.5, 1],
        opacity: [1, 0.5, 1],
        boxShadow: [
          `0 0 0 0 ${color}`,
          `0 0 0 8px ${color}00`,
          `0 0 0 0 ${color}`,
        ],
      }}
      transition={{
        duration: 2,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
    />
  )
}

// 5. Slide-in Drawer Animation
interface DrawerProps {
  isOpen: boolean
  onClose: () => void
  children: React.ReactNode
  position?: 'left' | 'right' | 'bottom'
}

export const Drawer = ({ isOpen, onClose, children, position = 'right' }: DrawerProps) => {
  const variants = {
    closed: {
      x: position === 'right' ? '100%' : position === 'left' ? '-100%' : 0,
      y: position === 'bottom' ? '100%' : 0,
    },
    open: { x: 0, y: 0 },
  }
  
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
          />
          
          {/* Drawer Content */}
          <motion.div
            initial="closed"
            animate="open"
            exit="closed"
            variants={variants}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className={`
              fixed z-50 bg-background-secondary rounded-t-3xl
              ${position === 'right' || position === 'left' ? 'top-0 bottom-0 w-96' : 'bottom-0 left-0 right-0'}
              ${position === 'right' ? 'right-0 rounded-l-3xl' : ''}
              ${position === 'left' ? 'left-0 rounded-r-3xl' : ''}
            `}
          >
            {/* Drag Handle */}
            <div className="w-12 h-1 bg-text-tertiary rounded-full mx-auto mt-3" />
            
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
```

#### 3.3.3 3D Transform Effects

```css
/* CSS 3D Transform Utilities */

/* Perspective Container */
.perspective-1000 {
  perspective: 1000px;
}

.perspective-2000 {
  perspective: 2000px;
}

/* 3D Transform Origins */
.origin-center { transform-origin: center center; }
.origin-top { transform-origin: center top; }
.origin-bottom { transform-origin: center bottom; }
.origin-left { transform-origin: left center; }
.origin-right { transform-origin: right center; }

/* Preserved 3D Space */
.preserve-3d {
  transform-style: preserve-3d;
}

.backface-hidden {
  backface-visibility: hidden;
}

/* 3D Flip Card */
.flip-card {
  width: 100%;
  height: 100%;
  perspective: 1000px;
}

.flip-card-inner {
  position: relative;
  width: 100%;
  height: 100%;
  transition: transform 0.6s;
  transform-style: preserve-3d;
}

.flip-card:hover .flip-card-inner {
  transform: rotateY(180deg);
}

.flip-card-front,
.flip-card-back {
  position: absolute;
  width: 100%;
  height: 100%;
  backface-visibility: hidden;
}

.flip-card-back {
  transform: rotateY(180deg);
}

/* 3D Button Effect */
.btn-3d {
  position: relative;
  transform-style: preserve-3d;
  transition: transform 0.2s ease-out;
}

.btn-3d:active {
  transform: translateY(4px) translateZ(-4px);
}

/* 3D Card Lift */
.card-3d-lift {
  transition: transform 0.3s ease-out, box-shadow 0.3s ease-out;
  transform-style: preserve-3d;
}

.card-3d-lift:hover {
  transform: translateY(-8px) rotateX(2deg) rotateY(-2deg);
  box-shadow: 
    0 20px 40px rgba(0, 0, 0, 0.4),
    0 0 30px rgba(102, 126, 234, 0.2);
}

/* Glow Effects */
.glow-primary {
  box-shadow: 0 0 20px rgba(102, 126, 234, 0.4), 0 0 40px rgba(102, 126, 234, 0.2);
}

.glow-accent {
  box-shadow: 0 0 20px rgba(79, 172, 254, 0.5), 0 0 40px rgba(79, 172, 254, 0.3);
}

.glow-gold {
  box-shadow: 0 0 20px rgba(255, 210, 0, 0.4), 0 0 40px rgba(255, 210, 0, 0.2);
}

/* Animated Gradient Background */
@keyframes gradient-shift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}

.animate-gradient {
  background-size: 200% 200%;
  animation: gradient-shift 8s ease infinite;
}

/* Floating Animation */
@keyframes float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-20px); }
}

.animate-float {
  animation: float 6s ease-in-out infinite;
}

/* Shimmer Effect */
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.shimmer {
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
  background-size: 200% 100%;
  animation: shimmer 2s infinite;
}
```

### 3.4 Map Integration

#### 3.4.1 Map Component with Custom Dark Theme

```typescript
// Map Component with Dark Theme
'use client'

import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Dark Map Tiles (CartoDB Dark Matter - Free)
const DARK_TILE_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
const DARK_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

// Custom marker icons
const createDriverIcon = (color: string) => L.divIcon({
  className: 'custom-marker',
  html: `
    <div style="
      width: 40px;
      height: 40px;
      background: ${color};
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4), 0 0 20px ${color}50;
      border: 3px solid white;
      transform: translateZ(10px);
    ">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
        <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
      </svg>
    </div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
})

interface MapViewProps {
  center?: [number, number]
  zoom?: number
  className?: string
}

export const MapView = ({ center = [37.7749, -122.4194], zoom = 14, className = '' }: MapViewProps) => {
  return (
    <div className={`rounded-2xl overflow-hidden shadow-xl ${className}`} style={{ perspective: '1000px' }}>
      <MapContainer
        center={center}
        zoom={zoom}
        style={{ height: '100%', width: '100%', background: '#0a0a0f' }}
        zoomControl={false}
      >
        {/* Dark Theme Tiles */}
        <TileLayer
          url={DARK_TILE_URL}
          attribution={DARK_ATTRIBUTION}
        />
        
        {/* Map will be styled with CSS filters for extra dark effect */}
        <div className="absolute inset-0 pointer-events-none z-[400] mix-blend-multiply opacity-20 bg-gradient-to-b from-brand-primary/20 to-transparent" />
      </MapContainer>
    </div>
  )
}

// Animated Route Polyline
interface RouteProps {
  positions: [number, number][]
  color?: string
}

const AnimatedRoute = ({ positions, color = '#667eea' }: RouteProps) => {
  const map = useMap()
  
  return (
    <>
      {/* Route shadow for 3D effect */}
      <Polyline
        positions={positions}
        pathOptions={{
          color: '#000',
          weight: 6,
          opacity: 0.3,
          lineCap: 'round',
          lineJoin: 'round',
        }}
      />
      
      {/* Main route line */}
      <Polyline
        positions={positions}
        pathOptions={{
          color,
          weight: 4,
          opacity: 1,
          lineCap: 'round',
          lineJoin: 'round',
          dashArray: '10, 10',
        }}
      />
    </>
  )
}
```

### 3.5 Performance Optimization

#### 3.5.1 Animation Performance Guidelines

```typescript
// Performance Checklist for Animations

// 1. Use transform and opacity only (GPU accelerated)
// DO: transform: translateX(), scale(), rotate(), opacity
// DON'T: left, top, width, height, margin, padding

// 2. Enable will-change for complex animations
const animatedElement = {
  willChange: 'transform, opacity',
}

// 3. Use requestAnimationFrame for custom animations
const animate = (callback: () => void) => {
  requestAnimationFrame(callback)
}

// 4. Debounce scroll-based animations
import { useDebouncedValue } from 'hooks/useDebouncedValue'

const debouncedScrollY = useDebouncedValue(scrollY, 16) // 60fps

// 5. Use reduced motion media query
const shouldReduceMotion = usePrefersReducedMotion()

// 6. Lazy load animations
const LazyAnimatedComponent = dynamic(
  () => import('./AnimatedComponent'),
  { 
    ssr: false,
    loading: () => <Spinner />
  }
)
```

### 3.6 Phase 3 Acceptance Criteria

- [ ] Darkwise theme system fully implemented
- [ ] All base UI components with 3D effects
- [ ] Parallax scrolling on hero and key sections
- [ ] Micro-interactions on all interactive elements
- [ ] Map integration with dark theme tiles
- [ ] Driver location markers with custom icons
- [ ] Route visualization with 3D effects
- [ ] Responsive design for all breakpoints
- [ ] Animation performance optimized (<16ms per frame)
- [ ] Accessibility support (reduced motion, ARIA)
- [ ] Lighthouse performance score >90
- [ ] All animations GPU-accelerated
- [ ] Test coverage >80% for UI components

---

## Phase 4: Integration & Testing

### Phase 4 Overview

**Duration**: 2 weeks  
**Prerequisites**: Phase 3 completion  
**Objective**: Integrate all services and implement comprehensive testing  
**Deliverables**: Working end-to-end flows, test suite, documentation  

### 4.1 End-to-End Integration

#### 4.1.1 Integration Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    INTEGRATION TEST ARCHITECTURE                         │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Test Runner (Jest/Puppeteer)                                            │
│         │                                                                │
│         ├── Unit Tests (Service Level)                                   │
│         │      └── Mocked Dependencies                                  │
│         │                                                                │
│         ├── Integration Tests (API Level)                               │
│         │      └── Real Services + Test Database                        │
│         │      └── Message Queue (Test Instance)                        │
│         │                                                                │
│         └── E2E Tests (Full Flow)                                        │
│                └── Real Services + Real External APIs (Mocked)          │
│                └── Full Browser Automation                               │
│                                                                          │
│  CI/CD Pipeline                                                          │
│         │                                                                │
│         ├── lint + typecheck                                            │
│         ├── unit tests (PR level)                                       │
│         ├── integration tests (merge to develop)                         │
│         └── e2e tests (merge to main)                                    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Testing Protocols

#### 4.2.1 Test Coverage Requirements

| Level | Coverage Target | Tools |
|-------|---------------|-------|
| Unit Tests | >80% | Jest, Go test |
| Integration | >70% | Supertest, pg_test |
| E2E | Critical paths | Playwright |
| Performance | API <200ms | k6, Artillery |
| Security | All endpoints | OWASP ZAP |

#### 4.2.2 Unit Test Template

```typescript
// Example: User Service Unit Test
import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import { UserService } from '@/services/user.service'
import { MockUserRepository } from '@/test/mocks/user.repository'
import { MockRedisClient } from '@/test/mocks/redis'
import { ValidationError, AuthenticationError } from '@/errors'

describe('UserService', () => {
  let userService: UserService
  let userRepo: MockUserRepository
  let redis: MockRedisClient
  
  beforeEach(() => {
    userRepo = new MockUserRepository()
    redis = new MockRedisClient()
    userService = new UserService(userRepo, redis)
  })
  
  describe('register', () => {
    it('should create user with valid phone number', async () => {
      const req = {
        phoneNumber: '+1234567890',
        password: 'SecurePass123!',
        fullName: 'John Doe',
      }
      
      const result = await userService.register(req)
      
      expect(result.user).toBeDefined()
      expect(result.user.phoneNumber).toBe(req.phoneNumber)
      expect(result.accessToken).toBeDefined()
    })
    
    it('should throw ValidationError for weak password', async () => {
      const req = {
        phoneNumber: '+1234567890',
        password: '123', // Too short
        fullName: 'John Doe',
      }
      
      await expect(userService.register(req))
        .rejects.toThrow(ValidationError)
    })
    
    it('should generate verification code and store in Redis', async () => {
      const req = {
        phoneNumber: '+1234567890',
        password: 'SecurePass123!',
        fullName: 'John Doe',
      }
      
      await userService.register(req)
      
      const code = await redis.get(`verify:${req.phoneNumber}`)
      expect(code).toBeDefined()
      expect(code.length).toBe(6)
    })
  })
})
```

#### 4.2.3 E2E Test Template

```typescript
// Example: Rider Booking E2E Test
import { test, expect } from '@playwright/test'

test.describe('Rider Booking Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Setup: Login as rider
    await page.goto('/login')
    await page.fill('[name="phone"]', '+1234567890')
    await page.fill('[name="password"]', 'TestPass123')
    await page.click('button[type="submit"]')
    await expect(page).toHaveURL('/home')
  })
  
  test('complete booking flow', async ({ page }) => {
    // 1. Enter pickup location
    await page.click('[data-testid="pickup-input"]')
    await page.fill('[data-testid="pickup-input"]', '123 Main St')
    await page.click('[data-testid="suggestion-0"]')
    
    // 2. Enter dropoff location
    await page.click('[data-testid="dropoff-input"]')
    await page.fill('[data-testid="dropoff-input"]', '456 Oak Ave')
    await page.click('[data-testid="suggestion-0"]')
    
    // 3. Select vehicle type
    await page.click('[data-testid="vehicle-economy"]')
    
    // 4. Confirm booking
    await page.click('button:has-text("Confirm Ride")')
    
    // 5. Wait for driver assignment
    await expect(page.locator('[data-testid="driver-card"]')).toBeVisible({
      timeout: 10000,
    })
    
    // 6. Verify driver info displayed
    await expect(page.locator('[data-testid="driver-name"]')).toBeVisible()
    await expect(page.locator('[data-testid="vehicle-info"]')).toBeVisible()
    
    // 7. Driver arrives (simulated in test)
    await page.evaluate(() => {
      // Simulate WebSocket event
      window.ws.emit('trip_status_changed', { status: 'arrived' })
    })
    
    // 8. Start trip
    await page.click('button:has-text("Start Trip")')
    
    // 9. Complete trip
    await page.evaluate(() => {
      window.ws.emit('trip_status_changed', { status: 'completed' })
    })
    
    // 10. Rate driver
    await page.click('[data-testid="rating-5"]')
    await page.click('button:has-text("Submit Rating")')
    
    // 11. Verify trip history
    await page.goto('/profile/trips')
    await expect(page.locator('[data-testid="trip-card"]').first()).toBeVisible()
  })
})
```

### 4.3 Phase 4 Acceptance Criteria

- [ ] All unit tests passing with >80% coverage
- [ ] Integration tests covering all API endpoints
- [ ] E2E tests for all critical user flows
- [ ] Performance tests showing P99 < 200ms
- [ ] Security scan passed (no critical vulnerabilities)
- [ ] Load testing with 100 concurrent users
- [ ] All tests automated in CI/CD pipeline
- [ ] Test documentation generated
- [ ] Mock services for external dependencies

---

## Phase 5: Payment Gateway Integration

### Phase 5 Overview

**Duration**: 2 weeks  
**Prerequisites**: Phase 4 completion  
**Objective**: Integrate real payment gateway with sandbox environment  
**Deliverables**: Payment integration, transaction handling, refund system  

### 5.1 Payment Gateway Architecture

#### 5.1.1 Development vs Production Strategy

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    PAYMENT INTEGRATION STRATEGY                          │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  DEVELOPMENT PHASES (0-4)                                                │
│  ├── Wallet System Only                                                  │
│  │      └── Mock payment processing                                      │
│  │      └── All transactions stored locally                              │
│  │      └── No real money involved                                       │
│  │                                                                          │
│  │      └── Payment Flow:                                                │
│  │         User --> Wallet (virtual balance)                             │
│  │         Wallet --> Trip Payment (simulated)                           │
│  │         No external gateway calls                                      │
│  │                                                                          │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                          │
│  PHASE 5: SANDBOX INTEGRATION                                            │
│  ├── Stripe Test Mode                                                    │
│  │      └── Test API keys                                                │
│  │      └── Test card numbers                                            │
│  │      └── No real charges                                              │
│  │                                                                          │
│  ├── PayPal Sandbox                                                      │
│  │      └── Sandbox accounts                                             │
│  │      └── Test transactions                                            │
│  │                                                                          │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                          │
│  PHASE 6: PRODUCTION DEPLOYMENT                                           │
│  ├── Live Stripe Account                                                 │
│  │      └── Production API keys                                           │
│  │      └── Real card processing                                         │
│  │                                                                          │
│  ├── PCI DSS Compliance                                                  │
│  │      └── SAQ-A compliance                                             │
│  │      └── Secure card storage                                           │
│  │                                                                          │
│  └── Full Payment Flow Activated                                         │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 5.1.2 Payment Service Interface

```go
type PaymentService interface {
    // Payment Methods
    AddPaymentMethod(ctx context.Context, userID string, req *AddPaymentMethodRequest) (*PaymentMethod, error)
    RemovePaymentMethod(ctx context.Context, userID, methodID string) error
    SetDefaultPaymentMethod(ctx context.Context, userID, methodID string) error
    GetPaymentMethods(ctx context.Context, userID string) ([]*PaymentMethod, error)
    
    // Wallet Operations
    GetWallet(ctx context.Context, userID string) (*Wallet, error)
    AddFunds(ctx context.Context, userID string, amount float64, paymentMethodID string) (*WalletTransaction, error)
    WithdrawFunds(ctx context.Context, userID string, amount float64, destination string) (*WalletTransaction, error)
    
    // Trip Payments
    ChargeForTrip(ctx context.Context, tripID string) (*PaymentResult, error)
    ProcessRefund(ctx context.Context, tripID string, amount float64, reason string) (*RefundResult, error)
    
    // Balance Check
    GetBalance(ctx context.Context, userID string) (float64, error)
    CanAffordTrip(ctx context.Context, userID string, amount float64) (bool, error)
}

type PaymentResult struct {
    TransactionID string
    Amount        float64
    Status        string
    PaymentMethod *PaymentMethod
    Timestamp     time.Time
}
```

### 5.2 Payment Flow Implementation

#### 5.2.1 Trip Payment Flow

```go
// ChargeForTrip - Process payment for completed trip
func (s *PaymentServiceImpl) ChargeForTrip(ctx context.Context, tripID string) (*PaymentResult, error) {
    // 1. Get trip details
    trip, err := s.tripRepo.GetTrip(ctx, tripID)
    if err != nil {
        return nil, fmt.Errorf("failed to get trip: %w", err)
    }
    
    // 2. Get trip pricing
    pricing, err := s.pricingRepo.GetTripPricing(ctx, tripID)
    if err != nil {
        return nil, fmt.Errorf("failed to get pricing: %w", err)
    }
    
    // 3. Check wallet balance
    canAfford, err := s.canAffordTrip(ctx, trip.RiderID, pricing.Total)
    if err != nil {
        return nil, err
    }
    if !canAfford {
        return nil, ErrInsufficientFunds
    }
    
    // 4. Get user's default payment method
    defaultMethod, err := s.paymentMethodRepo.GetDefault(ctx, trip.RiderID)
    if err != nil {
        return nil, fmt.Errorf("failed to get payment method: %w", err)
    }
    
    // 5. Process payment based on method type
    var result *PaymentResult
    
    if s.config.PaymentMode == "development" {
        // DEVELOPMENT MODE: Simulate payment
        result = s.simulatePayment(ctx, trip.RiderID, pricing.Total, defaultMethod)
    } else {
        // PRODUCTION MODE: Real payment processing
        result, err = s.processRealPayment(ctx, trip.RiderID, pricing, defaultMethod)
        if err != nil {
            return nil, fmt.Errorf("payment failed: %w", err)
        }
    }
    
    // 6. Deduct from wallet
    _, err = s.walletService.Deduct(ctx, trip.RiderID, pricing.Total, tripID)
    if err != nil {
        // Rollback payment if wallet deduction fails
        if result.TransactionID != "" {
            s.refundPayment(ctx, result.TransactionID)
        }
        return nil, fmt.Errorf("wallet deduction failed: %w", err)
    }
    
    // 7. Update trip payment status
    err = s.tripRepo.UpdatePaymentStatus(ctx, tripID, "completed", result.TransactionID)
    if err != nil {
        s.logger.Error("failed to update payment status", "trip_id", tripID)
    }
    
    // 8. Credit driver wallet
    _, err = s.walletService.Credit(ctx, trip.DriverID, pricing.Total, tripID)
    if err != nil {
        s.logger.Error("failed to credit driver", "trip_id", tripID, "error", err)
    }
    
    return result, nil
}
```

### 5.3 Payment Gateway Selection (Free/Freemium)

| Gateway | Sandbox | Production Fees | Free Tier |
|---------|---------|----------------|-----------|
| **Stripe** | ✅ Free | 2.9% + 30¢ | ✅ No setup fees |
| **PayPal** | ✅ Free | 2.9% + 30¢ | ✅ No monthly fees |
| **Braintree** | ✅ Free | 2.9% + 30¢ | ✅ No monthly fees |
| **Razorpay** | ✅ Free | 2% | ✅ INR support |
| **M-Pesa** | ✅ Developer | 1.5% | ✅ Africa focus |

### 5.4 Phase 5 Acceptance Criteria

- [ ] Payment service configured for sandbox mode
- [ ] Test card numbers working correctly
- [ ] Wallet system integrated with payment flow
- [ ] Successful test transactions processed
- [ ] Refund flow tested and working
- [ ] Payment receipts generated
- [ ] Webhook handlers implemented
- [ ] Error handling for failed payments
- [ ] Payment history in user dashboard
- [ ] Admin payment management interface

---

## Phase 6: Deployment & Production

### Phase 6 Overview

**Duration**: 2 weeks  
**Prerequisites**: Phase 5 completion  
**Objective**: Deploy to production with monitoring and scaling  
**Deliverables**: Production deployment, monitoring setup, launch  

### 6.1 Deployment Strategy

#### 6.1.1 Local vs Production Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    LOCAL DEVELOPMENT vs PRODUCTION                       │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  LOCAL DEVELOPMENT                                                       │
│  ├── Docker Compose on Local Machine                                    │
│  ├── PostgreSQL, Redis, MongoDB in containers                           │
│  ├── MinIO for object storage                                           │
│  ├── Kong for API gateway                                               │
│  ├── No cloud dependencies                                              │
│  └── Zero cost infrastructure                                           │
│                                                                          │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                          │
│  PRODUCTION DEPLOYMENT                                                   │
│  ├── Cloud Provider: Railway / Render / Fly.io (Free Tier)              │
│  ├── Alternative: DigitalOcean App Platform                             │
│  ├── Database: Managed PostgreSQL (Free tier 1GB)                       │
│  ├── Cache: Managed Redis (Free tier)                                   │
│  ├── Object Storage: AWS S3 / Cloudflare R2 (Free)                      │
│  └── CDN: Cloudflare (Free)                                              │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 6.1.2 Production-Ready Checklist

```yaml
# Production Requirements Checklist

## Security
- [ ] All secrets in environment variables
- [ ] HTTPS enforced on all endpoints
- [ ] Rate limiting configured
- [ ] CORS properly configured
- [ ] SQL injection prevention
- [ ] XSS protection
- [ ] CSRF tokens implemented
- [ ] Security headers set (CSP, HSTS, etc.)

## Performance
- [ ] Database indexes optimized
- [ ] Redis caching implemented
- [ ] API response compression
- [ ] Static asset caching
- [ ] CDN configured
- [ ] Load balancing setup

## Monitoring
- [ ] Application metrics (Prometheus)
- [ ] Log aggregation
- [ ] Error tracking
- [ ] Uptime monitoring
- [ ] Alert notifications

## Backup & Recovery
- [ ] Database backups scheduled
- [ ] Backup restoration tested
- [ ] Disaster recovery plan documented
```

### 6.2 Phase 6 Acceptance Criteria

- [ ] All services deployed to production
- [ ] CI/CD pipeline fully operational
- [ ] Monitoring and alerting configured
- [ ] Database backups scheduled
- [ ] SSL/TLS certificates installed
- [ ] Load testing completed
- [ ] Documentation updated
- [ ] Launch checklist completed

---

## Phase 7: User Acceptance Testing & Market Validation

### Phase 7 Overview

**Duration**: 3 weeks  
**Prerequisites**: Phase 6 completion  
**Objective**: Validate platform through comprehensive UAT and market research  
**Deliverables**: UAT reports, market validation report, competitive positioning analysis  

### 7.1 UAT Framework Implementation

#### 7.1.1 UAT Testing Phases

**Phase 7A: Alpha UAT (Week 1)**
- **Participants**: 10 internal team members + select beta users
- **Scope**: Core functionality validation
- **Focus Areas**:
  - End-to-end trip booking flow
  - Payment processing
  - Safety features
  - Driver app workflow

**Phase 7B: Beta UAT (Week 2)**
- **Participants**: 100 public beta testers
- **Scope**: Expanded functionality + performance testing
- **Focus Areas**:
  - Real-world usage patterns
  - Edge cases and error handling
  - Performance under load
  - User experience feedback

**Phase 7C: Gamma UAT (Week 3)**
- **Participants**: 500 target market users
- **Scope**: Market validation + competitive positioning
- **Focus Areas**:
  - Market segment specific features
  - Competitive differentiation
  - Brand perception
  - Willingness to pay

### 7.2 Market Research Validation

#### 7.2.1 Competitive Positioning Validation

**Research Questions**:
1. How does our neomorphic UI differentiate us from competitors?
2. Which safety features are most valued by target market?
3. What is the price sensitivity for our target segments?
4. How do users perceive our brand vs. Uber/Lyft?

**Validation Methods**:

```typescript
// Market Research Configuration
export const marketResearchConfig = {
  methods: {
    surveys: {
      targetResponses: 500,
      segments: ['commuters', 'young_professionals', 'business_travelers'],
      questions: [
        'How likely are you to switch from your current ride-hailing app?',
        'Rate the importance of these features (1-5):',
        '  - Safety features',
        '  - Price transparency',
        '  - UI/UX design',
        '  - Driver quality',
        '  - Sustainability options',
        'What would make you switch platforms?',
      ],
    },
    
    focusGroups: {
      sessions: 5,
      participantsPerSession: 8,
      segments: ['commuters', 'business', 'safety_focused'],
      topics: [
        'Neomorphic UI reactions and preferences',
        'Safety feature importance',
        'Pricing perception',
        'Brand positioning',
      ],
    },
    
    competitiveAnalysis: {
      competitors: ['uber', 'lyft', 'bolt', 'grab'],
      metrics: [
        'Market share trends',
        'User satisfaction scores',
        'Feature comparison',
        'Pricing comparison',
      ],
    },
  },
  
  successCriteria: {
    surveyCompletion: 80,     // 80% survey completion rate
    npsImprovement: 20,       // 20 point NPS improvement vs competitors
    featureAdoption: 60,      // 60% feature adoption rate
    satisfactionScore: 4.5,    // 4.5/5 average satisfaction
  },
}
```

#### 7.2.2 Market Gap Validation

**Identified Gaps from Competitive Analysis (Section 4)**:

1. **Driver Wellness Programs**
   - **Hypothesis**: Users value driver treatment and will prefer platforms with better driver support
   - **Validation**: Survey respondents asked to rate importance of driver wellness features
   - **Success Metric**: >60% rate as "Important" or "Very Important"

2. **Environmental Sustainability**
   - **Hypothesis**: Younger demographics (18-30) prefer eco-conscious platforms
   - **Validation**: Compare feature adoption rates across age segments
   - **Success Metric**: >70% adoption among 18-30 segment

3. **Women Safety Features**
   - **Hypothesis**: Women-specific safety features drive platform preference
   - **Validation**: Survey women users on safety feature importance
   - **Success Metric**: >80% rate safety features as "Critical" or "Very Important"

4. **Transparent Pricing**
   - **Hypothesis**: Clear pricing breakdown reduces user anxiety and increases bookings
   - **Validation**: A/B test transparent vs. opaque pricing
   - **Success Metric**: >15% increase in booking completion with transparent pricing

### 7.3 Market Validation Execution

#### 7.3.1 Validation Timeline

```
Week 1: Day 1-5   - Alpha UAT Execution
         Day 1-2   - Recruit 10 alpha testers
         Day 2-4   - Conduct alpha UAT sessions
         Day 5     - Alpha UAT analysis and reporting
         
Week 2: Day 6-10  - Beta UAT Execution
         Day 6-7   - Recruit 100 beta testers
         Day 7-9   - Conduct beta UAT sessions
         Day 10    - Beta UAT analysis and reporting
         
Week 3: Day 11-15 - Gamma UAT & Market Research
         Day 11-12 - Deploy surveys and conduct focus groups
         Day 13-14 - Competitive analysis deep-dive
         Day 15    - Final market validation report
```

#### 7.3.2 Market Research Instruments

**Survey Questionnaire Example**:

```typescript
const surveyQuestions = {
  demographic: [
    {
      id: 'D1',
      question: 'What is your age range?',
      type: 'single_choice',
      options: ['18-24', '25-34', '35-44', '45-54', '55+'],
    },
    {
      id: 'D2',
      question: 'How often do you use ride-hailing services?',
      type: 'single_choice',
      options: ['Daily', 'Weekly', 'Monthly', 'Rarely', 'Never'],
    },
  ],
  
  featureImportance: [
    {
      id: 'F1',
      question: 'Rate the importance of the following features (1-5):',
      type: 'matrix',
      items: [
        'Transparent pricing with no hidden fees',
        'Women safety features (female driver option, SOS button)',
        'Carbon offset program',
        'Eco-friendly vehicle options',
        'Driver wellness program',
      ],
    },
  ],
  
  competitivePreference: [
    {
      id: 'C1',
      question: 'What would make you switch from your current platform?',
      type: 'multiple_choice',
      options: [
        'Better pricing',
        'Better safety features',
        'Better UI/UX',
        'More reliable drivers',
        'Eco-friendly options',
        'None - I\'m satisfied',
      ],
    },
  ],
  
  brandPerception: [
    {
      id: 'B1',
      question: 'Rate your agreement with the following statements (1-5):',
      type: 'matrix',
      items: [
        'This platform cares about user safety',
        'This platform treats its drivers well',
        'This platform is environmentally responsible',
        'This platform offers transparent pricing',
        'This platform provides good value for money',
      ],
    },
  ],
}
```

### 7.4 UAT & Market Validation Deliverables

#### 7.4.1 Phase 7A: Alpha UAT Report

```typescript
const alphaUATReport = {
  title: 'Alpha UAT Report',
  date: 'Week 1 Completion',
  
  executiveSummary: {
    totalTesters: 10,
    totalScenarios: 25,
    passedScenarios: 23,
    failedScenarios: 2,
    criticalBugs: 3,
    blockers: 1,
  },
  
  testResults: {
    riderJourneys: {
      total: 10,
      passed: 9,
      failed: 1,
      details: [
        {
          scenario: 'Complete booking flow',
          status: 'passed',
          completionTime: '3m 20s',
          satisfaction: 4.8,
        },
        {
          scenario: 'Split fare',
          status: 'failed',
          issue: 'Payment split not calculating correctly',
          severity: 'high',
        },
      ],
    },
    
    driverJourneys: {
      total: 8,
      passed: 8,
      failed: 0,
      details: [...],
    },
    
    safetyFeatures: {
      total: 7,
      passed: 6,
      failed: 1,
      details: [...],
    },
  },
  
  performanceMetrics: {
    averageResponseTime: '1.8s',
    p95ResponseTime: '3.2s',
    errorRate: '2.3%',
  },
  
  recommendations: [
    {
      priority: 'high',
      action: 'Fix payment split calculation bug',
      owner: 'Payment Team',
      deadline: 'Week 2',
    },
    {
      priority: 'medium',
      action: 'Improve onboarding flow UX',
      owner: 'Frontend Team',
      deadline: 'Week 2',
    },
  ],
}
```

#### 7.4.2 Phase 7B: Beta UAT Report

```typescript
const betaUATReport = {
  title: 'Beta UAT Report',
  date: 'Week 2 Completion',
  
  executiveSummary: {
    totalTesters: 100,
    totalScenarios: 40,
    passedScenarios: 38,
    failedScenarios: 2,
    criticalBugs: 1,
    blockers: 0,
    nps: 52,
    satisfactionScore: 4.3,
  },
  
  segmentAnalysis: {
    commuters: {
      count: 45,
      primaryUseCase: 'Daily commute',
      satisfaction: 4.4,
      nps: 48,
      keyFeatures: ['Scheduled rides', 'Real-time tracking'],
    },
    
    youngProfessionals: {
      count: 35,
      primaryUseCase: 'Social/Evening outings',
      satisfaction: 4.2,
      nps: 55,
      keyFeatures: ['Split fare', 'Pool rides'],
    },
    
    businessTravelers: {
      count: 20,
      primaryUseCase: 'Airport/Corporate',
      satisfaction: 4.5,
      nps: 58,
      keyFeatures: ['Corporate accounts', 'Premium vehicles'],
    },
  },
  
  performanceMetrics: {
    averageResponseTime: '1.5s',
    p95ResponseTime: '2.8s',
    p99ResponseTime: '4.1s',
    errorRate: '0.8%',
    availability: '99.7%',
  },
  
  featureAdoption: {
    womenSafety: {
      enabled: 68,
      used: 42,
      rating: 4.7,
    },
    carbonOffset: {
      enabled: 72,
      used: 38,
      rating: 4.2,
    },
    splitFare: {
      enabled: 65,
      used: 29,
      rating: 4.5,
    },
  },
  
  recommendations: [
    {
      priority: 'high',
      action: 'Optimize real-time tracking performance',
      owner: 'Backend Team',
      deadline: 'Week 3',
    },
    {
      priority: 'medium',
      action: 'Enhance corporate account features',
      owner: 'Product Team',
      deadline: 'Post-launch',
    },
  ],
}
```

#### 7.4.3 Phase 7C: Market Validation Report

```typescript
const marketValidationReport = {
  title: 'Market Validation & Competitive Analysis Report',
  date: 'Week 3 Completion',
  
  marketPositioning: {
    targetSegment: 'Urban Commuters (25-45)',
    marketSize: '$50B globally',
    ourTAM: '$5B (10% penetration)',
    growthRate: '15% YoY',
  },
  
  competitiveLandscape: {
    marketShare: {
      uber: '68%',
      lyft: '30%',
      others: '2%',
    },
    ourPosition: 'New entrant with differentiated offering',
    differentiation: 'Neomorphic UI + Safety + Sustainability',
  },
  
  marketValidationResults: {
    gapValidation: {
      driverWellness: {
        hypothesis: 'Confirmed',
        evidence: '78% rate as "Important" or higher',
        impact: 'High - drives driver retention',
      },
      
      environmentalSustainability: {
        hypothesis: 'Partially Confirmed',
        evidence: '72% adoption in 18-30 segment, 45% in 35+',
        impact: 'Medium - varies by segment',
      },
      
      womenSafetyFeatures: {
        hypothesis: 'Confirmed',
        evidence: '85% rate as "Critical" or "Very Important"',
        impact: 'High - primary differentiator',
      },
      
      transparentPricing: {
        hypothesis: 'Confirmed',
        evidence: '89% prefer transparent pricing, 15% higher booking completion',
        impact: 'High - core value proposition',
      },
    },
    
    pricingValidation: {
      acceptableRange: '$2.50 - $4.50 per ride',
      optimalPrice: '$3.20 per ride average',
      priceSensitivity: 'Moderate - users willing to pay 15% premium for safety',
      competitorComparison: '5% below Uber, 3% above Lyft',
    },
    
    brandPerception: {
      safety: '4.4/5 (vs. Uber 3.8, Lyft 4.0)',
      sustainability: '4.2/5 (vs. Uber 2.9, Lyft 3.1)',
      design: '4.6/5 (vs. Uber 3.5, Lyft 3.7)',
      value: '4.1/5 (vs. Uber 3.9, Lyft 4.2)',
      overall: '4.3/5 (vs. Uber 3.8, Lyft 4.0)',
    },
  },
  
  marketSegmentAnalysis: {
    primary: {
      segment: 'Urban Commuters (25-45)',
      size: '40% of target market',
      needs: ['Reliability', 'Time savings', 'Convenience'],
      willingnessToPay: '$3.50 avg fare',
      keyFeatures: ['Scheduled rides', 'Real-time tracking'],
    },
    
    secondary: {
      segment: 'Young Professionals (18-30)',
      size: '35% of target market',
      needs: ['Affordability', 'Social features', 'Mobile-first'],
      willingnessToPay: '$2.80 avg fare',
      keyFeatures: ['Split fare', 'Pool rides', 'Subscription'],
    },
    
    tertiary: {
      segment: 'Business Travelers',
      size: '25% of target market',
      needs: ['Premium service', 'Expense management', 'Reliability'],
      willingnessToPay: '$5.20 avg fare',
      keyFeatures: ['Corporate accounts', 'Luxury vehicles'],
    },
  },
  
  goToMarketRecommendation: {
    strategy: 'Differentiated positioning on safety and sustainability',
    targetMarkets: [
      {
        market: 'Tier 1 Cities',
        priority: 1,
        launchDate: 'Month 1-3',
        expectedMarketShare: '3%',
      },
      {
        market: 'Tier 2 Cities',
        priority: 2,
        launchDate: 'Month 4-6',
        expectedMarketShare: '5%',
      },
    ],
    
    marketingStrategy: {
      positioning: 'The safe, sustainable, and transparent ride-hailing platform',
      keyMessages: [
        'Industry-leading safety features',
        'Transparent pricing - no surprise fees',
        'Carbon-neutral ride options',
        'Best-in-class driver treatment',
      ],
      channels: ['Social media', 'Influencer partnerships', 'Safety-focused PR'],
    },
  },
  
  finalRecommendations: [
    {
      action: 'Proceed with launch',
      confidence: 'High',
      rationale: 'Market validation confirms product-market fit',
    },
    {
      action: 'Prioritize safety features in marketing',
      confidence: 'High',
      rationale: 'Highest impact differentiator per market research',
    },
    {
      action: 'Focus on urban commuter segment initially',
      confidence: 'Medium',
      rationale: 'Highest willingness to pay and reliability needs',
    },
    {
      action: 'Monitor young professional segment closely',
      confidence: 'Medium',
      rationale: 'High growth potential, sustainability-conscious',
    },
  ],
}
```

### 7.5 Phase 7 Acceptance Criteria

#### 7.5.1 UAT Acceptance Criteria

- [ ] Alpha UAT completed with >90% scenario pass rate
- [ ] Beta UAT completed with >95% scenario pass rate
- [ ] All critical bugs from Alpha/Beta resolved
- [ ] NPS score ≥ 50 (industry benchmark)
- [ ] Satisfaction score ≥ 4.0/5.0
- [ ] Performance metrics meet benchmarks

#### 7.5.2 Market Validation Acceptance Criteria

- [ ] Market research completed with target sample size
- [ ] All four identified gaps validated
- [ ] Pricing strategy validated
- [ ] Brand perception confirmed
- [ ] Go-to-market strategy defined
- [ ] Competitive positioning documented

#### 7.5.3 Final Platform Validation

- [ ] Platform validated through comprehensive UAT
- [ ] Market positioning confirmed through research
- [ ] Competitive advantages validated
- [ ] Market-ready for launch
- [ ] Continuous improvement plan documented

---

## 18. Competitive Advantages & Market Positioning

### 18.1 Competitive Advantages Summary

Based on comprehensive competitive analysis (Section 4) and market validation (Section 7), our platform delivers the following key competitive advantages:

#### 18.1.1 Design Differentiation

**Neomorphic UI - First in Market**
- **Advantage**: Distinctive soft UI design creates premium feel
- **Impact**: Users rate design 4.6/5 vs. Uber 3.5, Lyft 3.7
- **Sustainability**: Difficult for competitors to quickly replicate
- **Implementation**: Complete neomorphic design system in Phase 3

#### 18.1.2 Safety Differentiation

**Industry-Leading Safety Features**
- **Advantage**: Women safety options, SOS features, real-time trip sharing
- **Impact**: 85% of users rate safety as "Critical" or "Very Important"
- **Differentiation**: No competitor offers comprehensive women safety options
- **Market Validation**: Primary driver of platform preference

#### 18.1.3 Sustainability Differentiation

**Environmental Leadership**
- **Advantage**: Carbon offset program, EV priority matching, green ride surge
- **Impact**: 72% adoption among 18-30 segment
- **Differentiation**: First platform with comprehensive carbon-neutral options
- **Brand Impact**: Users rate sustainability 4.2/5 vs. Uber 2.9, Lyft 3.1

#### 18.1.4 Driver Differentiation

**Best-in-Class Driver Treatment**
- **Advantage**: Comprehensive driver wellness program, health insurance, financial planning
- **Impact**: Better driver retention, higher quality drivers
- **Differentiation**: No competitor offers comprehensive driver wellness

#### 18.1.5 Pricing Differentiation

**Transparent Pricing Model**
- **Advantage**: Clear breakdown of surge factors, price lock guarantees
- **Impact**: 89% prefer transparent pricing, 15% higher booking completion
- **Differentiation**: No hidden fees, honest pricing model

### 18.2 Market Positioning Strategy

#### 18.2.1 Value Proposition

**Primary Positioning**:
"For urban commuters who value transparency and sustainability, our platform provides the most honest and eco-conscious ride-hailing experience through our distinctive neomorphic interface that emphasizes clarity and trust."

#### 18.2.2 Target Market Strategy

**Primary Segment: Urban Commuters (25-45)**
- **Size**: 40% of target market
- **Focus**: Reliability, time savings, convenience
- **Expected Market Share (Year 1)**: 3% in Tier 1 cities

**Secondary Segment: Young Professionals (18-30)**
- **Size**: 35% of target market
- **Focus**: Affordability, social features, mobile-first experience
- **Expected Market Share (Year 1)**: 2% in Tier 1 cities

**Tertiary Segment: Business Travelers**
- **Size**: 25% of target market
- **Focus**: Premium service, expense management, reliability
- **Expected Market Share (Year 1)**: 1% in Tier 1 cities

### 18.3 Competitive Response Strategy

**Scenario 1: Price War**
- **Response**: Emphasize total cost vs. base fare, launch subscription plans
- **Advantage**: Transparent pricing prevents confusion

**Scenario 2: Feature Copy**
- **Response**: Continuous innovation, build brand loyalty through community
- **Advantage**: First-mover in driver wellness

**Scenario 3: Regulatory Changes**
- **Response**: Proactive compliance, industry leadership
- **Advantage**: Modern tech stack enables quick pivots

### 18.4 Success Metrics

#### 18.4.1 Year 1 Targets

| Metric | Target |
|--------|--------|
| Market Share (Tier 1) | 3% |
| User Acquisition | 500,000 |
| Driver Network | 50,000 |
| NPS Score | 60+ |
| Safety Rating | 4.8/5 |
| Sustainability Adoption | 50% |
| Revenue | $10M ARR |

---

## Cost Optimization Matrix

### Free Tier Cloud Services

| Service | Provider | Free Tier | Limits |
|---------|----------|-----------|--------|
| **Compute** | Railway | $5/month credit | 500 hours |
| | Render | Free static sites | Sleeps after 15min |
| | Fly.io | 3 shared VMs | 160MB RAM each |
| **Database** | Railway Postgres | 1GB storage | $0/month |
| | Supabase | 500MB database | 1GB transfer |
| **Cache** | Railway Redis | 25MB | Free |
| **Storage** | Cloudflare R2 | 10GB/month | Free egress |
| | Backblaze B2 | 10GB | $0.006/GB |
| **CDN** | Cloudflare | Unlimited | Free plan available |
| **Monitoring** | Grafana Cloud | 10k series | Free |
| | Sentry | 5k events/mo | Free |
| **Email** | Resend | 100/day | Free |
| | SendGrid | 100/day | Free |

### Cost Optimization Strategies

1. **Development**: 100% local with Docker Compose
2. **Staging**: Shared resources, minimal instances
3. **Production**: Free tier cloud with vertical scaling
4. **Database**: Separate only when necessary, consolidate early
5. **Monitoring**: Use open-source solutions (Prometheus, Grafana)
6. **CI/CD**: GitHub Actions (2000 min/month free)

---

## Technical Specifications

### A.1 Database Schema Summary

| Service | Tables | Indexes | Foreign Keys |
|---------|--------|---------|--------------|
| User Service | 5 | 8 | 4 |
| Driver Service | 4 | 6 | 3 |
| Trip Service | 4 | 7 | 5 |
| Payment Service | 5 | 6 | 3 |
| Pricing Service | 3 | 4 | 2 |

### A.2 API Endpoint Summary

| Service | REST Endpoints | gRPC Methods | WebSocket Events |
|---------|---------------|--------------|------------------|
| User | 12 | 8 | 2 |
| Driver | 15 | 10 | 3 |
| Trip | 14 | 12 | 5 |
| Pricing | 6 | 4 | 0 |
| Payment | 10 | 6 | 1 |
| Notification | 4 | 2 | 2 |

### A.3 Service Dependencies

```
User Service ──> PostgreSQL, Redis, Notification Service
Driver Service ──> PostgreSQL, Redis, User Service
Trip Service ──> PostgreSQL, Redis, Driver Service, Pricing Service
Pricing Service ──> PostgreSQL, Redis
Payment Service ──> PostgreSQL, Redis, Stripe API
Notification Service ──> PostgreSQL, MongoDB, Push Provider
```

---

## Security Implementation

### B.1 Authentication Flow

```
1. User submits credentials
2. Server validates and generates JWT (15min access + 30day refresh)
3. Access token stored in memory, refresh in httpOnly cookie
4. Middleware validates token on each request
5. Refresh token rotated on use
6. Tokens invalidated on logout
```

### B.2 Data Protection

- **Encryption at Rest**: PostgreSQL TDE, Redis AUTH
- **Encryption in Transit**: TLS 1.3, mTLS between services
- **Secrets Management**: Environment variables (dev), Vault (prod)
- **PII Handling**: Encryption, access logging, retention policies

---

## Testing Protocols

### C.1 Test Pyramid

```
       ┌─────────────┐
       │    E2E      │  10% - Critical user journeys
       ├─────────────┤
       │ Integration │  30% - API contracts, service interactions
       ├─────────────┤
       │    Unit     │  60% - Business logic, edge cases
       └─────────────┘
```

### C.2 Unit Testing Standards

#### C.2.1 Coverage Requirements

```typescript
// Testing Configuration
export const testingStandards = {
  coverage: {
    statements: 80,    // Minimum statement coverage
    branches: 75,      // Minimum branch coverage
    functions: 80,     // Minimum function coverage
    lines: 80,         // Minimum line coverage
  },
  
  // Critical paths requiring 100% coverage
  criticalPaths: [
    'src/services/pricing/*.ts',      // Pricing calculations
    'src/services/payment/*.ts',       // Payment processing
    'src/services/auth/*.ts',         // Authentication
    'src/validators/*.ts',            // Input validation
    'src/state-machine/*.ts',          // State transitions
  ],
}
```

#### C.2.2 Unit Test Examples

```typescript
// Unit Test Example: Pricing Service
describe('PricingService', () => {
  describe('calculateTripPrice', () => {
    it('should calculate base fare correctly', () => {
      const pricing = new PricingService()
      const result = pricing.calculateTripPrice({
        distance: 5,      // 5 km
        duration: 10,     // 10 minutes
        vehicleType: 'economy',
      })
      
      expect(result.baseFare).toBe(2.50)
      expect(result.distanceFare).toBe(5.00)  // $1/km
      expect(result.timeFare).toBe(2.00)     // $0.20/min
      expect(result.total).toBe(9.50)
    })
    
    it('should apply surge pricing correctly', () => {
      const pricing = new PricingService()
      const result = pricing.calculateTripPrice({
        distance: 5,
        duration: 10,
        vehicleType: 'economy',
        surgeMultiplier: 1.5,
      })
      
      expect(result.surgeMultiplier).toBe(1.5)
      expect(result.total).toBe(14.25)  // 9.50 * 1.5
    })
    
    it('should handle edge cases for distance', () => {
      const pricing = new PricingService()
      
      // Zero distance
      expect(() => pricing.calculateTripPrice({
        distance: 0,
        duration: 5,
        vehicleType: 'economy',
      })).toThrow('Invalid distance')
      
      // Negative distance
      expect(() => pricing.calculateTripPrice({
        distance: -1,
        duration: 5,
        vehicleType: 'economy',
      })).toThrow('Invalid distance')
    })
  })
})

// Unit Test Example: Trip State Machine
describe('TripStateMachine', () => {
  let stateMachine: TripStateMachine
  
  beforeEach(() => {
    stateMachine = new TripStateMachine()
  })
  
  it('should allow valid state transitions', () => {
    expect(stateMachine.canTransition('requested', 'confirmed')).toBe(true)
    expect(stateMachine.canTransition('confirmed', 'arrived')).toBe(true)
    expect(stateMachine.canTransition('arrived', 'started')).toBe(true)
    expect(stateMachine.canTransition('started', 'completed')).toBe(true)
  })
  
  it('should reject invalid state transitions', () => {
    expect(stateMachine.canTransition('requested', 'started')).toBe(false)
    expect(stateMachine.canTransition('completed', 'requested')).toBe(false)
    expect(stateMachine.canTransition('cancelled', 'arrived')).toBe(false)
  })
  
  it('should allow cancellation from valid states', () => {
    expect(stateMachine.canTransition('requested', 'cancelled')).toBe(true)
    expect(stateMachine.canTransition('confirmed', 'cancelled')).toBe(true)
    expect(stateMachine.canTransition('arrived', 'cancelled')).toBe(true)
  })
})
```

### C.3 Integration Testing

#### C.3.1 API Contract Testing

```typescript
// Integration Test: Trip API
import request from 'supertest'
import { app } from '../app'

describe('Trip API Integration Tests', () => {
  describe('POST /api/v1/trips', () => {
    it('should create a trip successfully', async () => {
      const response = await request(app)
        .post('/api/v1/trips')
        .set('Authorization', `Bearer ${testUserToken}`)
        .send({
          pickup: { latitude: 40.7128, longitude: -74.0060 },
          dropoff: { latitude: 40.7580, longitude: -73.9855 },
          vehicleType: 'economy',
        })
        .expect(201)
      
      expect(response.body).toMatchSchema({
        type: 'object',
        properties: {
          id: { type: 'string' },
          status: { type: 'string', enum: ['requested'] },
          riderId: { type: 'string' },
        },
      })
    })
    
    it('should validate required fields', async () => {
      await request(app)
        .post('/api/v1/trips')
        .set('Authorization', `Bearer ${testUserToken}`)
        .send({
          pickup: { latitude: 40.7128, longitude: -74.0060 },
          // Missing dropoff
        })
        .expect(400)
        .then((response) => {
          expect(response.body.code).toBe('VALIDATION_ERROR')
          expect(response.body.details).toContain('dropoff')
        })
    })
  })
  
  describe('PATCH /api/v1/trips/:tripId', () => {
    it('should update trip status with valid transition', async () => {
      const trip = await createTestTrip()
      
      await request(app)
        .patch(`/api/v1/trips/${trip.id}`)
        .set('Authorization', `Bearer ${testDriverToken}`)
        .send({ status: 'confirmed', driverId: testDriver.id })
        .expect(200)
      
      const updatedTrip = await Trip.findById(trip.id)
      expect(updatedTrip.status).toBe('confirmed')
    })
    
    it('should reject invalid state transitions', async () => {
      const trip = await createTestTrip({ status: 'requested' })
      
      await request(app)
        .patch(`/api/v1/trips/${trip.id}`)
        .set('Authorization', `Bearer ${testDriverToken}`)
        .send({ status: 'started' })  // Invalid: can't go from requested to started
        .expect(409)
        .then((response) => {
          expect(response.body.code).toBe('INVALID_STATE_TRANSITION')
        })
    })
  })
})
```

#### C.3.2 Database Integration Tests

```typescript
// Integration Test: Database Operations
describe('Database Integration', () => {
  let db: DatabaseConnection
  
  beforeAll(async () => {
    db = await createTestDatabase()
  })
  
  afterAll(async () => {
    await db.close()
  })
  
  it('should persist trip data correctly', async () => {
    const trip = await TripService.create({
      riderId: testRider.id,
      pickup: { latitude: 40.7128, longitude: -74.0060 },
      dropoff: { latitude: 40.7580, longitude: -73.9855 },
      vehicleType: 'economy',
    })
    
    const persisted = await Trip.findById(trip.id)
    
    expect(persisted.riderId).toBe(testRider.id)
    expect(persisted.pickup.latitude).toBe(40.7128)
    expect(persisted.status).toBe('requested')
  })
  
  it('should handle concurrent updates correctly', async () => {
    const trip = await createTestTrip({ status: 'confirmed' })
    
    // Simulate concurrent status updates
    const update1 = TripService.updateStatus(trip.id, 'arrived')
    const update2 = TripService.updateStatus(trip.id, 'cancelled')
    
    const results = await Promise.allSettled([update1, update2])
    
    // One should succeed, one should fail
    const successes = results.filter(r => r.status === 'fulfilled')
    const failures = results.filter(r => r.status === 'rejected')
    
    expect(successes.length).toBe(1)
    expect(failures.length).toBe(1)
  })
})
```

### C.4 End-to-End Testing

#### C.4.1 Critical User Journeys

```typescript
// E2E Test: Complete Trip Booking Flow
describe('E2E: Trip Booking Flow', () => {
  it('should complete a full trip booking journey', async () => {
    // 1. User logs in
    await page.goto('/login')
    await page.fill('[name="phone"]', testPhone)
    await page.fill('[name="otp"]', testOTP)
    await page.click('button[type="submit"]')
    
    // 2. User enters pickup location
    await page.waitForSelector('[data-testid="pickup-input"]')
    await page.fill('[data-testid="pickup-input"]', 'Times Square')
    await page.click('[data-testid="pickup-suggestion"]:first-child')
    
    // 3. User enters dropoff location
    await page.fill('[data-testid="dropoff-input"]', 'Central Park')
    await page.click('[data-testid="dropoff-suggestion"]:first-child')
    
    // 4. User selects vehicle
    await page.click('[data-testid="vehicle-economy"]')
    
    // 5. User confirms booking
    await page.click('button:has-text("Confirm Booking")')
    
    // 6. Wait for trip confirmation
    await page.waitForSelector('[data-testid="trip-confirmed"]')
    expect(await page.locator('[data-testid="trip-status"]').text()).toBe('Finding Driver')
    
    // 7. Simulate driver acceptance
    await driverSimulator.acceptTrip(testTrip.id)
    
    // 8. Verify driver assigned
    await page.waitForSelector('[data-testid="driver-assigned"]')
    expect(await page.locator('[data-testid="driver-name"]').isVisible()).toBe(true)
  })
})

// E2E Test: Safety Features
describe('E2E: Safety Features', () => {
  it('should trigger emergency alert', async () => {
    await page.goto('/trip/active')
    
    // Click emergency button
    await page.click('[data-testid="emergency-button"]')
    
    // Confirm action
    await page.click('button:has-text("Send Alert")')
    
    // Verify alert sent
    await expect(notificationService).toHaveReceived({
      type: 'EMERGENCY_ALERT',
      tripId: testTrip.id,
      location: { latitude: 40.7128, longitude: -74.0060 },
    })
  })
})
```

### C.5 User Acceptance Testing (UAT)

#### C.5.1 UAT Framework

```typescript
// UAT Configuration
export const uatFramework = {
  phases: {
    alpha: {
      duration: '2 weeks',
      participants: 10,
      criteria: 'Internal team + select users',
      focus: 'Core functionality validation',
    },
    beta: {
      duration: '4 weeks',
      participants: 100,
      criteria: 'Public beta testers',
      focus: 'Performance, UX, edge cases',
    },
    gamma: {
      duration: '2 weeks',
      participants: 500,
      criteria: 'Target market segment',
      focus: 'Market validation, competitive positioning',
    },
  },
  
  successCriteria: {
    taskCompletion: 95,    // 95% of tasks completed successfully
    satisfaction: 4.5,     // Average satisfaction score (1-5)
    nps: 50,              // Net Promoter Score
    errorRate: '<1%',     // Critical errors per session
    responseTime: '<3s',  // Page/feature response time
  },
}
```

#### C.5.2 UAT Test Scenarios

```typescript
// UAT Test Scenario: Rider Journey
describe('UAT: Rider Complete Journey', () => {
  const scenarios = [
    {
      id: 'RIDER-001',
      title: 'Book a ride from current location',
      steps: [
        'Open app and verify location detected',
        'Enter destination',
        'Select vehicle type',
        'Confirm booking',
        'Track driver arrival',
        'Complete trip',
        'Rate driver',
      ],
      acceptance: [
        'Location detected within 10 seconds',
        'Price shown within 2 seconds',
        'Driver matched within 30 seconds',
        'Real-time tracking updates every 5 seconds',
        'Receipt available immediately after trip',
      ],
    },
    {
      id: 'RIDER-002',
      title: 'Schedule a future ride',
      steps: [
        'Enter pickup and dropoff',
        'Select "Schedule for later"',
        'Choose date and time',
        'Confirm scheduling',
      ],
      acceptance: [
        'Reminder notification sent 1 hour before',
        'Driver assigned 15 minutes before scheduled time',
        'Can modify schedule up to 30 minutes before',
      ],
    },
    {
      id: 'RIDER-003',
      title: 'Split fare with friends',
      steps: [
        'Complete booking flow',
        'Select "Split Fare"',
        'Choose split method (equal/custom)',
        'Enter friend contacts',
        'Send payment requests',
      ],
      acceptance: [
        'Split options calculated correctly',
        'Notifications sent to all participants',
        'Payment tracking visible to all parties',
      ],
    },
  ]
  
  scenarios.forEach(scenario => {
    it(scenario.title, async () => {
      const tester = await createUATTester(scenario.id)
      
      for (const step of scenario.steps) {
        await tester.executeStep(step)
        await tester.verifyProgress()
      }
      
      const results = await tester.validateAcceptance(scenario.acceptance)
      
      expect(results.passed).toBe(true)
      expect(results.completionTime).toBeLessThan(300) // Under 5 minutes
    })
  })
})

// UAT Test Scenario: Driver Journey
describe('UAT: Driver Complete Journey', () => {
  const scenarios = [
    {
      id: 'DRIVER-001',
      title: 'Go online and accept rides',
      steps: [
        'Log in to driver app',
        'Complete vehicle inspection checklist',
        'Go online',
        'Receive ride request',
        'Accept ride',
        'Navigate to pickup',
        'Confirm passenger pickup',
        'Complete trip',
      ],
      acceptance: [
        'Vehicle inspection takes under 2 minutes',
        'Ride requests received when online',
        'Navigation updates in real-time',
        'Earnings updated immediately after trip',
      ],
    },
    {
      id: 'DRIVER-002',
      title: 'Handle safety situation',
      steps: [
        'During active trip, trigger safety menu',
        'Test emergency button',
        'Verify emergency contacts notified',
        'Test audio recording feature',
      ],
      acceptance: [
        'Safety features accessible within 2 taps',
        'Emergency response initiated within 30 seconds',
        'All safety actions logged',
      ],
    },
  ]
})

// UAT Test Scenario: Safety & Trust
describe('UAT: Safety Features', () => {
  const scenarios = [
    {
      id: 'SAFETY-001',
      title: 'Women safety option - Female driver request',
      steps: [
        'Enable women safety preference in settings',
        'Request ride',
        'Verify female driver matched',
        'View driver verification badge',
      ],
      acceptance: [
        'Female driver matched within 5 minutes or less',
        'Driver verification clearly displayed',
        'Option to cancel and re-request available',
      ],
    },
    {
      id: 'SAFETY-002',
      title: 'Real-time trip sharing',
      steps: [
        'Start trip',
        'Share trip with emergency contact',
        'Contact verifies they received link',
        'Verify real-time location updates',
      ],
      acceptance: [
        'Share link sent within 3 seconds',
        'Contact can view real-time location',
        'Location updates every 10 seconds',
        'Contact can view trip details',
      ],
    },
  ]
})
```

#### C.5.3 UAT Reporting

```typescript
// UAT Report Generator
export const generateUATReport = async (phase: 'alpha' | 'beta' | 'gamma') => {
  const testers = await UATTester.findAll({ phase })
  const results = await Promise.all(
    testers.map(tester => tester.getResults())
  )
  
  const report = {
    phase,
    date: new Date(),
    summary: {
      totalTesters: testers.length,
      totalScenarios: results.reduce((sum, r) => sum + r.scenarios.length, 0),
      passedScenarios: results.reduce((sum, r) => sum + r.passed, 0),
      failedScenarios: results.reduce((sum, r) => sum + r.failed, 0),
      averageCompletionTime: calculateAverage(results.map(r => r.avgCompletionTime)),
      averageSatisfaction: calculateAverage(results.map(r => r.satisfactionScore)),
      nps: calculateNPS(results.map(r => r.recommendationScore)),
    },
    
    criticalMetrics: {
      taskCompletionRate: calculatePercentage(
        report.summary.passedScenarios,
        report.summary.totalScenarios
      ),
      errorRate: calculateErrorRate(results),
      responseTime: calculateP95(results.map(r => r.responseTimes)),
    },
    
    feedback: {
      positive: extractPositiveFeedback(results),
      negative: extractNegativeFeedback(results),
      suggestions: extractSuggestions(results),
    },
    
    recommendations: generateRecommendations(report),
  }
  
  return report
}
```

### C.6 Performance Benchmarks

| Metric | Target | Critical | Measurement |
|--------|--------|----------|--------------|
| API Response (P99) | <200ms | <500ms | APM monitoring |
| Page Load | <2s | <5s | Lighthouse CI |
| Time to Interactive | <3s | <8s | Lighthouse CI |
| Error Rate | <0.1% | <1% | Sentry/Bugsnag |
| Availability | 99.9% | 99% | Uptime monitoring |
| Database Queries | <50ms | <200ms | APM monitoring |
| WebSocket Latency | <100ms | <500ms | Custom metrics |

### C.7 Test Automation Pipeline

```yaml
# CI/CD Test Pipeline
test:
  stage: test
  
  # Unit Tests - Run on every commit
  unit_tests:
    script:
      - npm run test:unit
      - npm run test:coverage
    coverage: '/Coverage: \d+\.\d+%/'
    rules:
      - if: '$CI_PIPELINE_SOURCE == "push"'
  
  # Integration Tests - Run on merge requests
  integration_tests:
    script:
      - npm run test:integration
      - npm run test:contract
    services:
      - postgres:14
      - redis:7
    rules:
      - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  
  # E2E Tests - Run on staging deployments
  e2e_tests:
    script:
      - npm run test:e2e
      - npm run test:visual
    environment:
      name: staging
    rules:
      - if: '$CI_COMMIT_BRANCH == "main"'
        when: manual
  
  # UAT - Run on release candidates
  uat_tests:
    script:
      - npm run test:uat
      - npm run test:uat:report
    environment:
      name: uat
    rules:
      - if: '$CI_COMMIT_TAG'
        when: manual
```

---

**Document Version**: 2.0  
**Last Updated**: March 2026  
**Review Status**: Complete  
**Next Review**: June 2026