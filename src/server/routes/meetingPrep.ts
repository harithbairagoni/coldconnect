import { GoogleGenAI } from "@google/genai";
import firebaseConfig from "../../../firebase-applet-config.json";

export interface MeetingPrepBriefResult {
  snapshot: {
    summary: string;
    verifiedContext: string[];
    contextQuality: "rich" | "partial" | "minimal";
  };
  introScript: string;
  questions: Array<{ question: string; why: string }>;
  watchOuts: string[];
  needsMoreContext: boolean;
}

export interface MeetingFollowUpResult {
  subjectLine: string;
  followUpDraft: string;
  takeaways: string[];
  suggestedNextStep: string;
}

async function verifySession(request: Request): Promise<boolean> {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const guest = process.env["VITE_LOCAL_GUEST"] === "1";
  const base = guest
    ? "http://127.0.0.1:9099/identitytoolkit.googleapis.com"
    : "https://identitytoolkit.googleapis.com";
  const key = guest ? "local-preview" : firebaseConfig.apiKey;
  try {
    const response = await fetch(`${base}/v1/accounts:lookup?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: authorization.slice(7) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { users?: Array<{ localId?: string }> };
    return Boolean(data.users?.[0]?.localId);
  } catch {
    return false;
  }
}

function getApiKey(): string | undefined {
  return process.env["GEMINI_API_KEY"] || process.env["API_KEY"];
}

function parseJsonObject<T>(raw: string): T | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}

function buildFallbackBrief(input: {
  name: string;
  role: string;
  company: string;
  bioText: string;
  goal: string;
  userSummary: string;
}): MeetingPrepBriefResult {
  const who = [input.role, input.company].filter(Boolean).join(" at ");
  const hasBio = input.bioText.trim().length >= 40;
  const intro = input.userSummary
    ? `Hi ${input.name.split(" ")[0] || "there"}, I'm reaching out as ${input.userSummary}. I'd love to spend a few minutes learning about your path${who ? ` as ${who}` : ""} with a focus on ${input.goal.toLowerCase()}.`
    : `Hi ${input.name.split(" ")[0] || "there"}, thanks for making time to chat. I'm really interested in hearing about your path${who ? ` as ${who}` : ""} and getting your honest perspective on ${input.goal.toLowerCase()}.`;

  return {
    snapshot: {
      summary: hasBio
        ? input.bioText.trim().slice(0, 260)
        : `No verified bio was pasted yet for ${input.name}${who ? ` (${who})` : ""}. Paste their LinkedIn About section to unlock hyper-specific questions.`,
      verifiedContext: [
        ...(who ? [`Listed role: ${who}`] : []),
        ...(hasBio ? ["Based directly on the bio text you pasted."] : []),
      ],
      contextQuality: hasBio ? "partial" : "minimal",
    },
    introScript: intro,
    questions: [
      {
        question: `What part of your path${input.company ? ` to ${input.company}` : ""} surprised you the most once you actually started?`,
        why: "Gets past rehearsed LinkedIn summaries to real decision-making.",
      },
      {
        question: `Looking back, what skill or project made the biggest difference early in your career?`,
        why: "Gives you concrete, actionable signal you can apply right away.",
      },
      {
        question: `What do strong candidates or students usually misunderstand about ${input.role || "your role"}?`,
        why: "Helps you avoid common blind spots before applying or interviewing.",
      },
      {
        question: `If you were in my shoes right now, what would you focus on over the next 30 days?`,
        why: "Turns advice into one immediate next step you can follow up on.",
      },
      {
        question: `Is there one person or resource you'd recommend I learn from next?`,
        why: "Low-pressure way to keep momentum after the call.",
      },
    ],
    watchOuts: [
      "Don't ask for a job or referral in the first 10 minutes—earn context first.",
      "Avoid questions easily answered on their LinkedIn headline.",
      "Keep the call to the time you asked for and end 2 minutes early.",
    ],
    needsMoreContext: !hasBio,
  };
}

function buildFallbackFollowUp(input: {
  contactName: string;
  roughNotes: string;
  userName: string;
}): MeetingFollowUpResult {
  const firstName = input.contactName.trim().split(/\s+/)[0] || "there";
  const bullets = input.roughNotes
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((s) => s.length > 6)
    .slice(0, 4);
  const anchor = bullets[0] || "our conversation today";
  const signOff = input.userName ? `\n\nBest,\n${input.userName}` : "\n\nBest,";

  return {
    subjectLine: `thanks for chatting, ${firstName.toLowerCase()}`,
    followUpDraft: `Hi ${firstName},\n\nThanks again for taking the time to talk today. I really appreciated your perspective on ${anchor.replace(/\.$/, "")}.\n\nI'm going to act on what we discussed this week and will keep you posted on how it goes.${signOff}`,
    takeaways: bullets.length > 0 ? bullets : ["Follow up on the main advice discussed."],
    suggestedNextStep: `Send this follow-up within 24 hours and act on: ${anchor}`,
  };
}

export async function handleMeetingPrep(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ success: false, error: "Method not allowed." }, { status: 405 });
  }

  const authorized = await verifySession(request);
  if (!authorized) {
    return Response.json(
      { success: false, error: "Please sign in to generate a meeting brief." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const isBrief = url.pathname.endsWith("/brief");
  const isFollowUp = url.pathname.endsWith("/followup");

  if (!isBrief && !isFollowUp) {
    return Response.json({ success: false, error: "Unknown meeting-prep endpoint." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ success: false, error: "Invalid JSON request body." }, { status: 400 });
  }

  const apiKey = getApiKey();

  if (isBrief) {
    const name = String(body["name"] || "").trim();
    const role = String(body["role"] || "").trim();
    const company = String(body["company"] || "").trim();
    const linkedinUrl = String(body["linkedinUrl"] || "").trim();
    const bioText = String(body["bioText"] || "").trim();
    const goal = String(body["goal"] || "Alumni advice & career path").trim();
    const userSummary = String(body["userSummary"] || "").trim();

    if (!name) {
      return Response.json({ success: false, error: "Contact name is required." }, { status: 400 });
    }

    if (!apiKey) {
      return Response.json({
        success: true,
        source: "template",
        brief: buildFallbackBrief({ name, role, company, bioText, goal, userSummary }),
      });
    }

    const contextQualityHint =
      bioText.length >= 120 ? "rich" : bioText.length >= 30 || (role && company) ? "partial" : "minimal";

    const prompt = `You prepare students and job seekers for 20-30 minute coffee chats, alumni calls, and informational interviews.
Return ONLY valid JSON matching this exact shape (no markdown, no explanation):
{
  "snapshot": {
    "summary": "2 concise sentences summarizing who they are and what matters for this call",
    "verifiedContext": ["bullet 1 from ONLY the provided inputs", "bullet 2"],
    "contextQuality": "rich" | "partial" | "minimal"
  },
  "introScript": "Exactly 2 natural, spoken sentences introducing the user and their reason for the call. No corporate buzzwords.",
  "questions": [
    { "question": "Specific, thoughtful question referencing provided details when available", "why": "One short line explaining what this unlocks" }
  ],
  "watchOuts": ["2 to 3 crisp things to avoid asking or doing on this call"],
  "needsMoreContext": true | false
}

STRICT GROUNDING RULES:
- Use ONLY the facts provided below. NEVER invent recent posts, awards, promotions, mutual friends, or projects.
- If bio text is empty or thin, set "needsMoreContext": true and "contextQuality": "${contextQualityHint}".
- Produce exactly 5 questions.
- Ban AI clichés ("delve", "synergy", "excited to connect", "game-changer", "I hope this finds you well").

CONTACT:
- Name: ${name}
- Role: ${role || "Not provided"}
- Company: ${company || "Not provided"}
- LinkedIn URL: ${linkedinUrl || "Not provided"}
- Pasted Bio / Context: ${bioText || "None provided"}

USER:
- Call Goal: ${goal}
- User Background: ${userSummary || "Student / job seeker (not detailed)"}`;

    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      });
      const text = response.text || "";
      const parsed = parseJsonObject<MeetingPrepBriefResult>(text);
      if (!parsed || !parsed.snapshot || !Array.isArray(parsed.questions)) {
        throw new Error("Invalid brief format returned by AI.");
      }
      return Response.json({
        success: true,
        source: "ai",
        brief: {
          snapshot: {
            summary: String(parsed.snapshot.summary || "").trim(),
            verifiedContext: Array.isArray(parsed.snapshot.verifiedContext)
              ? parsed.snapshot.verifiedContext.map(String).slice(0, 5)
              : [],
            contextQuality:
              parsed.snapshot.contextQuality === "rich" ||
              parsed.snapshot.contextQuality === "partial" ||
              parsed.snapshot.contextQuality === "minimal"
                ? parsed.snapshot.contextQuality
                : contextQualityHint,
          },
          introScript: String(parsed.introScript || "").trim(),
          questions: parsed.questions.slice(0, 5).map((q) => ({
            question: String(q.question || "").trim(),
            why: String(q.why || "").trim(),
          })),
          watchOuts: Array.isArray(parsed.watchOuts)
            ? parsed.watchOuts.map(String).slice(0, 3)
            : [],
          needsMoreContext: Boolean(parsed.needsMoreContext || bioText.length < 40),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Brief generation failed.";
      return Response.json({
        success: true,
        source: "template",
        warning: `AI unavailable (${message.slice(0, 120)}). Showing a structured starter brief you can edit.`,
        brief: buildFallbackBrief({ name, role, company, bioText, goal, userSummary }),
      });
    }
  }

  // Follow-up endpoint
  const contactName = String(body["contactName"] || "").trim();
  const goal = String(body["goal"] || "").trim();
  const roughNotes = String(body["roughNotes"] || "").trim();
  const userName = String(body["userName"] || "").trim();
  const userRole = String(body["userRole"] || "").trim();

  if (!contactName || !roughNotes) {
    return Response.json(
      { success: false, error: "Contact name and rough call notes are required." },
      { status: 400 },
    );
  }

  if (!apiKey) {
    return Response.json({
      success: true,
      source: "template",
      followUp: buildFallbackFollowUp({ contactName, roughNotes, userName }),
    });
  }

  const prompt = `You write short, authentic post-call thank-you / follow-up notes for students and job seekers.
Return ONLY valid JSON matching this exact shape:
{
  "subjectLine": "2 to 4 words, lowercase or sentence case, no exclamation marks",
  "followUpDraft": "Under 95 words, plain text, warm and specific to the rough notes below. No AI clichés.",
  "takeaways": ["2 to 4 crisp bullet takeaways extracted ONLY from the notes"],
  "suggestedNextStep": "One concrete action the user should take next"
}

STRICT RULES:
- Reference specific details from the user's rough notes—never invent things not in the notes.
- Ban: "I hope this email finds you well", "just circling back", "excited to", "thrilled to", "delve", "synergy", "transformative", "at your earliest convenience".
- Keep paragraphs to 1-2 sentences.

CALL DETAILS:
- Contact Name: ${contactName}
- Call Goal: ${goal || "Coffee chat"}
- User Name: ${userName || "Not provided"}
- User Role/School: ${userRole || "Not provided"}
- Rough Call Notes:
${roughNotes}`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.4,
      },
    });
    const parsed = parseJsonObject<MeetingFollowUpResult>(response.text || "");
    if (!parsed || !parsed.followUpDraft) {
      throw new Error("Invalid follow-up format returned by AI.");
    }
    return Response.json({
      success: true,
      source: "ai",
      followUp: {
        subjectLine: String(parsed.subjectLine || `thanks for chatting`).trim(),
        followUpDraft: String(parsed.followUpDraft || "").trim(),
        takeaways: Array.isArray(parsed.takeaways)
          ? parsed.takeaways.map(String).slice(0, 4)
          : [],
        suggestedNextStep: String(parsed.suggestedNextStep || "").trim(),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Follow-up generation failed.";
    return Response.json({
      success: true,
      source: "template",
      warning: `AI unavailable (${message.slice(0, 120)}). Showing a structured draft you can edit.`,
      followUp: buildFallbackFollowUp({ contactName, roughNotes, userName }),
    });
  }
}
