# RELEASE NOTES - v1.5 Order System Stable

## Version Scope
This stable release locks the following capabilities:

- Unified Message Flow
- Translation Middleware
- Redis + BullMQ Queue
- Chat Console
- TikTok Channel Adapter
- Product Knowledge
- Order System

## Order System API

- `/api/v1/orders/search`
- `/api/v1/orders/:id`
- `/api/v1/orders/:id/shipment`

## Automated Verification

- Script: `core/scripts/verify-order-api.ps1`
- Command: `npm run verify:order`
