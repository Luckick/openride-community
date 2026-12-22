# Scope and security

This project is a **non-production simulation**. Sharing or serving the repository does not grant authorization to operate a transportation network.

## Included guardrails
- No live passenger addresses, coordinates, messaging, payment, legal identification or personal information.
- Six invented zones as a closed enumeration; a server-enforced price and ETA range.
- Server-side checks for user role, fictional driver approval, request visibility, owner-only quote acceptance, current price and lifecycle transitions.
- SQL parameter binding and restrictive content security policy.
- Operator can pause new requests/quotes/acceptance; already accepted fictional trips may finish and reports remain available.
- SSE contains only invalidation notifications, not trip records; clients refetch role-filtered state.
- Tokens are held in browser session storage, valid for 12 hours, and invalidated on server restart.

## Deliberate limitations
Shared demo identities are publicly selectable in the app, including an operator persona. These are not authenticated accounts, so one test client can select another persona. Do not deploy this server as a real service or expose it to an untrusted audience. The local app does not include real driver/vehicle verification, live operator identity access controls, TLS, a complete abuse-prevention stack, production backups, push notifications, external maps, actual GPS, emergency support, payments, analytics or regulator integrations. The activity log is not tamper-proof. Browser installation is device-dependent; no offline mode.

## Reporting bridge for real software
Before using real users or locations, conduct a privacy/security review; establish a verified incident-response contact and a secure reporting channel. Do not post credentials, real personal information, or details about a real safety incident in public issue trackers.

## Local operating constraints
Different jurisdictions define ride-arrangement services differently, including when the platform is unpaid. Separate a public source-code release from a real transportation launch; seek local legal advice, licenses if required, appropriate insurance, and operational safeguards before any live service.
