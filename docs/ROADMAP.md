# Roadmap

## v0.1 — shipped

- Self-contained English/Chinese responsive web UI.
- Fictional zones; no real passenger or driver location.
- Persistent multi-client market: quote, accept, cancel, start, complete.
- Event stream and operator audit log.
- Test driver approval, reports, and market pause.
- Reproducible run/test steps and container configuration.

## v0.2 — controlled usability pilot (still simulation)

- Replace shared personas with invite-based test accounts and independent operator authentication.
- Add CSRF strategy if cookie auth is adopted; account session revocation, rate limiting, abuse monitoring, TLS.
- Add explicit permissions and immutable, privacy-aware audit logging.
- Add browser-level tests in CI, stress/latency tests, and a data retention policy.
- Interview riders and drivers about community trust, time-to-quote and benefit from the model.
- Collect only synthetic trip metrics in pilot; do not collect personal documents.

## v0.3 — jurisdiction-specific authorized integration (not implemented)

- Decide whether to serve an authorized existing carrier as a software vendor or apply for local operating authorization.
- Obtain written regulatory/legal advice on the exact service design. Define service region, rider terms, driver requirements, insurance and incident procedures.
- Add region policy enforcement that blocks new active requests outside approved regions.
- Integrate licensed map/geocoding provider where permitted and show only necessary location details.
- Implement verified identity/driver/vehicle checks, secure location handling, trip safety, emergency escalation, and incident response.
- Enable negotiated fares, actual pickup scheduling and settlement only after required local approvals.
- Separate legally authorized operators with explicit tenancy isolation, stronger audit, encrypted data and backups.

The first real-world pilot should have a legally authorized local operator. There is no commitment to open any city or country without that validation.

## Metrics to validate

1. Time from request creation to first viable quote.
2. Quote-to-accept conversion and cancellation rates.
3. Driver earnings net of vehicle, insurance, tax and time costs.
4. Passenger total price and actual wait relative to existing alternatives.
5. Incident rates and compliance costs per completed trip.

Public access is not a validation goal until authentication/security and legal scope are established. An open-source code release can be public while the simulation stays local/private.
