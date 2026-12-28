---
title: ColdConnect Reset — Meeting Prep & Follow-Up for Coffee Chats
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
status: draft
created: 2026-12-29
---

# ColdConnect Reset — Meeting Prep & Follow-Up for Coffee Chats

## Goal Capsule

Refocus ColdConnect from a sprawling 16-route networking suite into **one reliable, high-signal loop** for **students and job seekers** doing coffee chats, alumni calls, and informational interviews:

1. **Before the call:** Enter who you're meeting (name/LinkedIn URL/pasted bio) + your goal → receive a **scannable 1-page Prep Brief** with real, grounded talking points, smart questions, and a 2-sentence intro tailored to your goal.
2. **After the call:** Capture 2–3 rough notes (or a quick brain dump) → receive a **ready-to-send thank-you/follow-up draft**, key takeaways, and a **single next-step reminder** attached to that person.

**Why this reset:** Today the app suffers from all three failure modes equally — generic AI outputs, brittle/slow flows that fail silently, and too many disconnected screens (`add-person`, `connection-profile`, `connection-options`, `connection-request`, `pitch-prep`, `record`, `feedback`, multi-step profile wizard).

---

## Product Contract

### 1. Target User & Primary Job-to-be-Done
- **Primary user:** Students and job seekers preparing for coffee chats, alumni calls, and informational interviews.
- **Core job:** Walk into a 20–30 minute call feeling prepared and specific (without spending an hour stalking LinkedIn), and leave with a thoughtful follow-up sent within 2 hours.

### 2. Core User Flow (3 Primary Surfaces)

| Surface | User Action | Value Delivered |
|---|---|---|
| **Today (Meetings Home)** | See upcoming calls and overdue follow-ups; click **"+ New Call"** | Single clear entry point showing only what needs prep before a call or follow-up after a call. |
| **Call Prep Brief** | Paste LinkedIn URL or bio text + pick call goal (e.g., *Explore role*, *Alumni advice*, *Referral path*, *Specific question*) | 1-page scannable brief: **(1) Snapshot** (who they are & what's relevant right now, grounded only in provided/verified info), **(2) Your 2-Sentence Intro** (tailored to your short profile + goal), **(3) 5 Smart Questions** (non-generic, referencing their actual path), **(4) Do-Not-Ask / Watch-outs**. Includes a **Quick Edit / Copy** action. |
| **Post-Call Follow-Up** | Jot 2–3 bullet notes or paste rough takeaways after the call | **(1) Ready-to-Send Follow-Up Draft** (short, human, references something actually discussed — editable + one-click Copy for email/LinkedIn), **(2) Saved Takeaways** (attached to this person's timeline), **(3) Next Step & Optional Reminder Date**. |

Supporting surface:
- **Simple Profile (1 screen):** Name, school/current role, target roles/industries, 2-line background summary, and optional LinkedIn URL. Replaces the 4-step profile wizard (`build-profile`, `review-profile`, `import-linkedin`, `profile-preview`).

### 3. Quality & Reliability Requirements (Fixing the 3 Pain Points)

1. **No Generic Fluff:**
   - Every generated brief and follow-up must explicitly tie to either (a) concrete details from the person's provided/fetched background or (b) the user's stated goal and rough call notes.
   - If LinkedIn scraping/research cannot find public info, **say so transparently** and let the user paste a LinkedIn "About"/bio snippet — never fabricate accomplishments, recent posts, or fake mutual context.
   - Keep follow-up drafts short (under ~100 words), conversational, and free of corporate AI clichés.

2. **Fail Loudly, Degrade Gracefully:**
   - No silent failures or infinite spinners. Every async action (research, brief generation, follow-up drafting) shows clear progress, times out cleanly, and presents a one-click retry or manual fallback (paste bio / edit inline).
   - If a user pastes raw text (LinkedIn About / headline / resume blurb), brief generation works **immediately without depending on external scraping**.

3. **Radical Surface Reduction:**
   - Remove/hide from primary navigation and main user flows:
     - Multi-step onboarding/profile wizard (`build-profile`, `review-profile`, `import-linkedin`, `profile-preview`)
     - Voice pitch recorder & scoring (`record`, `feedback`)
     - Separate outreach funnel pages (`connection-options`, `connection-request`)
     - Bloated multi-tab profile view (`connection-profile` / `person` split)
   - Keep code in the repo only if reused by the new meeting loop; otherwise hide from navigation in v1 so users only see **Today**, **People** (simple list + call history), and **Profile**.

### 4. Non-Goals (Explicitly Out of Scope for v1)
- Automated LinkedIn messaging or email sending (copy-to-clipboard only).
- Voice recording, transcription, or AI pitch grading.
- Cold outbound sales sequences, CRM pipeline stages, or team collaboration.
- Multi-source social media scraping when reliable data isn't available.

### 5. Success Criteria
- A new user can go from **sign-in → paste bio/URL + goal → readable Prep Brief** in **under 60 seconds** on first try.
- **Zero dead-end screens:** if automatic lookup fails, the user can still generate a complete brief from pasted text without losing input.
- After a call, generating and copying a specific follow-up draft takes **under 30 seconds** from rough bullet notes.
- Navigation drops from 16 routes down to **3 clear destinations** (`Today`, `People`, `Profile`).
- All AI-generated briefs and follow-ups cite what context they used and never invent unverified facts about the other person.

### 6. Recommended Phasing (High-Level)
1. **Phase 1 — Navigation & Flow Reset:** Collapse workspace nav to `Today`, `People`, `Profile`; replace the 6-step journey home with upcoming calls + pending follow-ups + single **"+ New Call"** action.
2. **Phase 2 — Reliable 1-Page Prep Brief:** Build the unified Call Prep Brief supporting both LinkedIn URL lookup (with transparent fallback) and instant pasted-text input; tune prompts for concrete, student/job-seeker-ready questions and 2-sentence intros.
3. **Phase 3 — Post-Call Follow-Up Loop:** Build the 30-second rough-notes → follow-up draft + takeaways + next-step reminder flow, persisted to each person's history.
4. **Phase 4 — Simplify Profile & Cut Dead UI:** Replace the 4-screen profile wizard with a single clean profile form and verify every flow end-to-end (including empty states and error fallbacks).

---

## Key Open Questions for Planning (`ce-plan`)
1. Should we persist existing Firestore `connections` / `meetings` documents directly (reusing current collections) so existing test accounts don't lose data?
2. Should the hidden routes (`record`, `feedback`, `connection-options`, etc.) be simply unlinked from navigation or deleted after the new loop ships?
3. Should ColdConnect stay on the current Firebase project (`lateral-atom-l9v0l`) or migrate to a user-owned Firebase project for full console control?
