# Unit Settings

[Architecture](../architecture/06-unit-system.md) · [Registry](../../packages/units/src/registry.ts) · [Shared contracts](../../packages/contracts/src/units/unit-preferences.contract.ts) · [Service](../../apps/api/src/modules/units/units.service.ts) · [Workspace](../../apps/web/src/features/units/unit-settings-screen.tsx)

## Using the workspace

Open **Data → Setup → Unit Settings**. Select the configured project, one of its wells, Geometry or Mud Pumps beneath a well. Select **Edit** to acquire a five-minute lease. The form renews the lease every two minutes. Choose individual units and decimals or apply a preset. Presets set all relevant unit fields and leave precision unchanged. Custom indicates a mixture of supported units.

Only **Save changes** submits the draft. **Discard** releases the lock and refreshes the saved settings. Switching scopes with unsaved edits requires confirmation. If the lease expires or a version changes, discard and reopen before retrying. **History** displays recorded effective values. To restore, enter edit mode with a clean draft, choose a previous version and confirm the separate restore operation.

## Catalogue and definitions

Oilfield uses canonical units except for efficiency, displayed as a percentage of the canonical ratio. The table shows display symbols. Persist the registry IDs within their quantity, including the distinction between mud density and concentration.

| Key | Oilfield | SI | US Customary | Other choices |
| --- | --- | --- | --- | --- |
| depth | ft | m | ft | |
| diameter | in | mm | in | |
| volume | bbl | m³ | US gal | L |
| capacity | bbl/ft | L/m | US gal/ft | |
| mud_density | ppg | kg/m³ | lb/ft³ | |
| dynamic_viscosity | cP | mPa·s | cP | |
| kinematic_viscosity | cSt | mm²/s | cSt | |
| concentration | lb/bbl | kg/m³ | lb/US gal | |
| pressure | psi | kPa | psi | bar, MPa |
| pressure_gradient | psi/ft | kPa/m | psi/ft | |
| temperature | °F | °C | °F | |
| temperature_difference | Δ°F | Δ°C | Δ°F | |
| flow_rate | US gal/min | L/min | US gal/min | m³/min |
| stroke_length | in | mm | in | |
| displacement | bbl/stroke | L/stroke | US gal/stroke | |
| power | mechanical hp | kW | mechanical hp | |
| spm | strokes/min | strokes/min | strokes/min | |
| efficiency | % | % | % | |
| penetration_rate | ft/h | m/h | ft/h | |
| mass | lb | kg | lb | |
| force | lbf | N | lbf | |
| torque | lbf·ft | N·m | lbf·ft | |

The SI preset uses practical metric display units. Both oilfield and US presets retain cP and cSt. Pressure and mass use the avoirdupois pound and standard gravity where force is required. A petroleum barrel holds 42 US liquid gallons. One US liquid gallon contains exactly 231 cubic inches. The international foot applies throughout.

The definitions follow [NIST SP 811 Appendix B.8](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8) and [NIST Handbook 44 Appendix C](https://nvlpubs.nist.gov/nistpubs/hb/2026/NIST.HB.44-2026.pdf#page=547). The registry derives compound scales from base definitions. Only temperature readings use the Fahrenheit offset. Temperature differences use a linear scale. Specific gravity, Imperial gallons and funnel test protocols are outside this catalogue.

The pure units package exposes convert, toCanonical, fromCanonical and isCompatible. Unsupported combinations and non-finite numbers are rejected. Keep calculations at full available precision. Display formatting happens after conversion, with 0–6 decimals and half-expand rounding (ties away from zero). Missing measurements display as a dash. Default precision is four decimals for capacity, displacement and pressure gradient, two elsewhere.

## Ownership and persistence

[Migration 0004](../../packages/db/migrations/0004_unit_preferences.sql) adds one table with organization/project and project/well composite foreign keys, partial unique indexes per owner, mode, version, timestamps and separate JSONB maps for units and precision. No scientific factors or descendant copies are persisted. Registry validation restricts keys and compatible IDs.

- Projects without a row resolve Oilfield defaults at version zero. Reading performs no backfill.
- Wells inherit dynamically. Geometry belongs to one well and exposes depth, diameter, volume and capacity. After [migration 0005](../../packages/db/migrations/0005_mud_pumps.sql), [Mud Pumps](PUMPS.md) is a sibling of Geometry with diameter, stroke length, flow, displacement, pressure, power, speed and efficiency. Each field reports its nearest explicit source.
- Partial settings store explicit selections only, even when equal to the parent. Reset one unit or precision independently. Removing the last field restores inheritance.
- Detach copies the current effective draft into a complete configuration. A detached well can still supply module defaults. Keep the introduction defaults of future quantities fixed in the registry so older detached records resolve missing keys independently of ancestors. Reset to parent clears the whole child configuration after confirmation.
- A short project row lock serializes writes during resolution, including first saves. The server verifies lease, scope and expected versions. Real changes atomically save settings, business version and audit event. No-op saves consume the lease without a version. History snapshots include explicit and effective preferences. Restore copies the recorded explicit configuration and resolves inherited fields against today's parent.

## Local API

Use the existing development-only operator and configured project from [Inventory](INVENTORY.md). The base path is `/api/v1/unit-settings/:scope/:owner_id`. Scope is `project` with the configured project UUID, or `well`, `geometry` or `pumps` with a well UUID from that project. Organization and actor come from the server context.

| Request relative to base | Behavior |
| --- | --- |
| GET | Explicit preferences, effective fields, parent and version vector |
| POST /lock | Acquire using an empty JSON object |
| POST /lock/renew, DELETE /lock | Renew or release with lock_id |
| PATCH | Submit lock_id, expected_versions and preferences containing mode, units and precision |
| GET /versions | Paginated history with page and page_size |
| POST /restore | Submit lock_id, expected_versions and version_id |

Use the returned version vector as received. Presets, detachment and resets are draft transformations submitted through the same validated PATCH. TanStack Query refreshes effective settings after writes. The browser uses the shared registry directly.

## Geometry and history

[Wellbore](WELLBORE.md) accepts original kickoff MD in ft or m. The API derives branded feet and saves original and canonical values atomically without rounding. PostgreSQL verifies the relationship and prevents edits to either representation. Geometry preferences set the input default, table units and diagram labels. Changing the inline unit never edits preferences. Historical tree views retain the original value and unit.

Preference writes leave wellbores, saved calculations and report history untouched. Future reports must capture their own effective preferences when recorded. Historical report modes, additional modules, reusable profiles, and a standalone converter remain outside this implementation. Live physical intervals store original depths and diameters with canonical feet and inches. The sample workspace remains local. Production authentication and project assignment remain subject to the existing platform restrictions.
