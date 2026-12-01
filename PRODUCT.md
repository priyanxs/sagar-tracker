# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Campus transport administrators who manage SISTec routes, fleet status, assigned drivers, and transit advisories.

## Product Purpose

Sagar Tracker gives transport administrators one place to maintain route operations and monitor campus fleet activity.

## Positioning

No product-specific differentiator has been confirmed beyond the combined route-management and fleet-monitoring workflows.

## Operating Context

Administrators use the web dashboard to check fleet activity, maintain route and driver records, refresh GPS telemetry, manage advisories and transport-desk contacts, and import or export route data.

## Capabilities and Constraints

- Preserve the current overview, fleet and route directory, live GPS, drivers and desk, and advisories workflows.
- Preserve route and stop records, driver details, telemetry fields, duty states, contact records, and existing administrative actions.
- Route data can be imported from and exported to branded Excel workbooks; route JSON and telemetry CSV exports are also available.
- Keep the dashboard usable on phones and laptops, with legible status, accessible controls, and responsive navigation.

## Brand Commitments

- Preserve the SISTec name and logo.
- The requested design reference is a balanced interpretation of Uber and Apple web design; do not copy either company's assets or imply affiliation.

## Evidence on Hand

- Existing admin dashboard and functionality: `web/src/components/AdminDashboard.tsx`.
- Existing SISTec logo: `web/public/sistec-logo.png`.
- Existing route, telemetry, and advisory data structures: `web/src/types/transit.ts`.

## Product Principles

- Make fleet health and service state easy to scan.
- Keep route and driver operations direct and dependable.
- Make live, stale, offline, and off-duty states distinct without relying on color alone.
- Preserve existing data and actions across screen sizes.
