---
version: alpha
name: Geolabs Careers
description: Official Geolabs slate and yellow identity applied to the established employment workflow.
colors:
  primary: "#2d3142"
  yellow: "#f4cd00"
  surface: "#ffffff"
  background: "#f3f4f5"
  muted: "#606676"
  line: "#d9dce2"
  focus: "#806000"
typography:
  display:
    fontFamily: "Montserrat, sans-serif"
  body:
    fontFamily: "DM Sans, sans-serif"
rounded:
  DEFAULT: "2px"
spacing:
  page-max: "clamp(90rem, 88vw, 132rem)"
  section: "24px"
---
# Geolabs Careers Design System

## Overview

On November 20, 2026, the user approved adopting the official website's visual identity from test.geolabs.net and the GeoWeb codebase. This supersedes the September rollback's bronze/system-font rule, not its application layout or reliability requirements.

Reference: GeoWeb src/index.css and DESIGN.md; live computed styles confirmed Montserrat, DM Sans and #2d3142 on November 20. Preserve the careers video, approved copy, horizontal progress stages, tasks, validation, draft recovery and HR navigation. Do not reintroduce the rejected fieldbook layout, split hero, left progress rail or condensed typography.

Audience: applicants in Hawaiʻi and California and authorized HR staff. English recruitment; preserve diacritics, existing legal wording, permission boundaries and all document/email behavior. Public careers is a brand surface; application and HR screens are task-focused product surfaces.

## Colors

Use slate #2d3142, yellow #f4cd00, white, soft gray #f3f4f5, muted #606676 and separators #d9dce2. Primary controls use slate with white text; selected steps and HR navigation use yellow with slate text. Yellow is not body text on white. Dark-gold #806000 supplies visible focus on light surfaces; yellow supplies focus on slate.

Semantic validation/success/warning colors remain distinct and retain labels/icons. The original logo artwork is not recolored.

## Typography

Self-host Montserrat 500–800 for headings and DM Sans 400–700 for reading and controls, matching GeoWeb's font packages. Latin subsets include Hawaiian punctuation and normal English text; system fallbacks remain available. No remote font request.

Body: 17px desktop / 16px at 640px and below, line-height 1.7. The job board, applicant form and HR workspace share Montserrat 600 for page titles (28–40px), section titles (21–26px), and group titles (16px). Public job-card titles use the same face and weight at a smaller 20–23px to make the openings easier to scan. DM Sans handles form inputs and reading copy (16px), labels and actions (14px semibold), supporting copy (14px), and compact metadata (12px). Use the shared `brand-*` roles in `src/index.css` for equivalent elements instead of assigning unrelated utility sizes on each screen. Public Careers retains GeoWeb’s hero title clamp(40px, 4.4vw, 64px), or 44px at 640px and below, and its 20px hero lead (18px at 900px and below) at 1.75 line-height. PDF typography stays Arial except typed signatures on original forms, which use bundled Allura to match the document editor. Regular answers, initials, and original field geometry are unchanged.

## Layout

Keep the established application layout and natural document scrolling. The careers landing page, application, and footer share a fluid container with 12–28px minimum side gutters and a width limit that grows with wide screens. The HR workspace uses the full area beside the sidebar with 16px side padding, or 12px when the sidebar becomes a drawer. Section spacing stays clamp(64px, 7vw, 104px), 60px on phones. Application panels retain 32–40px internal padding on larger screens and 20px on phones. Keep long text, dialogs, and confirmation cards at their own readable widths.

Header matches the official GeoWeb masthead: flush-left anniversary artwork, no centered content gutter or bottom border, and a yellow logo panel overhanging the bar. Above 1150px, the bar is 78px and the panel is 260×90px (10px 18px padding); at 641–1150px the panel narrows to 235px. At 640px and below, the bar is 72px and the panel is 216×82px (10px 14px padding); at 360px and below the panel narrows to 198px. Reuse the official 906×300 artwork at public/geolabs-50th-anniversary.png. The 48px unboxed menu button appears at 1150px and below. The portal’s security label uses the official nav’s 14px Montserrat 600 on desktop and 25px / 23px Montserrat 500 in the responsive menu. The masthead remains full bleed; the content retains responsive side gutters. No sticky form footer, new sidebar, or extra animation sequence.

## Elevation & Depth

Use white/soft-gray surfaces and quiet separators. Preserve useful panel boundaries in long forms. No warm gradient wash behind the application. Existing restrained dialog/card shadows remain where they communicate grouping or overlay depth.

## Shapes

GeoWeb's 2px control radius; application grouping panels use 6–8px as a deliberate product adaptation. Shared fields use a higher-contrast neutral boundary and the existing gold focus indicator. Circular step numbers, status pills and media controls retain their semantic shapes. Primary application navigation targets are at least 52px high; other shared actions and step/task targets at least 44px.

## Components

Token ownership is Model B. src/index.css owns RGB channels --brand-ink, --brand-yellow, --brand-muted, --brand-soft, --brand-line and --brand-focus. tailwind.config.js adapts these to brand utilities and neutral palette roles. Legacy navy/bronze/cream aliases are compatibility adapters, not independent palettes. Body/display font variables feed shared elements and Tailwind font families; font-inter is a compatibility utility for DM Sans.

Header, AppFooter, FormField, FormSection, NavigationButtons and Stepper consume shared tokens. Standard applicant dropdowns use Radix Select. Employment month fields use a themed month-and-year popover that retains the stored YYYY-MM value. Full-date fields use a matching calendar beside the native typed input, including on original PDF pages. Compact PDF selects, admin native selectors, and existing state colors remain. Scrollbars use #868b99/#f3f4f5 with muted/ink hover/active and forced-color fallback.

Stepper shows one horizontal stage rail and a short current-task summary. The active stage opens its task menu when it contains multiple tasks; other stage buttons navigate directly. Back and Continue remain the primary path. StepShell owns immediate focused task replacement without blank frames. Application owns validation, drafts and submission. No business behavior, policy text, PDF layout, signatures, authentication or email routing changes are authorized by this visual work.

## Do's and Don'ts

- Match the official website's identity, not its content or marketing information architecture.
- Keep all applicant/HR actions, focus recovery and reduced-motion behavior.
- Verify fonts, colors, contrast, mobile overflow, open selects, and draft/submission workflows.
- Run `npm run test:official-brand` against the local preview. Set `GEOWEB_REFERENCE_URL=https://test.geolabs.net` to compare the same viewports directly with GeoWeb’s Careers page.
- Run `npm run test:shared-brand` to verify the same type and control roles across Careers, the application, and HR with local synthetic data.
- Do not deploy or send real applications/emails as part of visual testing.
- Do not replace authentic assets or invent company claims.
