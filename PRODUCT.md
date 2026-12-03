# Product

<!-- impeccable:product-schema 1 -->

> Product truth for ilmulquranus.org. Derived from `docs/spec/README.md` (spec v2.0, Aug 2026) and confirmed by the document owner on 19 Nov 2026. Visual rules live in `DESIGN.md`, not here.
>
> **Spec divergence.** The owner's answers on 19 Nov 2026 change five things in the spec. They are listed under *Decisions that supersede the spec*. Until `IlmulQuran-USA/iqu-web-platform` is updated to match, those five items follow this file, and the spec wins everywhere else.

## Platform

web

## Users

- **Parents and guardians (primary).** Muslim families in the United States and Canada choosing live Quran and Islamic classes for their children (Kids 5–12, Teens). They are handing over their children's religious education and need to trust the teachers. Over 60% of traffic is mobile, and most enrolments happen on a phone. Their questions, in order: *Who teaches?* · *Will the class times work in my time zone?* · *What does it cost, and can I get help?* · *What happens after I click?*
- **Adult learners and sisters.** Some enrol for themselves. Some need a female instructor. Brothers learn with male teachers. Sisters, and boys up to age 10, can learn with a female teacher. (Owner, 20 Nov 2026.)
- **Donors.** Supporters in the US and Canada giving sadaqah, Zakat or monthly support. They look for 501(c)(3) status, the EIN, where the money goes, and whether Zakat is handled correctly.
- **Students (portal).** They join classes, follow their Sabaq / Sabqi / Manzil progress, do homework, and read reports and certificates.
- **Teachers (portal).** Huffaz, Ulama and Mufti in Bangladesh who teach students in North America. They work in Dhaka time with the student's local time alongside, and they are often away from a desk. Their most-used screen is the class record after each class.
- **Admin and ops (portal).** A small team (5+). Their day starts on the live board and the flags queue. They also run registrations, scholarships, coupons, donations, reports and settings.

## Product Purpose

A Next.js rebuild of ilmulquranus.org that replaces WordPress. It has three parts: a public site, a staged enrolment funnel, and an authenticated portal for four roles.

Ilm-Ul-Quran USA is **a charity that teaches, not a commercial academy that happens to be Islamic.** The site has to bring in enrolments and donations side by side without either one weakening the other. A parent researching Hifz should never feel asked for money.

Success means:
1. Browsing parents become enrolled students.
2. Visitors become donors.
3. The quality of the teachers is visible.
4. Families have a home after they enrol.
5. The site looks like an institution, not a template.
6. Every class can be verified.

Non-goals for v1: a self-serve course marketplace, native apps, in-house video, and a public forum or social feed.

## Positioning

- **Qualified scholars teach every class.** Classes are live and led by Huffaz, Ulama and Mufti. Our teaching is hard to match on credentials, while commercial academies win on price and convenience.
- **A real 501(c)(3) that gives about half its seats away.** Listed prices are the full monthly fees; families who need help can ask for a reduced fee (30%, 45% or 50% off) or a full scholarship, and about half of our students receive help with fees. No discount applies to everyone. Donations go to the scholarship fund.
  - **Claim corrected (owner, 26 Nov 2026):** "Nearly half of our students study free" (owner, 22 Nov 2026) is replaced everywhere by "About half of our students receive help with fees." **Source:** the live `iqu-registration` data, read-only on 25 Nov 2026: of **91** active monthly students, **48** get help with fees (a reduced fee or a full scholarship) and **10** pay $0; the November 2026 discount ledger counts 46 of them. "Study free" described only the 10. Recheck the share against the live data before repeating it on a new page.
- **Attendance is measured, not reported.** Zoom join and leave events give the *overlap*, meaning the minutes teacher and student were in the class at the same time. Nobody marks attendance. A teacher cannot claim a class that did not happen, and a teacher no-show is shown as clearly as a student absence. Teacher pay is calculated from verified minutes.
- **Hifz is taught properly.** Sabaq / Sabqi / Manzil tracking matches how the classes are actually taught. We keep those terms and explain them once.

## Operating Context

- **Teaching:** Classes run on Zoom meetings owned by the organization. The portal hands out the join link and reads Zoom's webhook events. Until the Zoom API is connected, admins paste meeting links by hand, and everything downstream must work the same way.
- **Time zones:** Classes go from Bangladesh (Dhaka) to North American zones. Class times are the main practical objection families raise. Every time shown carries its zone label, using the year-round names ET, CT, MT, PT and AT (Atlantic), never CST/CDT/EST/EDT, which change with daylight saving. Teachers see two clocks, and a warning appears in the two weeks before each North American daylight-saving change.
- **Class times are flexible (owner, 20 Nov 2026).** There is no teaching-hours window; spec §7.1's "6 AM–11 PM" is superseded. Each family chooses its own start time, end time and time zone when it enrolls (the live enrollment form works this way), and a teacher is matched to that time.
- **Messaging (v1, confirmed):** The portal runs alongside the existing channels and does not replace them.
  - **Telegram** stays for admin and teacher alerts through the existing Google Apps Script bots (teacher scheduling, daily reports, class reminders, cutoff notices, no-show and not-held alerts).
  - **Families** get email and in-app notices from the portal.
  - **WhatsApp is manual only.** The admin uses a *Copy message* button and pastes the text into WhatsApp. There is no WhatsApp API.
  - Whether the portal later replaces Telegram is still open.
- **Donations:** Zeffy, synced into `iqu_zeffy_payments`. That table is the only record of giving.
- **Tuition billing:** Stripe checkout during enrolment. After the free first month, tuition is charged on the 1st of each month (K1, closed 24 Nov 2026).
- **Analytics (owner, 26 Nov 2026):** Google Analytics 4 stays, and the Privacy Policy keeps naming it. On the new site GA4 loads **only after statistics consent**, built together with the consent banner (before cutover). Live IDs, read-only from Site Kit on 26 Nov 2026 (public, they appear in every page's HTML): GA4 measurement ID **`G-7QQ7S0EX1T`** (property 536990356, web data stream 14852904439); the live site also loads Google Tag Manager container **`GTM-ND5JF9P2`**.
- **Other tools:** Brevo (newsletter only), Meta Ads (the Meta CAPI Lead event fires on enrolment confirmation, with deduplication, consent-gated), WordPress. Transactional and contact-form email goes through the Gmail API from the same account as today (owner, 24 Nov 2026). Until cutover, the live site and the `iqu-registration` plugin stay the source for current data.
- **Existing data:** `iqu_registrations` (50 fields per enrolment), `iqu_zeffy_payments`, and `iqu_coupons`. The enrolment redesign changes how these are presented, not the data model.

## Capabilities and Constraints

**Public site:** home, course catalog and course detail (6 courses), instructor directory and profiles, about, why us, transparency and finances, impact, donate, programs (Summer Ilm Camp, Weekend Islamic School), camp results, blog, FAQ, contact, teach with us.

**Enrolment funnel (`/enroll`):** five steps (Student · Course · Schedule · Fees · Review), then a confirmation page; Weekend and Summer use the same template with fewer steps. Progress autosaves on the family's device. The Schedule step takes the family's time zone (detected, then confirmed), days, class length and an availability window (From/To; no slot grid; times are flexible). The Zakat scholarship has its own page (`/scholarship`). The enrollment decisions of 24 Nov 2026 are listed under *Closed decisions*.

**Portal:** student `/s/*`, parent `/p/*`, teacher `/t/*`, admin `/a/*`, all inside one shell. Attendance uses exactly six statuses: Present · Partial · Technical issue · Student absent · Teacher no-show · Class not held. Attendance thresholds are read from settings because they will be calibrated from three weeks of live data. Teachers request corrections, and admins approve them (v1: the teacher portal has no class record, so no correction entry there; see *Portal and admin frontend*, decision 6). Parents confirm the week's classes every Friday, and any family can report a problem with a class.

**Decisions that supersede the spec (owner, 19 Nov 2026):**
1. **Fees are published.** Course cards and pages show a from-price with a scholarship note. Real per-course fees already exist in the live `iqu-registration` WordPress plugin, which prices by course. Take fees from there and never invent one. Until they are connected, show `$XX`.
2. **No sibling discount.** Every child pays the full fee. *This conflicts with* spec §7.3 section 7, §7.11, §7.17 Step 4 and §7D.4 Billing. Do not build a sibling discount line, an auto-apply, or a sibling column in the fee table.
3. **Tuition is in USD only.** *This conflicts with* spec §9.2 ("note where CAD is accepted") for tuition. The donor FAQ question about giving in CAD (§7.10) is a Zeffy matter and is separate from this.
4. **The trial is the first month free.** After *Enroll for Free*, the guardian adds a card at Stripe checkout. After the free first month, tuition is charged on the 1st of each month (K1, closed 24 Nov 2026). *This conflicts with* spec §7.17 ("No payment is taken in this flow") and the Step 1 reassurance line *"No payment is required to start."* Copy must not claim that no card is needed. Say that nothing is charged during the free month.
5. **Home hero: Concept B is the default; A and C are selectable.** Admins edit the hero's layout, text, image and featured instructors without code, in the Next.js admin portal at /a/settings/home, built with the portal after the public site. Until then the hero is changed only in src/content/home-hero.ts.

**Hard constraints carried from the spec:**
- WCAG 2.1 AA.
- Mobile-first, checked at 375 and 1440.
- Performance budgets: LCP < 2.0 s, CLS < 0.05, INP < 150 ms, marketing-route JS < 180 KB gz.
- English first, with copy structured so Bengali and Arabic can be added without a redesign.
- Dates are written as `30 Aug 2026`, with the Hijri date where it means something.
- Name fields accept Unicode and long, four-part names.

**Never build:** Join / Not Join buttons, start and end time inputs, teacher Present / Absent selection, "Mark class as completed", class recordings, or any automated WhatsApp send.

**Open product decisions (do not resolve silently):**
- Whether the portal replaces Telegram after v1.
- Whether Bengali launches as a second locale in v1 or v2 (§10.3 Q6).
- Who may approve a correction (§10.3 Q8).
- Whether a donation tab stays inside the student and teacher portals (§10.3 Q9).
- How long raw Zoom events are kept (§10.3 Q10).
- The attendance thresholds (§10.3 Q4, set from Phase 0 data).

**Closed decisions:**
- **K1 · Billing date**, closed by the owner, 24 Nov 2026: "After the free first month, tuition is charged on the 1st of each month." This is the live plugin's rule (billing day 1). All copy uses this sentence; "charged monthly on your billing date" is retired.
- **Help families and the card** (owner, 24 Nov 2026): a family that asks for help with the fee adds a card only after the admin agrees the fee, as today. The form never sends them to Stripe.
- **Enrollment funnel `/enroll`** (owner, 24 Nov 2026; plan `F:/iqu-setup/reports/enroll-shape-plan.md`, architecture `enroll-architecture.md` Option A). Every feature of the live WordPress forms is kept unless listed here.
  1. Raw IP: stop storing it on the new and the old form, and clear the 83 stored IPs (plugin task). The IP goes to Meta only with marketing consent and is never stored.
  2. Families can ask for help in the form: 30%, 45%, 50% or full, plus an optional private note.
  3. Card for help families: only after the admin agrees the fee (as above).
  4. Time zones: Eastern, Central, Mountain, Pacific, Atlantic, Alaska, Hawaii, plus Other (the IANA list). The IANA zone is stored.
  5. From/To on the Schedule step is an availability window, not the exact class time.
  6. Quran level: the spec's four levels (cannot read Arabic letters yet · reading Qaidah · reading the Quran · memorising), added to the plugin; the old three stay readable.
  7. The course the family picked is stored (`course_variant`), e.g. Noorani Qaidah vs Quran Nazirah.
  8. Quranic Arabic Mastery — Level 1 is fixed at 4 days a week on the website; admins and imports can override.
  9. Submit labels follow the route: "Continue to card setup" (card), "Send my enrollment" (review, help request), "Enroll in the Weekend program" (Weekend), "Continue to payment" (Summer). Never "free trial".
  10. v1 saves progress on the family's device only (localStorage). An emailed resume link comes later.
  11. The card and Summer payment resume pages stay on WordPress (proxied) for v1.
  12. A details-only update (an active student enrolling again) sends no "New Registration" and no Lead: a "Details updated" Telegram and one family email instead.
  13. Next-step timing: "We will contact you on WhatsApp within 24–48 hours" (the live wording).
  14. Countries are picked from a list, with the United States and Canada first.
  15. Languages have an "Other" choice with a text field.
  16. "Memorized so far" is required for Hifz and optional for every other course, the same rule in the browser and on the server.
  17. Summer: the level comes from the date of birth. Summer wording never says "free" (the fee is $40); only the Weekend program is free.
  18. Summer in `/enroll` is Stripe-only; the plugin's Zelle/Zeffy mode is not supported there (owner sign-off).
  19. Hadith for the confirmation (owner-approved): خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ, "The best of you are those who learn the Quran and teach it." (Sahih al-Bukhari 5027).
  20. Bot protection: reCAPTCHA v3 on the Next hosts.
  21. Body copy spells "enrollment" (US).
  22. A light phone field, US and Canada first, E.164 output.
  23. Review reasons keep their detail and can be resolved (N7); notifications go out after routing and carry the route (N8).
  24. The "New Registration" Telegram keeps its fields and adds route, status, review reasons, course variant and time zone label.
  25. The Weekend timing consent is sent and stored with a timestamp (N9).

  Corrections to the plan: (A) the Summer fee step offers Standard $40, Existing student, and "I need help with the fee" (pay what you can or request a free place); $30 is never shown anywhere public. (B) K1 is closed (above). (C) The Fees reassurance is the live line "No child's place is ever affected by cost." (D) The review-route confirmation uses decision 13, never an invented "1–2 days". (E) While Summer is between seasons, `/enroll?program=summer-ilm-camp` says only "2027 dates coming soon" (no notify option until Brevo exists).
- **Enrollment runs on Next.js only** (owner, 24 Nov 2026; replaces the WordPress-backend plan "Option A"; architecture in `F:/iqu-setup/reports/enroll-next-native-architecture.md`). The family completes `/enroll` and goes straight to the Stripe card step; WordPress is not in the enrollment path, and the `iqu-registration` plugin is retired from enrollment after cutover (it remains the specification: every behaviour in the parity table has a Next.js equivalent). Resolved the same day:
  - The 39 "no_account" Stripe events were two manual test subscriptions on the founder's customer (not families); the owner is cancelling them. The new webhook acts only on objects IQU tagged.
  - From 1 Dec 2026 the 63 imported current students are billed by the WordPress plugin (Zelle ends 30 Nov). Migration links those plugin-created customers and subscriptions into the new database; nothing is recreated and no family is billed twice.
  - Bulk CSV/XLSX import of existing students is day 1.
  - Admins: faijullah, muhammadnurulahsan, shafiq_utd. Refunds: faijullah and muhammadnurulahsan only (the plugin's refund list). Refunds happen in the Stripe Dashboard in v1.
  - IQU-branded receipt emails on day 1; a consent banner (Complianz parity) before cutover, with Meta Pixel and CAPI consent-gated.
  - Email goes through the same Gmail account as today (Gmail API, OAuth), not Brevo; the contact form uses the same mailer.
  - The 9 PM daily summary stays one message (registrations, tuition, donations). From switch day the Next cron sends it and reads donation totals from a read-only signed WordPress endpoint until the giving pages move.
  - Vercel Pro and a private repository are required before the Stripe phase. Cutover mid-January 2027, mid-month, never near the 1st; fallback mid-March 2027 (after Ramadan and Eid). 30-day rollback.
  - Retention (owner, 26 Nov 2026; replaces "students who were ever billed are archived forever"): billing and payment records are kept **7 years after the family's last payment**; all other records are kept **24 months**. This keeps the live Privacy Policy's promise ("for up to 7 years afterwards"). Admin-added existing students get no free month.
  - Pre-charge reminder (owner, 26 Nov 2026): the Tuition Policy promises "you receive an email reminder before that date", but the live plugin never sends one. Next.js sends an IQU-branded email **7 days before a family's first charge** (P2 plan; P4 cron + Gmail mailer). The promise stays on /legal/refund. Zeffy donations stay on WordPress for now.
- **Portal and admin frontend** (owner, 27 Nov 2026; plan `F:/iqu-setup/reports/frontend-portal-admin-plan.md`). Every remaining page is built now on a mock data adapter (realistic, invented, deterministic) behind one typed interface per domain, so each page later switches to the live API with no redesign (`PORTAL_DATA=mock|live`). Four preview accounts on dev only (admin@, teacher@, parent@, student@ ilmulquranus.org; the password only from `PREVIEW_DEFAULT_PASSWORD`), deleted before go-live. Portal, admin and login 404 on production until the live adapter is on.
  1. Demo changes persist for that user's session.
  2. The portal top bar shows "Preview · sample data" on dev.
  3. Mock invoices may use the published per-course fees.
  4. Summer results: Home links to `/programs/summer-ilm-camp#results`; the Summer page drops its outbound link until `/results/summer-2026` is built.
  5. `/my-billing` and `?iqu_pay=` keep redirecting to `wp.ilmulquranus.org` at cutover: an accepted temporary exception to "no link to the old site", until `/billing/[token]` ships.
  6. **Teachers keep Telegram and Google Sheets.** Teachers post daily class updates in the brothers' and sisters' Telegram groups with `/classformat`; the bots send cutoff reminders, daily reports, a monthly report and Best Teacher on the 1st; missing days are deducted from salary days; a per-teacher Google Sheets attendance → central report → salary system also exists; teachers have limited English. **The teacher portal has no class-record or attendance entry.** Telegram and Sheets stay the system of record for teachers. The teacher portal shows schedule, students and progress only, and sends no notification a bot already sends. (This supersedes spec §7D.5's class record and six-hour window for v1.)
  7. No teacher messages screen: parents' messages go to admin. **Handed-in homework goes to the team the same way** (owner, 2 Dec 2026): an adult learner's answer, with its file, lands in the admin inbox and on her family's admin page, never in a teacher inbox. **Parents hand in homework for each child** (owner, 2 Dec 2026): children have no login of their own, so on each child's page (`/p/children/[id]`) the parent hands in that child's homework with the same form as `/s/homework`. It is labelled "Handed in by <parent name>" and reaches the admin inbox and that family's admin page the same way. A parent can hand in only for their own children; another family's child is a real 404.
  8. **Parents see each class's status and length, not exact minutes** (closes spec §10.3 Q7). **Adult learners too** (owner, 2 Dec 2026): a student who pays her own billing sees each class's status and length, never the Zoom minutes.
  9. Donations admin reads Zeffy data through a read-only signed WordPress endpoint; Zeffy settings stay in WP admin.
  10. `/preview/parent-dashboard` is retired once `/p/overview` exists.
  11. Every export follows the visible filters.
  12. The billing day is shown read-only as "1st" (K1).
  13. Changing a reduced fee's fund applies to new months only and is logged; past ledger rows are never rewritten.
  14. In the demo family, Maryam is fully funded (full scholarship).
  - **Live plugin facts recorded** (iqu-registration v3.7.20, read-only, 27 Nov 2026): coupon codes end in **6** random characters (`{SHORT}-{YYMMDD}-{RAND6}-{VALUE}`; PLUGIN-INVENTORY's "RAND4" is wrong); the plugin has a billing-day setting (1–28), shown read-only as the 1st (K1); the registrations and coupon exports ignore the active filters (fixed in the new admin).
  - **Admin parity answers** (owner, 3 Dec 2026; checked against the live iqu-registration 3.7.22, read-only; report `F:/iqu-setup/reports/admin-parity-batch5.md`):
    1. **Birthday wishes:** the live text (`class-iqu-birthday.php` MESSAGE_ADULT for students 18 and over, MESSAGE_CHILD for the parent of a younger student), with two changes: "Qur'an" is written "Quran" (house style), and the citation "(al-Hakim)" is written "(al-Hakim, al-Mustadrak 7846)".
    2. **At most 6 students on one family billing record** (live MAX_KIDS = 6). Adding a 7th is refused: "This family already has 6 students on billing, the most one billing record can have."
    3. **The Zelle end date stays editable in Settings**, as live (current value 30 Nov 2026). As live, whenever a date is set, payment messages add "From [date], tuition can no longer be sent by Zelle."; an empty date leaves the line out.
    4. **Coupons stay deletable, even after use**, as live: past uses stay in the record, and the code stops working.
- **K2 · Phone number** (CONTENT-ADDENDUM.md §7), closed by the owner, 22 Nov 2026: +1 (214) 529-3544 is correct (the live Contact page and the enrollment plugin). The (214) 662-1591 on the live About page is outdated; never use it.

## Brand Commitments

- **Name and entity:** Ilm-Ul-Quran USA, the trading name of AL HASANAH FOUNDATION · 501(c)(3) · EIN 93-3902300 · 100 N Central Expy Suite 914, Richardson, TX 75080 · ilmulquranus.org. The tax ID sits next to every donation ask and appears in the footer identity column.
- **Voice:** warm, respectful and professional, suited to an Islamic educational nonprofit. Clear, simple English. Dignified about money: asking for help must never make a family feel audited, and must never affect a child's place.
- **Islamic etiquette:** Quran and Hadith appear as typography with a full citation, in their own right-to-left block, never as decoration and never over a photo. Islamic topics are treated with respect.
- **Honesty:** no countdowns or false scarcity (the one exception is a real Summer Camp registration deadline). No stock photos of a child at a laptop. Nothing that looks like an SEO-farm academy.
- **Testimonials and sample content (owner, 21 Nov 2026):** Testimonials and sample content are shown for admin review; replace or confirm them before the public launch. They carry the status `sample`, render everywhere without a badge, and `npm run content:check` lists them under "Sample content to replace" (a warning, never a build failure). Before launch, every testimonial must be a real parent's own words, given with consent (US FTC rule on fake reviews and testimonials, 16 CFR Part 465). Never star ratings or review counts.
- **Spelling (owner, 21 Nov 2026):** always write Quran (no apostrophe), and Quranic, everywhere: UI copy, headings, metadata, alt text, structured data, content, tests and comments. Course names follow: Quran Hifz, Quran Nazirah, Tarjumatul Quran. The organisation name stays Ilm-Ul-Quran USA.
- **Teacher titles (owner, 21–22 Nov 2026):** Najiba Mahzabin Jeba (`/instructors/najiba-mahzabin-jeba`), Maha Rashed (`/instructors/maha-rashed`) and Alauddin Khilzi (`/instructors/alauddin-khilzi`) are written with no title; their old slugs 301 to these paths (`src/content/legacy-paths.ts`). Every other title (Mufti, Mawlana, Hafez, Hafezah) stays.
- **Enrolment and giving stay apart:** On public pages Donate is an outlined button with a short animated border (it stops after 3 laps and is static under reduced motion). Log in is a tonal button. Enrolment keeps the only filled button.

## Evidence on Hand

**Real and usable now:**
- Six courses with consistent meta fields: Noorani Qaidah, Quran Nazirah, Hifz, Quranic Arabic Mastery L1, Weekend Islamic Education, Summer Islamic Education.
- Twenty instructor entries, with name and job title only.
- Approximate scale figures: about 250 students, 25+ instructors, about half receiving help with fees (48 of 91 active monthly students, live data, 25 Nov 2026).
- Data tables: `iqu_registrations` (81 rows), `iqu_zeffy_payments` (63 rows, live sync), `iqu_coupons` (3 rows).
- Per-course fees in the live `iqu-registration` plugin.
- The Summer Ilm Camp 2026 results.
- Rank Math Course and Organization schema.

**Absent, so never fabricate it (spec §8):**
- Instructor portraits, bios, credentials and recitation audio. Use the arch-framed monogram until these exist.
- Testimonials with consent.
- Photographs of real classes and students.
- Where-the-money-goes figures.
- The IRS determination letter.
- FAQ content.
- Course outcome statements and curriculum breakdowns.
- Real slot availability.
- Leadership bios.
- Notification wording.
- Ratings or review counts. Show an honest empty state instead.

**Logo:** No logo or brand mark is in the repo yet. `public/` holds only Next.js scaffold SVGs.

## Product Principles

1. **A charity that teaches.** Enrolment and giving tell two separate stories and should never get in each other's way.
2. **Show evidence, not claims.** Show real credentials, real figures and verified minutes. Use `$XX` and `[pending]` placeholders before inventing anything.
3. **Dignity around money.** Prices are shown openly, help is offered plainly, and scholarship families never see a $0 invoice.
4. **The system states facts and people add judgement.** Attendance is a fact the system reports. What teachers write is the editable part.
5. **Time-zone honesty everywhere.** No time appears without its zone.

## Accessibility & Inclusion

- WCAG 2.1 AA as a minimum.
- Hit targets of at least 44 × 44 px.
- A visible focus ring that is never removed.
- Zoom is never disabled.
- Labels stay visible. Fields are validated on blur, with an error summary that links to each field and an `aria-live` announcement.
- Arabic blocks are tested inside otherwise left-to-right pages.
- `prefers-reduced-motion` is honoured.
- Users include parents on phones, teachers away from a desk, and families whose first language may be Bengali, Urdu or Arabic.
