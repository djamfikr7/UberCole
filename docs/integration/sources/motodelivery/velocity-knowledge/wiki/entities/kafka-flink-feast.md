---
tags: [streaming, events, kafka, flink]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Kafka Flink Feast

Event streaming and ML feature pipeline — blueprint requirement, partially implemented.

## Current State
- Kafka + Zookeeper containers added to docker-compose (port 9092)
- Flink: not containerized, not implemented
- Feast: configuration exists but not connected (see [[Feature Store]])
- kafka-python in requirements.txt but not imported by any service

## Blueprint Intent
Stream order events, location tracking, and user actions through Kafka. Flink processes streams for real-time features fed to Feast. ML services consume features for predictions.

## Gap
No Kafka topics configured. No Flink jobs. No Feast data pipeline. The streaming layer is infrastructure-only without functional implementation.
